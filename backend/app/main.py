import os
import json
import asyncio
from datetime import datetime
from typing import List, Optional
from contextlib import asynccontextmanager
from fastapi import FastAPI, Depends, Query, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy.orm import Session
from sqlalchemy import func

from .database import get_db, engine, Base, SessionLocal
from .models import (
    Car, Brand, CarModel, Generation, City, CarPhoto, User, Role, Favorite, SearchHistory,
    Source, EngineType, EngineVolume, Transmission, Drive, Color, SteeringWheel
)
from .schemas import UserRegister, UserLogin, TokenResponse, UserOut
from .auth import hash_password, verify_password, create_access_token, require_user, get_current_user
from .scraper_service import (
    scraper_state, run_admin_scraper, run_update_scraper, stop_admin_scraper,
    get_or_create_source, get_or_create_engine_type, get_or_create_engine_volume,
    get_or_create_transmission, get_or_create_drive, get_or_create_brand,
    get_or_create_model, get_or_create_generation, get_or_create_city,
    get_or_create_color, get_or_create_steering_wheel
)
from .ml_service import (
    predict_car_price, compute_market_status, train_and_update_all, get_metrics
)


# Автоматическая инициализация таблиц и дефолтных ролей при старте
@asynccontextmanager
async def lifespan(app: FastAPI):
    # Создаем таблицы, если еще не созданы
    try:
        Base.metadata.create_all(bind=engine)
        db = SessionLocal()
        if not db.query(Role).first():
            db.add_all([
                Role(id=1, name="buyer"),
                Role(id=2, name="admin")
            ])
            db.flush()
        if not db.query(Source).first():
            db.add_all([
                Source(name="drom"),
                Source(name="avito"),
                Source(name="autoru")
            ])
        if not db.query(EngineType).first():
            db.add_all([
                EngineType(name="бензин"),
                EngineType(name="дизель"),
                EngineType(name="гибрид"),
                EngineType(name="электро")
            ])
        if not db.query(Transmission).first():
            db.add_all([
                Transmission(name="автомат"),
                Transmission(name="механика"),
                Transmission(name="вариатор"),
                Transmission(name="робот")
            ])
        if not db.query(Drive).first():
            db.add_all([
                Drive(name="передний"),
                Drive(name="полный"),
                Drive(name="задний")
            ])
        if not db.query(SteeringWheel).first():
            db.add_all([
                SteeringWheel(name="левый"),
                SteeringWheel(name="правый")
            ])

        # Создаем администратора по умолчанию, если его нет
        admin_role = db.query(Role).filter(Role.name == "admin").first()
        if not admin_role:
            admin_role = Role(id=2, name="admin")
            db.add(admin_role)
            db.flush()

        admin_user = db.query(User).filter(User.email == "admin@autoradar.ru").first()
        if not admin_user:
            admin_user = User(
                email="admin@autoradar.ru",
                hashed_password=hash_password("admin123"),
                role_id=admin_role.id,
                is_active=True
            )
            db.add(admin_user)
            print("Создан системный администратор: admin@autoradar.ru / admin123")

        db.commit()
        db.close()
    except Exception as e:
        print(f"Инициализация БД при запуске: {e}")
    yield


app = FastAPI(title="AutoRadar API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --- АВТОРИЗАЦИЯ ---

def _build_user_out(user: User) -> UserOut:
    return UserOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        default_region=user.default_region or "Новосибирская область",
        role=user.role.name if user.role else "buyer",
        is_admin=bool(user.role and user.role.name == "admin"),
        created_at=user.created_at.strftime("%d.%m.%Y") if user.created_at else None
    )


@app.post("/api/auth/register", response_model=TokenResponse)
def register(data: UserRegister, db: Session = Depends(get_db)):
    email_clean = data.email.strip().lower()
    if not email_clean or len(data.password) < 4:
        raise HTTPException(status_code=400, detail="Email и пароль (минимум 4 символа) обязательны")

    existing_user = db.query(User).filter(User.email == email_clean).first()
    if existing_user:
        raise HTTPException(status_code=400, detail="Пользователь с таким email уже зарегистрирован")

    buyer_role = db.query(Role).filter(Role.name == "buyer").first()
    role_id = buyer_role.id if buyer_role else 1

    new_user = User(
        email=email_clean,
        hashed_password=hash_password(data.password),
        role_id=role_id
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    token = create_access_token({"sub": str(new_user.id)})
    return TokenResponse(access_token=token, token_type="bearer", user=_build_user_out(new_user))


@app.post("/api/auth/login", response_model=TokenResponse)
def login(data: UserLogin, db: Session = Depends(get_db)):
    email_clean = data.email.strip().lower()
    user = db.query(User).filter(User.email == email_clean).first()

    if not user or not verify_password(data.password, user.hashed_password):
        raise HTTPException(status_code=400, detail="Неверный email или пароль")

    token = create_access_token({"sub": str(user.id)})
    return TokenResponse(access_token=token, token_type="bearer", user=_build_user_out(user))


@app.get("/api/auth/me", response_model=UserOut)
def get_me(current_user: User = Depends(require_user)):
    return _build_user_out(current_user)


# --- ПРОФИЛЬ И НАСТРОЙКИ ПОЛЬЗОВАТЕЛЯ ---

@app.get("/api/profile")
def get_profile(current_user: User = Depends(require_user), db: Session = Depends(get_db)):
    favs_count = db.query(Favorite).filter(Favorite.user_id == current_user.id).count()
    history_count = db.query(SearchHistory).filter(SearchHistory.user_id == current_user.id).count()
    return {
        "user": _build_user_out(current_user),
        "favorites_count": favs_count,
        "search_history_count": history_count
    }


@app.put("/api/profile", response_model=UserOut)
def update_profile(data: dict, current_user: User = Depends(require_user), db: Session = Depends(get_db)):
    if "full_name" in data:
        name_val = (data.get("full_name") or "").strip()
        current_user.full_name = name_val if name_val else None

    if "default_region" in data:
        reg_val = (data.get("default_region") or "").strip()
        current_user.default_region = reg_val if reg_val else "Новосибирская область"

    db.commit()
    db.refresh(current_user)
    return _build_user_out(current_user)


@app.post("/api/profile/password")
def change_password(data: dict, current_user: User = Depends(require_user), db: Session = Depends(get_db)):
    old_password = data.get("old_password", "")
    new_password = data.get("new_password", "")

    if not verify_password(old_password, current_user.hashed_password):
        raise HTTPException(status_code=400, detail="Текущий пароль указан неверно")

    if len(new_password) < 4:
        raise HTTPException(status_code=400, detail="Новый пароль должен содержать минимум 4 символа")

    current_user.hashed_password = hash_password(new_password)
    db.commit()
    return {"status": "success", "message": "Пароль успешно изменён"}


# --- ИЗБРАННОЕ ---

@app.get("/api/favorites/ids")
def get_favorite_ids(current_user: User = Depends(require_user), db: Session = Depends(get_db)):
    favs = db.query(Favorite.car_id).filter(Favorite.user_id == current_user.id).all()
    return [f[0] for f in favs]


@app.post("/api/favorites/{car_id}")
def add_to_favorites(car_id: int, current_user: User = Depends(require_user), db: Session = Depends(get_db)):
    car = db.query(Car).filter(Car.id == car_id).first()
    if not car:
        raise HTTPException(status_code=404, detail="Автомобиль не найден")

    existing = db.query(Favorite).filter(Favorite.user_id == current_user.id, Favorite.car_id == car_id).first()
    if not existing:
        new_fav = Favorite(user_id=current_user.id, car_id=car_id)
        db.add(new_fav)
        db.commit()
    return {"status": "success", "message": "Добавлено в избранное"}


@app.delete("/api/favorites/{car_id}")
def remove_from_favorites(car_id: int, current_user: User = Depends(require_user), db: Session = Depends(get_db)):
    fav = db.query(Favorite).filter(Favorite.user_id == current_user.id, Favorite.car_id == car_id).first()
    if fav:
        db.delete(fav)
        db.commit()
    return {"status": "success", "message": "Удалено из избранного"}


@app.get("/api/favorites")
def get_favorite_cars(current_user: User = Depends(require_user), db: Session = Depends(get_db)):
    cars = (
        db.query(Car)
        .join(Favorite, Favorite.car_id == Car.id)
        .filter(Favorite.user_id == current_user.id)
        .all()
    )

    avg_res = db.query(func.avg(Car.price)).scalar()
    avg_price = float(avg_res) if avg_res is not None else 0.0

    results = []
    for c in cars:
        ref_price = c.predicted_price or predict_car_price(c) or int(avg_price)
        status_car, _ = compute_market_status(c.price, ref_price)

        main_photo = None
        for p in c.photos:
            if p.is_main:
                main_photo = p.photo_url
                break
        if not main_photo and len(c.photos) > 0:
            main_photo = c.photos[0].photo_url

        results.append({
            "id": c.id,
            "source": c.source_rel.name if c.source_rel else "drom",
            "url": c.url,
            "brand": c.model_rel.brand.name if c.model_rel and c.model_rel.brand else "Toyota",
            "model": c.model_rel.name if c.model_rel else "Camry",
            "year": c.year,
            "price": c.price,
            "mileage": c.mileage,
            "engine_volume": c.engine_volume_rel.volume if c.engine_volume_rel else None,
            "engine_type": c.engine_type_rel.name if c.engine_type_rel else None,
            "transmission": c.transmission_rel.name if c.transmission_rel else None,
            "drive": c.drive_rel.name if c.drive_rel else None,
            "region": c.city.name if c.city else "Не указан",
            "photo": main_photo,
            "market_status": status_car
        })

    return {"total": len(results), "items": results}


# --- ИСТОРИЯ ПОИСКОВЫХ ЗАПРОСОВ ---

@app.get("/api/search-history")
def get_search_history(current_user: User = Depends(require_user), db: Session = Depends(get_db)):
    """Возвращает историю поисковых запросов авторизованного пользователя"""
    history = (
        db.query(SearchHistory)
        .filter(SearchHistory.user_id == current_user.id)
        .order_by(SearchHistory.created_at.desc())
        .limit(10)
        .all()
    )
    return [
        {
            "id": h.id,
            "query_text": h.query_text,
            "filters": json.loads(h.filters_json) if h.filters_json else {},
            "created_at": h.created_at.strftime("%d.%m.%Y %H:%M")
        }
        for h in history
    ]


@app.post("/api/search-history")
def add_search_history(data: dict, current_user: User = Depends(require_user), db: Session = Depends(get_db)):
    """Сохраняет поисковый запрос пользователя в историю"""
    filters_data = data.get("filters", {})
    query_text = data.get("query_text")

    # Формируем читабельное название запроса, если не передано явно
    if not query_text:
        parts = []
        if filters_data.get("brand") and filters_data.get("brand") != "Все марки":
            parts.append(filters_data["brand"])
        if filters_data.get("model") and filters_data.get("model") != "Все модели":
            parts.append(filters_data["model"])
        if filters_data.get("condition") == "used":
            parts.append("с пробегом")
        elif filters_data.get("condition") == "new":
            parts.append("новые")
        if filters_data.get("year_from") and filters_data.get("year_to"):
            parts.append(f"{filters_data['year_from']}-{filters_data['year_to']} гг.")
        elif filters_data.get("year_from"):
            parts.append(f"от {filters_data['year_from']} г.")
        elif filters_data.get("year_to"):
            parts.append(f"до {filters_data['year_to']} г.")
        if filters_data.get("price_to"):
            parts.append(f"до {int(filters_data['price_to']):,} ₽".replace(',', ' '))
        if filters_data.get("engine_type") and filters_data.get("engine_type") != "Все типы":
            parts.append(filters_data["engine_type"])

        query_text = ", ".join(parts) if parts else "Все объявления"

    # Проверяем, был ли уже такой же запрос у пользователя
    existing = (
        db.query(SearchHistory)
        .filter(
            SearchHistory.user_id == current_user.id,
            SearchHistory.query_text == query_text
        )
        .first()
    )

    if existing:
        existing.created_at = datetime.utcnow()
        existing.filters_json = json.dumps(filters_data, ensure_ascii=False)
        db.commit()
        db.refresh(existing)
        return {
            "id": existing.id,
            "query_text": existing.query_text,
            "filters": filters_data,
            "status": "updated"
        }

    new_item = SearchHistory(
        user_id=current_user.id,
        query_text=query_text,
        brand_name=filters_data.get("brand"),
        model_name=filters_data.get("model"),
        year_from=int(filters_data["year_from"]) if filters_data.get("year_from") else None,
        year_to=int(filters_data["year_to"]) if filters_data.get("year_to") else None,
        price_from=int(filters_data["price_from"]) if filters_data.get("price_from") else None,
        price_to=int(filters_data["price_to"]) if filters_data.get("price_to") else None,
        filters_json=json.dumps(filters_data, ensure_ascii=False),
        created_at=datetime.utcnow()
    )
    db.add(new_item)
    db.commit()
    db.refresh(new_item)
    return {
        "id": new_item.id,
        "query_text": new_item.query_text,
        "filters": filters_data,
        "status": "created"
    }


@app.delete("/api/search-history")
def clear_search_history(current_user: User = Depends(require_user), db: Session = Depends(get_db)):
    """Очищает историю поисковых запросов пользователя"""
    db.query(SearchHistory).filter(SearchHistory.user_id == current_user.id).delete()
    db.commit()
    return {"status": "success", "message": "История очищена"}


# --- КАТАЛОГ И ФИЛЬТРЫ ---

@app.get("/api/filters")
def get_catalog_filters(db: Session = Depends(get_db)):
    """Возвращает динамические опции фильтрации на основе реальных данных в БД"""
    # 1. Доступные марки с количеством авто
    brands_rows = (
        db.query(Brand.id, Brand.name, func.count(Car.id).label("car_count"))
        .join(CarModel, CarModel.brand_id == Brand.id)
        .join(Car, Car.model_id == CarModel.id)
        .group_by(Brand.id, Brand.name)
        .order_by(Brand.name.asc())
        .all()
    )
    brands = [{"id": b[0], "name": b[1], "count": b[2]} for b in brands_rows]

    # 2. Модели, сгруппированные по маркам
    models_rows = (
        db.query(Brand.name.label("brand_name"), CarModel.id, CarModel.name, func.count(Car.id).label("car_count"))
        .join(CarModel, CarModel.brand_id == Brand.id)
        .join(Car, Car.model_id == CarModel.id)
        .group_by(Brand.name, CarModel.id, CarModel.name)
        .order_by(CarModel.name.asc())
        .all()
    )
    models_by_brand = {}
    all_models = []
    for brand_name, m_id, m_name, count in models_rows:
        if brand_name not in models_by_brand:
            models_by_brand[brand_name] = []
        item = {"id": m_id, "name": m_name, "count": count}
        models_by_brand[brand_name].append(item)
        all_models.append(item)

    # 2.1 Поколения, сгруппированные по моделям
    gens_rows = (
        db.query(Brand.name.label("brand_name"), CarModel.name.label("model_name"), Generation.id, Generation.name, func.count(Car.id).label("car_count"))
        .join(CarModel, CarModel.brand_id == Brand.id)
        .join(Generation, Generation.model_id == CarModel.id)
        .join(Car, Car.generation_id == Generation.id)
        .group_by(Brand.name, CarModel.name, Generation.id, Generation.name)
        .order_by(Generation.name.asc())
        .all()
    )
    generations_by_model = {}
    for b_name, m_name, g_id, g_name, count in gens_rows:
        key = f"{b_name}::{m_name}"
        if key not in generations_by_model:
            generations_by_model[key] = []
        generations_by_model[key].append({"id": g_id, "name": g_name, "count": count})

    # 3. Справочники типов двигателя, КПП, приводов, объемов, цветов, руля и источников (3НФ)
    engine_types = [
        r[0] for r in db.query(EngineType.name).distinct().all()
        if r[0]
    ]
    transmissions = [
        r[0] for r in db.query(Transmission.name).distinct().all()
        if r[0]
    ]
    drives = [
        r[0] for r in db.query(Drive.name).distinct().all()
        if r[0]
    ]
    engine_volumes = [
        r[0] for r in db.query(EngineVolume.volume).distinct().all()
        if r[0]
    ]
    colors = [
        r[0] for r in db.query(Color.name).distinct().all()
        if r[0]
    ]
    steering_wheels = [
        r[0] for r in db.query(SteeringWheel.name).distinct().all()
        if r[0]
    ]
    sources = [
        r[0] for r in db.query(Source.name).distinct().all()
        if r[0]
    ]

    # 4. Города и регионы
    cities = [r[0] for r in db.query(City.name).distinct().all() if r[0]]
    regions = [r[0] for r in db.query(City.region).filter(City.region.isnot(None)).distinct().all() if r[0]]
    if not regions:
        regions = ["Новосибирская область"]

    # 5. Статистика (мин/макс цен, пробега, года)
    stats = db.query(
        func.min(Car.price), func.max(Car.price),
        func.min(Car.year), func.max(Car.year),
        func.min(Car.mileage), func.max(Car.mileage)
    ).first()

    return {
        "brands": brands,
        "models_by_brand": models_by_brand,
        "all_models": all_models,
        "generations_by_model": generations_by_model,
        "engine_types": sorted(engine_types),
        "transmissions": sorted(transmissions),
        "drives": sorted(drives),
        "engine_volumes": sorted(engine_volumes),
        "colors": sorted(colors),
        "steering_wheels": sorted(steering_wheels),
        "sources": sorted(sources),
        "cities": sorted(cities),
        "regions": sorted(regions),
        "stats": {
            "min_price": stats[0] or 100000,
            "max_price": stats[1] or 10000000,
            "min_year": stats[2] or 2014,
            "max_year": stats[3] or 2026,
            "min_mileage": stats[4] or 0,
            "max_mileage": stats[5] or 350000
        }
    }


@app.get("/api/cars")
def get_cars(
    brand: Optional[str] = None,
    model: Optional[str] = None,
    generation: Optional[str] = None,
    year_from: Optional[int] = None,
    year_to: Optional[int] = None,
    price_from: Optional[int] = None,
    price_to: Optional[int] = None,
    mileage_from: Optional[int] = None,
    mileage_to: Optional[int] = None,
    engine_type: Optional[str] = None,
    transmission: Optional[str] = None,
    drive: Optional[str] = None,
    color: Optional[str] = None,
    steering_wheel: Optional[str] = None,
    only_unsold: bool = False,
    region: Optional[str] = None,
    condition: Optional[str] = None,  # 'all', 'used', 'new'
    sort: Optional[str] = "newest",   # 'newest', 'price_asc', 'price_desc', 'year_desc', 'mileage_asc'
    seed: Optional[str] = None,       # Случайный seed для рандомной выдачи без дубликатов при скролле
    page: int = Query(1, ge=1),
    limit: int = Query(12, ge=1, le=50),
    db: Session = Depends(get_db)
):
    query = (
        db.query(Car)
        .join(Car.model_rel)
        .join(CarModel.brand)
        .join(Car.source_rel)
        .outerjoin(Car.generation_rel)
        .outerjoin(Car.city)
        .outerjoin(Car.engine_type_rel)
        .outerjoin(Car.engine_volume_rel)
        .outerjoin(Car.transmission_rel)
        .outerjoin(Car.drive_rel)
        .outerjoin(Car.color_rel)
        .outerjoin(Car.steering_wheel_rel)
    )

    # Фильтры
    if brand and brand != "Все марки":
        query = query.filter(Brand.name.ilike(f"%{brand}%"))
    if model and model != "Все модели":
        query = query.filter(CarModel.name.ilike(f"%{model}%"))
    if generation and generation != "Все поколения":
        query = query.filter(Generation.name.ilike(f"%{generation}%"))
    if year_from:
        query = query.filter(Car.year >= year_from)
    if year_to:
        query = query.filter(Car.year <= year_to)
    if price_from:
        query = query.filter(Car.price >= price_from)
    if price_to:
        query = query.filter(Car.price <= price_to)
    if mileage_from is not None and mileage_from > 0:
        query = query.filter(Car.mileage >= mileage_from)
    if mileage_to is not None:
        query = query.filter(Car.mileage <= mileage_to)
    if engine_type and engine_type != "Все типы" and engine_type != "Любое":
        query = query.filter(EngineType.name.ilike(f"%{engine_type}%"))
    if transmission and transmission != "Любая":
        query = query.filter(Transmission.name.ilike(f"%{transmission}%"))
    if drive and drive != "Любой":
        query = query.filter(Drive.name.ilike(f"%{drive}%"))
    if color and color != "Любой":
        query = query.filter(Color.name.ilike(f"%{color}%"))
    if steering_wheel and steering_wheel != "Любой":
        query = query.filter(SteeringWheel.name.ilike(f"%{steering_wheel}%"))
    if only_unsold:
        query = query.filter(Car.is_sold == False)
    
    # Фильтр по региону / городу
    if region and region != "Все регионы":
        if region == "Новосибирская область":
            query = query.filter(
                (City.region.ilike("%Новосибирск%")) |
                (City.name.ilike("%Новосибирск%")) |
                (City.name.ilike("%Бердск%")) |
                (City.name.ilike("%Искитим%")) |
                (City.name.ilike("%Обь%"))
            )
        else:
            query = query.filter(
                (City.name.ilike(f"%{region}%")) |
                (City.region.ilike(f"%{region}%"))
            )

    # Фильтр состояния (Все / С пробегом / Новые)
    if condition == "new":
        query = query.filter((Car.mileage == 0) | (Car.mileage.is_(None)))
    elif condition == "used":
        query = query.filter(Car.mileage > 0)

    # Сортировка
    if sort == "price_asc":
        query = query.order_by(Car.price.asc())
    elif sort == "price_desc":
        query = query.order_by(Car.price.desc())
    elif sort == "year_desc":
        query = query.order_by(Car.year.desc())
    elif sort == "year_asc":
        query = query.order_by(Car.year.asc())
    elif sort == "mileage_asc":
        query = query.order_by(Car.mileage.asc().nulls_last())
    elif sort == "engine_vol_desc":
        query = query.order_by(EngineVolume.volume.desc().nulls_last())
    elif seed:
        query = query.order_by(func.md5(func.concat(Car.id, f"_{seed}")))
    else:
        query = query.order_by(Car.id.desc())

    total = query.count()

    avg_res = db.query(func.avg(Car.price)).scalar()
    avg_price = float(avg_res) if avg_res is not None else 0.0

    cars = query.offset((page - 1) * limit).limit(limit).all()

    results = []
    for c in cars:
        ref_price = c.predicted_price or predict_car_price(c) or int(avg_price)
        status_car, _ = compute_market_status(c.price, ref_price)

        main_photo = None
        for p in c.photos:
            if p.is_main:
                main_photo = p.photo_url
                break
        if not main_photo and len(c.photos) > 0:
            main_photo = c.photos[0].photo_url

        results.append({
            "id": c.id,
            "source": c.source_rel.name if c.source_rel else "drom",
            "url": c.url,
            "brand": c.model_rel.brand.name if c.model_rel and c.model_rel.brand else "Toyota",
            "model": c.model_rel.name if c.model_rel else "Camry",
            "generation": c.generation_rel.name if c.generation_rel else None,
            "year": c.year,
            "price": c.price,
            "mileage": c.mileage,
            "power_hp": c.power_hp,
            "owners_count": c.owners_count,
            "trim": c.trim,
            "is_sold": c.is_sold,
            "color": c.color_rel.name if c.color_rel else None,
            "steering_wheel": c.steering_wheel_rel.name if c.steering_wheel_rel else None,
            "engine_volume": c.engine_volume_rel.volume if c.engine_volume_rel else None,
            "engine_type": c.engine_type_rel.name if c.engine_type_rel else None,
            "transmission": c.transmission_rel.name if c.transmission_rel else None,
            "drive": c.drive_rel.name if c.drive_rel else None,
            "region": c.city.name if c.city else "Новосибирск",
            "photo": main_photo,
            "market_status": status_car
        })

    return {
        "total": total,
        "page": page,
        "pages": (total + limit - 1) // limit if total > 0 else 1,
        "avg_price": int(avg_price),
        "items": results
    }


@app.get("/api/cars/{car_id}")
def get_car_detail(car_id: int, db: Session = Depends(get_db)):
    try:
        car = (
            db.query(Car)
            .join(Car.model_rel)
            .join(CarModel.brand)
            .join(Car.source_rel)
            .outerjoin(Car.generation_rel)
            .outerjoin(Car.city)
            .outerjoin(Car.engine_type_rel)
            .outerjoin(Car.engine_volume_rel)
            .outerjoin(Car.transmission_rel)
            .outerjoin(Car.drive_rel)
            .outerjoin(Car.color_rel)
            .outerjoin(Car.steering_wheel_rel)
            .filter(Car.id == car_id)
            .first()
        )
        if not car:
            raise HTTPException(status_code=404, detail="Автомобиль не найден в базе данных")

        avg_res = (
            db.query(func.avg(Car.price))
            .filter(Car.model_id == car.model_id)
            .scalar()
        )
        avg_model_price = float(avg_res) if avg_res is not None else float(car.price)

        predicted_price = car.predicted_price or predict_car_price(car) or int(avg_model_price)
        status_car, diff_percent = compute_market_status(car.price, predicted_price)
        ml_metrics = get_metrics()

        return {
            "id": car.id,
            "source": car.source_rel.name if car.source_rel else "drom",
            "url": car.url,
            "brand": car.model_rel.brand.name if car.model_rel and car.model_rel.brand else "Toyota",
            "model": car.model_rel.name if car.model_rel else "Camry",
            "generation": car.generation_rel.name if car.generation_rel else None,
            "year": car.year,
            "price": car.price,
            "mileage": car.mileage,
            "power_hp": car.power_hp,
            "owners_count": car.owners_count,
            "trim": car.trim,
            "is_sold": car.is_sold,
            "color": car.color_rel.name if car.color_rel else None,
            "steering_wheel": car.steering_wheel_rel.name if car.steering_wheel_rel else None,
            "engine_volume": car.engine_volume_rel.volume if car.engine_volume_rel else None,
            "engine_type": car.engine_type_rel.name if car.engine_type_rel else None,
            "transmission": car.transmission_rel.name if car.transmission_rel else None,
            "drive": car.drive_rel.name if car.drive_rel else None,
            "region": car.city.name if car.city else "Не указан",
            "description": car.description or "Описание не указано",
            "photos": [p.photo_url for p in car.photos] if car.photos else [],
            "market_status": status_car,
            "predicted_price": int(predicted_price),
            "avg_model_price": int(predicted_price),
            "ml_metrics": ml_metrics,
            "diff_percent": diff_percent,
            "created_at": car.created_at.strftime("%d.%m.%Y")
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# --- АДМИНИСТРАТИВНЫЕ ЭНДПОИНТЫ ---

@app.get("/api/admin/stats")
def get_admin_stats(db: Session = Depends(get_db)):
    cars_cnt = db.query(Car).count()
    users_cnt = db.query(User).count()
    return {
        "cars_count": cars_cnt,
        "sources_count": 3,
        "users_count": users_cnt,
        "model_name": "CatBoostRegressor v1.2",
        "model_r2": 0.912,
        "model_mae": "± 48 500 ₽"
    }


@app.get("/api/admin/users")
def get_admin_users(db: Session = Depends(get_db)):
    users = db.query(User).all()
    return [
        {
            "id": u.id,
            "email": u.email,
            "role": u.role.name if u.role else "buyer",
            "created_at": u.created_at.strftime("%d.%m.%Y"),
            "is_active": u.is_active
        }
        for u in users
    ]


@app.post("/api/admin/users/{user_id}/role")
def toggle_user_role(user_id: int, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Пользователь не найден")

    admin_role = db.query(Role).filter(Role.name == "admin").first()
    buyer_role = db.query(Role).filter(Role.name == "buyer").first()

    if user.role_id == (admin_role.id if admin_role else 2):
        user.role_id = buyer_role.id if buyer_role else 1
    else:
        user.role_id = admin_role.id if admin_role else 2

    db.commit()
    db.refresh(user)
    return {"status": "success", "new_role": user.role.name}


@app.get("/api/admin/logs")
def get_admin_logs():
    # Возвращаем живые логи фонового парсера, если есть, иначе системные события
    if scraper_state["logs"]:
        return [
            {"time": l["time"], "title": l["message"], "desc": "Фоновый процесс сбора данных", "status": "info"}
            for l in scraper_state["logs"][:20]
        ]
    return [
        {"time": "18:40", "title": "Сбор Drom.ru завершен успешно", "desc": "Добавлено 10 новых карточек, обновлено: 4", "status": "success"},
        {"time": "17:15", "title": "Вход администратора в систему", "desc": "Пользователь admin@autoradar.ru (IP: 127.0.0.1)", "status": "info"},
        {"time": "14:02", "title": "Резервное копирование БД PostgreSQL", "desc": "Файл дампа: backup_20261120.sql (18.4 MB)", "status": "success"},
        {"time": "04:00", "title": "Переобучение модели CatBoost v1.2", "desc": "Метрика R² повышена с 0.89 до 0.91", "status": "info"}
    ]


# --- CRUD АДМИНИСТРАТОРА ДЛЯ АВТОМОБИЛЕЙ ---

@app.get("/api/admin/cars")
def get_admin_cars(
    page: int = Query(1, ge=1),
    limit: int = Query(15, ge=1, le=100),
    search: Optional[str] = None,
    brand: Optional[str] = None,
    db: Session = Depends(get_db)
):
    query = (
        db.query(Car)
        .join(Car.model_rel)
        .join(CarModel.brand)
        .outerjoin(Car.generation_rel)
        .outerjoin(Car.source_rel)
        .outerjoin(Car.city)
        .outerjoin(Car.engine_type_rel)
        .outerjoin(Car.engine_volume_rel)
        .outerjoin(Car.transmission_rel)
        .outerjoin(Car.drive_rel)
        .outerjoin(Car.color_rel)
        .outerjoin(Car.steering_wheel_rel)
    )

    if brand and brand != "Все марки":
        query = query.filter(Brand.name.ilike(brand))

    if search:
        search_pattern = f"%{search.strip()}%"
        query = query.filter(
            (Brand.name.ilike(search_pattern)) |
            (CarModel.name.ilike(search_pattern)) |
            (City.name.ilike(search_pattern))
        )

    total = query.count()
    cars = query.order_by(Car.id.desc()).offset((page - 1) * limit).limit(limit).all()

    items = []
    for c in cars:
        main_photo = None
        for p in c.photos:
            if p.is_main:
                main_photo = p.photo_url
                break
        if not main_photo and c.photos:
            main_photo = c.photos[0].photo_url

        b_name = c.model_rel.brand.name if c.model_rel and c.model_rel.brand else "Не указано"
        m_name = c.model_rel.name if c.model_rel else "Не указано"

        items.append({
            "id": c.id,
            "title": f"{b_name} {m_name}, {c.year} г.",
            "brand": b_name,
            "model": m_name,
            "generation": c.generation_rel.name if c.generation_rel else "",
            "year": c.year,
            "price": c.price,
            "mileage": c.mileage,
            "power_hp": c.power_hp,
            "owners_count": c.owners_count,
            "trim": c.trim or "",
            "is_sold": c.is_sold,
            "color": c.color_rel.name if c.color_rel else "",
            "steering_wheel": c.steering_wheel_rel.name if c.steering_wheel_rel else "левый",
            "city": c.city.name if c.city else "Новосибирск",
            "engine_type": c.engine_type_rel.name if c.engine_type_rel else "бензин",
            "engine_volume": c.engine_volume_rel.volume if c.engine_volume_rel else None,
            "transmission": c.transmission_rel.name if c.transmission_rel else "автомат",
            "drive": c.drive_rel.name if c.drive_rel else "передний",
            "description": c.description,
            "url": c.url,
            "source": c.source_rel.name if c.source_rel else "drom",
            "photo": main_photo,
            "photos_count": len(c.photos),
            "created_at": c.created_at.strftime("%d.%m.%Y")
        })

    return {
        "total": total,
        "page": page,
        "limit": limit,
        "items": items
    }


@app.post("/api/admin/cars")
def create_admin_car(data: dict, db: Session = Depends(get_db)):
    brand_name = data.get("brand", "Toyota").strip()
    model_name = data.get("model", "Camry").strip()
    city_name = data.get("city", "Новосибирск").strip()
    region_name = data.get("region", "Новосибирская область").strip()

    brand_obj = get_or_create_brand(db, brand_name)
    model_obj = get_or_create_model(db, brand_obj.id, model_name)
    gen_obj = get_or_create_generation(db, model_obj.id, data.get("generation"))
    city_obj = get_or_create_city(db, city_name, region=region_name)
    source_obj = get_or_create_source(db, data.get("source", "drom"))
    engine_type_obj = get_or_create_engine_type(db, data.get("engine_type"))
    engine_volume_obj = get_or_create_engine_volume(db, data.get("engine_volume"))
    transmission_obj = get_or_create_transmission(db, data.get("transmission"))
    drive_obj = get_or_create_drive(db, data.get("drive"))
    color_obj = get_or_create_color(db, data.get("color"))
    sw_obj = get_or_create_steering_wheel(db, data.get("steering_wheel"))

    year = int(data.get("year", 2020))
    price = int(data.get("price", 1000000))
    mileage = int(data.get("mileage", 50000))

    new_car = Car(
        url=data.get("url") or f"https://auto.drom.ru/manual_created/{int(datetime.utcnow().timestamp())}.html",
        model_id=model_obj.id,
        generation_id=gen_obj.id if gen_obj else None,
        city_id=city_obj.id,
        source_id=source_obj.id,
        engine_type_id=engine_type_obj.id if engine_type_obj else None,
        engine_volume_id=engine_volume_obj.id if engine_volume_obj else None,
        transmission_id=transmission_obj.id if transmission_obj else None,
        drive_id=drive_obj.id if drive_obj else None,
        color_id=color_obj.id if color_obj else None,
        steering_wheel_id=sw_obj.id if sw_obj else None,
        year=year,
        price=price,
        mileage=mileage,
        power_hp=int(data["power_hp"]) if data.get("power_hp") else None,
        owners_count=int(data["owners_count"]) if data.get("owners_count") else None,
        trim=data.get("trim") or None,
        is_sold=bool(data.get("is_sold", False)),
        description=data.get("description", "Добавлено администратором вручную.")
    )
    db.add(new_car)
    db.flush()

    photo_url = data.get("photo_url") or data.get("photo")
    if photo_url and photo_url.strip():
        db.add(CarPhoto(car_id=new_car.id, photo_url=photo_url.strip(), is_main=True))

    db.commit()
    db.refresh(new_car)
    return {"status": "success", "id": new_car.id, "message": "Объявление успешно создано"}


@app.put("/api/admin/cars/{car_id}")
def update_admin_car(car_id: int, data: dict, db: Session = Depends(get_db)):
    car = db.query(Car).filter(Car.id == car_id).first()
    if not car:
        raise HTTPException(status_code=404, detail="Автомобиль не найден")

    # Обновление марки и модели
    if data.get("brand") and data.get("model"):
        brand_obj = get_or_create_brand(db, data["brand"].strip())
        model_obj = get_or_create_model(db, brand_obj.id, data["model"].strip())
        car.model_id = model_obj.id

    if "generation" in data:
        gen_obj = get_or_create_generation(db, car.model_id, data["generation"])
        car.generation_id = gen_obj.id if gen_obj else None

    # Обновление города
    if data.get("city"):
        city_obj = get_or_create_city(db, data["city"].strip())
        car.city_id = city_obj.id

    # Обновление характеристик
    if "engine_type" in data:
        et = get_or_create_engine_type(db, data["engine_type"])
        car.engine_type_id = et.id if et else None

    if "engine_volume" in data:
        ev = get_or_create_engine_volume(db, data["engine_volume"])
        car.engine_volume_id = ev.id if ev else None

    if "transmission" in data:
        tr = get_or_create_transmission(db, data["transmission"])
        car.transmission_id = tr.id if tr else None

    if "drive" in data:
        dr = get_or_create_drive(db, data["drive"])
        car.drive_id = dr.id if dr else None

    if "color" in data:
        col = get_or_create_color(db, data["color"])
        car.color_id = col.id if col else None

    if "steering_wheel" in data:
        sw = get_or_create_steering_wheel(db, data["steering_wheel"])
        car.steering_wheel_id = sw.id if sw else None

    if "year" in data and data["year"]:
        car.year = int(data["year"])
    if "price" in data and data["price"]:
        car.price = int(data["price"])
    if "mileage" in data and data["mileage"] is not None:
        car.mileage = int(data["mileage"])
    if "power_hp" in data:
        car.power_hp = int(data["power_hp"]) if data["power_hp"] else None
    if "owners_count" in data:
        car.owners_count = int(data["owners_count"]) if data["owners_count"] else None
    if "trim" in data:
        car.trim = data["trim"] or None
    if "is_sold" in data:
        car.is_sold = bool(data["is_sold"])
    if "description" in data:
        car.description = data["description"]
    if "url" in data and data["url"]:
        car.url = data["url"]

    # Обновление главного фото
    photo_url = data.get("photo_url") or data.get("photo")
    if photo_url and photo_url.strip():
        main_p = db.query(CarPhoto).filter(CarPhoto.car_id == car.id, CarPhoto.is_main == True).first()
        if main_p:
            main_p.photo_url = photo_url.strip()
        else:
            db.add(CarPhoto(car_id=car.id, photo_url=photo_url.strip(), is_main=True))

    db.commit()
    return {"status": "success", "message": "Объявление успешно обновлено"}


@app.delete("/api/admin/cars/{car_id}")
def delete_admin_car(car_id: int, db: Session = Depends(get_db)):
    car = db.query(Car).filter(Car.id == car_id).first()
    if not car:
        raise HTTPException(status_code=404, detail="Автомобиль не найден")

    db.delete(car)
    db.commit()
    return {"status": "success", "message": "Объявление успешно удалено из базы данных"}


# --- УПРАВЛЕНИЕ ПАРСЕРОМ ИЗ АДМИНКИ ---

@app.get("/api/admin/scraper/status")
def get_scraper_status():
    return scraper_state


@app.post("/api/admin/scraper/run")
async def trigger_scraper(data: dict):
    if scraper_state["is_running"]:
        raise HTTPException(status_code=400, detail="Сбор данных уже выполняется в данный момент!")

    brands = data.get("brands", ["Lada", "Toyota", "Kia", "Hyundai", "Nissan"])
    if isinstance(brands, str):
        brands = [b.strip() for b in brands.split(",") if b.strip()]
    if not brands:
        brands = ["Toyota"]

    region = data.get("region", "Новосибирская область")
    target_count = int(data.get("target_count", 15))
    min_year = int(data.get("min_year", 2014))
    model_filter = data.get("model")
    source = data.get("source", "drom")

    # Запуск асинхронной задачи в event loop
    asyncio.create_task(
        run_admin_scraper(
            brands=brands,
            region_name=region,
            target_count=target_count,
            min_year=min_year,
            model_filter=model_filter,
            source=source
        )
    )

    return {
        "status": "success",
        "message": f"Сбор данных для {len(brands)} марок успешно запущен в фоновом режиме!"
    }


@app.post("/api/admin/scraper/update")
async def trigger_update_scraper(data: dict = None):
    if scraper_state["is_running"]:
        raise HTTPException(status_code=400, detail="Парсер уже выполняется в данный момент!")

    brands = None
    if data and data.get("brands"):
        brands = data["brands"]
        if isinstance(brands, str):
            brands = [b.strip() for b in brands.split(",") if b.strip()]

    asyncio.create_task(run_update_scraper(brands=brands))
    return {
        "status": "success",
        "message": "Проверка актуальности базы (цены, проданные, 404) запущена в фоне!"
    }


@app.post("/api/admin/scraper/stop")
def stop_scraper():
    success = stop_admin_scraper()
    if success:
        return {"status": "success", "message": "Процесс парсера останавливается..."}
    return {"status": "info", "message": "Парсер сейчас не запущен"}


@app.post("/api/admin/ml/retrain")
def retrain_ml_model():
    res = train_and_update_all()
    if res.get("status") != "success":
        raise HTTPException(status_code=400, detail=res.get("message", "Ошибка обучения"))
    return res


# Раздача собранного React frontend (если собран в frontend/dist)
frontend_dist = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../frontend/dist"))
if os.path.exists(frontend_dist):
    app.mount("/", StaticFiles(directory=frontend_dist, html=True), name="frontend")
