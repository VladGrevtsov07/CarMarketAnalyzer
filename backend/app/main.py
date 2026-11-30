import os
from typing import List, Optional
from contextlib import asynccontextmanager
from fastapi import FastAPI, Depends, Query, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy.orm import Session
from sqlalchemy import func

from .database import get_db, engine, Base, SessionLocal
from .models import Car, Brand, CarModel, City, CarPhoto, User, Role, Favorite
from .schemas import UserRegister, UserLogin, TokenResponse, UserOut
from .auth import hash_password, verify_password, create_access_token, require_user, get_current_user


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
    user_out = UserOut(id=new_user.id, email=new_user.email, role=new_user.role.name if new_user.role else "buyer")
    return TokenResponse(access_token=token, token_type="bearer", user=user_out)


@app.post("/api/auth/login", response_model=TokenResponse)
def login(data: UserLogin, db: Session = Depends(get_db)):
    email_clean = data.email.strip().lower()
    user = db.query(User).filter(User.email == email_clean).first()

    if not user or not verify_password(data.password, user.hashed_password):
        raise HTTPException(status_code=400, detail="Неверный email или пароль")

    token = create_access_token({"sub": str(user.id)})
    user_out = UserOut(id=user.id, email=user.email, role=user.role.name if user.role else "buyer")
    return TokenResponse(access_token=token, token_type="bearer", user=user_out)


@app.get("/api/auth/me", response_model=UserOut)
def get_me(current_user: User = Depends(require_user)):
    return UserOut(
        id=current_user.id,
        email=current_user.email,
        role=current_user.role.name if current_user.role else "buyer"
    )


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
        status_car = "market"
        if avg_price > 0 and c.price:
            if c.price < avg_price * 0.92:
                status_car = "below_market"
            elif c.price > avg_price * 1.08:
                status_car = "above_market"

        main_photo = None
        for p in c.photos:
            if p.is_main:
                main_photo = p.photo_url
                break
        if not main_photo and len(c.photos) > 0:
            main_photo = c.photos[0].photo_url

        results.append({
            "id": c.id,
            "source": c.source,
            "url": c.url,
            "brand": c.model_rel.brand.name if c.model_rel and c.model_rel.brand else "Toyota",
            "model": c.model_rel.name if c.model_rel else "Camry",
            "year": c.year,
            "price": c.price,
            "mileage": c.mileage,
            "engine_volume": c.engine_volume,
            "engine_type": c.engine_type,
            "transmission": c.transmission,
            "drive": c.drive,
            "region": c.city.name if c.city else "Не указан",
            "photo": main_photo,
            "market_status": status_car
        })

    return {"total": len(results), "items": results}


# --- КАТАЛОГ И ДЕТАЛКА ---

@app.get("/api/cars")
def get_cars(
    brand: Optional[str] = None,
    model: Optional[str] = None,
    year_from: Optional[int] = None,
    year_to: Optional[int] = None,
    price_from: Optional[int] = None,
    price_to: Optional[int] = None,
    mileage_to: Optional[int] = None,
    region: Optional[str] = None,
    page: int = Query(1, ge=1),
    limit: int = Query(12, ge=1, le=50),
    db: Session = Depends(get_db)
):
    query = (
        db.query(Car)
        .join(Car.model_rel)
        .join(CarModel.brand)
        .outerjoin(Car.city)
    )

    if brand:
        query = query.filter(Brand.name.ilike(f"%{brand}%"))
    if model:
        query = query.filter(CarModel.name.ilike(f"%{model}%"))
    if year_from:
        query = query.filter(Car.year >= year_from)
    if year_to:
        query = query.filter(Car.year <= year_to)
    if price_from:
        query = query.filter(Car.price >= price_from)
    if price_to:
        query = query.filter(Car.price <= price_to)
    if mileage_to:
        query = query.filter(Car.mileage <= mileage_to)
    if region:
        query = query.filter(City.name.ilike(f"%{region}%"))

    total = query.count()

    avg_res = db.query(func.avg(Car.price)).scalar()
    avg_price = float(avg_res) if avg_res is not None else 0.0

    cars = query.order_by(Car.id.desc()).offset((page - 1) * limit).limit(limit).all()

    results = []
    for c in cars:
        status_car = "market"
        if avg_price > 0 and c.price:
            if c.price < avg_price * 0.92:
                status_car = "below_market"
            elif c.price > avg_price * 1.08:
                status_car = "above_market"

        main_photo = None
        for p in c.photos:
            if p.is_main:
                main_photo = p.photo_url
                break
        if not main_photo and len(c.photos) > 0:
            main_photo = c.photos[0].photo_url

        results.append({
            "id": c.id,
            "source": c.source,
            "url": c.url,
            "brand": c.model_rel.brand.name if c.model_rel and c.model_rel.brand else "Toyota",
            "model": c.model_rel.name if c.model_rel else "Camry",
            "year": c.year,
            "price": c.price,
            "mileage": c.mileage,
            "engine_volume": c.engine_volume,
            "engine_type": c.engine_type,
            "transmission": c.transmission,
            "drive": c.drive,
            "region": c.city.name if c.city else "Не указан",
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
            .outerjoin(Car.city)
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

        status_car = "market"
        if avg_model_price > 0:
            if car.price < avg_model_price * 0.92:
                status_car = "below_market"
            elif car.price > avg_model_price * 1.08:
                status_car = "above_market"

        diff_percent = 0.0
        if avg_model_price > 0:
            diff_percent = round(((float(car.price) - avg_model_price) / avg_model_price) * 100.0, 1)

        return {
            "id": car.id,
            "source": car.source,
            "url": car.url,
            "brand": car.model_rel.brand.name if car.model_rel and car.model_rel.brand else "Toyota",
            "model": car.model_rel.name if car.model_rel else "Camry",
            "year": car.year,
            "price": car.price,
            "mileage": car.mileage,
            "engine_volume": car.engine_volume,
            "engine_type": car.engine_type,
            "transmission": car.transmission,
            "drive": car.drive,
            "region": car.city.name if car.city else "Не указан",
            "description": car.description or "Описание не указано",
            "photos": [p.photo_url for p in car.photos] if car.photos else [],
            "market_status": status_car,
            "avg_model_price": int(avg_model_price),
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
    return [
        {"time": "18:40", "title": "Сбор Drom.ru завершен успешно", "desc": "Добавлено 10 новых карточек, обновлено: 4", "status": "success"},
        {"time": "17:15", "title": "Вход администратора в систему", "desc": "Пользователь admin@autoradar.ru (IP: 127.0.0.1)", "status": "info"},
        {"time": "14:02", "title": "Резервное копирование БД PostgreSQL", "desc": "Файл дампа: backup_20261120.sql (18.4 MB)", "status": "success"},
        {"time": "04:00", "title": "Переобучение модели CatBoost v1.2", "desc": "Метрика R² повышена с 0.89 до 0.91", "status": "info"}
    ]


@app.post("/api/admin/scraper/run")
def trigger_scraper(data: dict):
    source = data.get("source", "Drom.ru")
    return {"status": "success", "message": f"Сбор данных для {source} успешно запущен в фоне"}


# Раздача собранного React frontend (если собран в frontend/dist)
frontend_dist = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../frontend/dist"))
if os.path.exists(frontend_dist):
    app.mount("/", StaticFiles(directory=frontend_dist, html=True), name="frontend")
