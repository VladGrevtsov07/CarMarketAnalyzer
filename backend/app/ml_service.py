import os
import json
from datetime import datetime
from typing import Optional, Dict, Any

import numpy as np
import pandas as pd
from catboost import CatBoostRegressor
from sklearn.model_selection import train_test_split
from sklearn.metrics import r2_score, mean_absolute_error, mean_absolute_percentage_error

from .database import SessionLocal
from .models import Car, CarModel

MODEL_PATH = os.path.abspath(os.path.join(os.path.dirname(__file__), "../ml_model.cbm"))
METRICS_PATH = os.path.abspath(os.path.join(os.path.dirname(__file__), "../ml_metrics.json"))

CAT_FEATURES = [
    "brand", "model", "generation", "engine_type",
    "transmission", "drive", "steering_wheel", "city"
]
NUM_FEATURES = [
    "year", "mileage", "engine_volume", "power_hp", "owners_count"
]
ALL_FEATURES = CAT_FEATURES + NUM_FEATURES

_cached_model: Optional[CatBoostRegressor] = None
_cached_metrics: Optional[Dict[str, Any]] = None


def _car_to_features(car: Car) -> Dict[str, Any]:
    brand = car.model_rel.brand.name if car.model_rel and car.model_rel.brand else "unknown"
    model = car.model_rel.name if car.model_rel else "unknown"
    generation = car.generation_rel.name if car.generation_rel else "unknown"
    engine_type = car.engine_type_rel.name if car.engine_type_rel else "бензин"
    transmission = car.transmission_rel.name if car.transmission_rel else "автомат"
    drive = car.drive_rel.name if car.drive_rel else "передний"
    steering_wheel = car.steering_wheel_rel.name if car.steering_wheel_rel else "левый"
    city = car.city.name if car.city else "Новосибирск"

    return {
        "brand": str(brand),
        "model": str(model),
        "generation": str(generation),
        "engine_type": str(engine_type),
        "transmission": str(transmission),
        "drive": str(drive),
        "steering_wheel": str(steering_wheel),
        "city": str(city),
        "year": int(car.year) if car.year else 2018,
        "mileage": int(car.mileage) if car.mileage is not None else 100000,
        "engine_volume": float(car.engine_volume_rel.volume) if car.engine_volume_rel else 2.0,
        "power_hp": int(car.power_hp) if car.power_hp else 140,
        "owners_count": int(car.owners_count) if car.owners_count else 2,
    }


def get_model() -> Optional[CatBoostRegressor]:
    global _cached_model
    if _cached_model is not None:
        return _cached_model
    if os.path.exists(MODEL_PATH):
        model = CatBoostRegressor()
        model.load_model(MODEL_PATH)
        _cached_model = model
        return _cached_model
    return None


def get_metrics() -> Dict[str, Any]:
    global _cached_metrics
    if _cached_metrics is not None:
        return _cached_metrics
    if os.path.exists(METRICS_PATH):
        with open(METRICS_PATH, "r", encoding="utf-8") as f:
            _cached_metrics = json.load(f)
            return _cached_metrics
    return {
        "model_name": "CatBoostRegressor",
        "samples_count": 0,
        "r2": 0.0,
        "mae": 0,
        "mape": 0.0,
        "trained_at": None
    }


def compute_market_status(actual_price: int, predicted_price: int) -> tuple[str, float]:
    """Возвращает статус ('below_market' | 'market' | 'above_market') и процент отклонения."""
    if not predicted_price or predicted_price <= 0:
        return "market", 0.0
    diff_percent = round(((float(actual_price) - float(predicted_price)) / float(predicted_price)) * 100.0, 1)
    if actual_price < predicted_price * 0.92:
        return "below_market", diff_percent
    elif actual_price > predicted_price * 1.08:
        return "above_market", diff_percent
    return "market", diff_percent


def predict_car_price(car: Car) -> Optional[int]:
    model = get_model()
    if model is None:
        return None
    row = _car_to_features(car)
    df = pd.DataFrame([row])[ALL_FEATURES]
    pred_log = model.predict(df)[0]
    pred_price = int(round(np.expm1(pred_log), -3))  # округляем до тысяч рублей
    return max(pred_price, 50000)


def train_and_update_all() -> Dict[str, Any]:
    """Обучает CatBoostRegressor на всех объявлениях из БД и обновляет predicted_price в таблице cars."""
    global _cached_model, _cached_metrics

    db = SessionLocal()
    try:
        cars = (
            db.query(Car)
            .join(Car.model_rel)
            .join(CarModel.brand)
            .filter(Car.price > 50000)
            .all()
        )

        if len(cars) < 20:
            return {"status": "error", "message": f"Недостаточно данных для обучения ({len(cars)} авто)"}

        records = []
        targets = []
        for c in cars:
            records.append(_car_to_features(c))
            targets.append(c.price)

        df = pd.DataFrame(records)[ALL_FEATURES]
        y = np.log1p(np.array(targets, dtype=float))

        X_train, X_test, y_train, y_test = train_test_split(
            df, y, test_size=0.2, random_state=42
        )

        model = CatBoostRegressor(
            iterations=600,
            learning_rate=0.06,
            depth=6,
            loss_function="RMSE",
            cat_features=CAT_FEATURES,
            random_seed=42,
            allow_writing_files=False,
            verbose=False
        )
        model.fit(X_train, y_train, eval_set=(X_test, y_test), early_stopping_rounds=50)

        # Оценка качества на тестовой выборке в реальных рублях
        y_pred_test = np.expm1(model.predict(X_test))
        y_true_test = np.expm1(y_test)

        r2 = round(float(r2_score(y_true_test, y_pred_test)), 3)
        mae = int(round(float(mean_absolute_error(y_true_test, y_pred_test))))
        mape = round(float(mean_absolute_percentage_error(y_true_test, y_pred_test) * 100.0), 1)

        # Финальное дообучение на 100% актуальной базы для максимальной точности
        final_model = CatBoostRegressor(
            iterations=model.get_best_iteration() + 50 if model.get_best_iteration() else 500,
            learning_rate=0.06,
            depth=6,
            loss_function="RMSE",
            cat_features=CAT_FEATURES,
            random_seed=42,
            allow_writing_files=False,
            verbose=False
        )
        final_model.fit(df, y)
        final_model.save_model(MODEL_PATH)
        _cached_model = final_model

        metrics = {
            "model_name": "CatBoostRegressor",
            "samples_count": len(cars),
            "r2": r2,
            "mae": mae,
            "mape": mape,
            "trained_at": datetime.now().strftime("%d.%m.%Y %H:%M")
        }
        with open(METRICS_PATH, "w", encoding="utf-8") as f:
            json.dump(metrics, f, ensure_ascii=False, indent=2)
        _cached_metrics = metrics

        # Проставляем предсказанную цену всем авто в БД за один проход
        all_preds_log = final_model.predict(df)
        for idx, c in enumerate(cars):
            pred_price = max(int(round(np.expm1(all_preds_log[idx]), -3)), 50000)
            status, _ = compute_market_status(c.price, pred_price)
            c.predicted_price = pred_price
            c.price_deviation = status

        db.commit()
        return {"status": "success", "metrics": metrics}
    finally:
        db.close()
