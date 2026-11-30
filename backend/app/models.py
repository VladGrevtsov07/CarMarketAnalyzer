from datetime import datetime
from sqlalchemy import (
    Column, Integer, String, Float, Text,
    DateTime, ForeignKey, Boolean, UniqueConstraint
)
from sqlalchemy.orm import relationship
from .database import Base


# --- 1. Справочник ролей (3НФ для пользователей) ---
class Role(Base):
    __tablename__ = "roles"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(50), unique=True, nullable=False)  # 'admin', 'buyer'

    users = relationship("User", back_populates="role")


# --- 2. Пользователи ---
class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    role_id = Column(Integer, ForeignKey("roles.id"), nullable=False, default=1)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    role = relationship("Role", back_populates="users")
    favorites = relationship("Favorite", back_populates="user", cascade="all, delete-orphan")
    search_history = relationship("SearchHistory", back_populates="user", cascade="all, delete-orphan")


# --- 3. Справочник марок (3НФ: исключаем дубли марок) ---
class Brand(Base):
    __tablename__ = "brands"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), unique=True, index=True, nullable=False)  # "Toyota", "BMW"

    models = relationship("CarModel", back_populates="brand", cascade="all, delete-orphan")


# --- 4. Справочник моделей (3НФ: модель зависит от марки) ---
class CarModel(Base):
    __tablename__ = "car_models"

    id = Column(Integer, primary_key=True, index=True)
    brand_id = Column(Integer, ForeignKey("brands.id"), nullable=False)
    name = Column(String(100), index=True, nullable=False)  # "Camry", "Corolla"

    brand = relationship("Brand", back_populates="models")
    cars = relationship("Car", back_populates="model_rel")

    __table_args__ = (
        UniqueConstraint('brand_id', 'name', name='uq_brand_model'),
    )


# --- 5. Справочник городов/регионов (3НФ) ---
class City(Base):
    __tablename__ = "cities"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), unique=True, index=True, nullable=False)  # "Новосибирск", "Москва"
    region = Column(String(100), index=True, nullable=True)             # "Новосибирская область"

    cars = relationship("Car", back_populates="city")


# --- 6. Основная таблица автомобилей ---
class Car(Base):
    __tablename__ = "cars"

    id = Column(Integer, primary_key=True, index=True)
    source = Column(String(50), nullable=False)             # drom, avito, autoru
    url = Column(String(1000), unique=True, nullable=False) # ссылка на объявление

    model_id = Column(Integer, ForeignKey("car_models.id"), nullable=False)
    city_id = Column(Integer, ForeignKey("cities.id"), nullable=True)

    year = Column(Integer, index=True, nullable=False)      # Год выпуска
    price = Column(Integer, index=True, nullable=False)     # Цена в рублях
    mileage = Column(Integer, index=True, nullable=True)    # Пробег (км)
    
    engine_volume = Column(Float, nullable=True)            # 2.5
    engine_type = Column(String(50), nullable=True)         # бензин, дизель, гибрид
    transmission = Column(String(50), nullable=True)        # автомат, механика
    drive = Column(String(50), nullable=True)               # передний, полный, задний
    
    description = Column(Text, nullable=True)

    # ML-заглушки (под будущее обучение)
    predicted_price = Column(Integer, nullable=True)
    price_deviation = Column(String(50), nullable=True)     # below_market, market, above_market
    wear_score = Column(Float, nullable=True)

    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Связи
    model_rel = relationship("CarModel", back_populates="cars")
    city = relationship("City", back_populates="cars")
    photos = relationship("CarPhoto", back_populates="car", cascade="all, delete-orphan")
    favorites = relationship("Favorite", back_populates="car", cascade="all, delete-orphan")


# --- 7. Фотографии автомобилей (1НФ: убрали JSON-массив) ---
class CarPhoto(Base):
    __tablename__ = "car_photos"

    id = Column(Integer, primary_key=True, index=True)
    car_id = Column(Integer, ForeignKey("cars.id"), nullable=False)
    photo_url = Column(String(1000), nullable=False)
    is_main = Column(Boolean, default=False)

    car = relationship("Car", back_populates="photos")


# --- 8. Избранное ---
class Favorite(Base):
    __tablename__ = "favorites"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    car_id = Column(Integer, ForeignKey("cars.id"), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="favorites")
    car = relationship("Car", back_populates="favorites")

    __table_args__ = (
        UniqueConstraint('user_id', 'car_id', name='uq_user_car_favorite'),
    )


# --- 9. История поисковых запросов ---
class SearchHistory(Base):
    __tablename__ = "search_history"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    query_text = Column(String(255), nullable=True)        # Текстовое описание поиска
    brand_name = Column(String(100), nullable=True)
    model_name = Column(String(100), nullable=True)
    year_from = Column(Integer, nullable=True)
    year_to = Column(Integer, nullable=True)
    price_from = Column(Integer, nullable=True)
    price_to = Column(Integer, nullable=True)
    filters_json = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="search_history")