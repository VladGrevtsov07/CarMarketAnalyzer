from datetime import datetime
from sqlalchemy import (
    Column, Integer, String, Float, Text,
    DateTime, ForeignKey, Boolean, UniqueConstraint
)
from sqlalchemy.orm import relationship
from .database import Base


# --- 1. Справочник ролей (3НФ) ---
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
    full_name = Column(String(100), nullable=True)
    default_region = Column(String(100), nullable=True, default="Новосибирская область")
    role_id = Column(Integer, ForeignKey("roles.id"), nullable=False, default=1)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    role = relationship("Role", back_populates="users")
    favorites = relationship("Favorite", back_populates="user", cascade="all, delete-orphan")
    search_history = relationship("SearchHistory", back_populates="user", cascade="all, delete-orphan")

    @property
    def is_admin(self) -> bool:
        return bool(self.role and self.role.name == "admin")


# --- 3. Справочник марок (3НФ) ---
class Brand(Base):
    __tablename__ = "brands"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), unique=True, index=True, nullable=False)  # "Toyota", "Lada"

    models = relationship("CarModel", back_populates="brand", cascade="all, delete-orphan")


# --- 4. Справочник моделей (3НФ: модель зависит от марки) ---
class CarModel(Base):
    __tablename__ = "car_models"

    id = Column(Integer, primary_key=True, index=True)
    brand_id = Column(Integer, ForeignKey("brands.id"), nullable=False)
    name = Column(String(100), index=True, nullable=False)  # "Camry", "Vesta"

    brand = relationship("Brand", back_populates="models")
    generations = relationship("Generation", back_populates="model", cascade="all, delete-orphan")
    cars = relationship("Car", back_populates="model_rel")

    __table_args__ = (
        UniqueConstraint('brand_id', 'name', name='uq_brand_model'),
    )


# --- 4.1 Справочник поколений (3НФ: поколение зависит от модели) ---
class Generation(Base):
    __tablename__ = "generations"

    id = Column(Integer, primary_key=True, index=True)
    model_id = Column(Integer, ForeignKey("car_models.id"), nullable=False)
    name = Column(String(150), index=True, nullable=False)  # "2 поколение", "XV70"

    model = relationship("CarModel", back_populates="generations")
    cars = relationship("Car", back_populates="generation_rel")

    __table_args__ = (
        UniqueConstraint('model_id', 'name', name='uq_model_generation'),
    )


# --- 5. Справочник городов/регионов (3НФ) ---
class City(Base):
    __tablename__ = "cities"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), unique=True, index=True, nullable=False)  # "Новосибирск"
    region = Column(String(100), index=True, nullable=True)             # "Новосибирская область"

    cars = relationship("Car", back_populates="city")


# --- 6. Справочник классифайдов-источников (3НФ) ---
class Source(Base):
    __tablename__ = "sources"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(50), unique=True, nullable=False)  # "drom", "avito", "autoru"

    cars = relationship("Car", back_populates="source_rel")


# --- 7. Справочник типов двигателей / топлива (3НФ) ---
class EngineType(Base):
    __tablename__ = "engine_types"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(50), unique=True, nullable=False)  # "бензин", "дизель", "гибрид", "электро"

    cars = relationship("Car", back_populates="engine_type_rel")


# --- 8. Справочник объемов двигателей (3НФ) ---
class EngineVolume(Base):
    __tablename__ = "engine_volumes"

    id = Column(Integer, primary_key=True, index=True)
    volume = Column(Float, unique=True, nullable=False)  # 1.6, 2.0, 2.5

    cars = relationship("Car", back_populates="engine_volume_rel")


# --- 9. Справочник типов коробок передач (3НФ) ---
class Transmission(Base):
    __tablename__ = "transmissions"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(50), unique=True, nullable=False)  # "автомат", "механика", "вариатор", "робот"

    cars = relationship("Car", back_populates="transmission_rel")


# --- 10. Справочник типов привода (3НФ) ---
class Drive(Base):
    __tablename__ = "drives"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(50), unique=True, nullable=False)  # "передний", "полный", "задний"

    cars = relationship("Car", back_populates="drive_rel")


# --- 10.1 Справочник цветов (3НФ) ---
class Color(Base):
    __tablename__ = "colors"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(50), unique=True, nullable=False)  # "черный", "белый", "серый"

    cars = relationship("Car", back_populates="color_rel")


# --- 10.2 Справочник расположения руля (3НФ) ---
class SteeringWheel(Base):
    __tablename__ = "steering_wheels"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(50), unique=True, nullable=False)  # "левый", "правый"

    cars = relationship("Car", back_populates="steering_wheel_rel")


# --- 11. Основная таблица автомобилей ---
class Car(Base):
    __tablename__ = "cars"

    id = Column(Integer, primary_key=True, index=True)
    url = Column(String(1000), unique=True, nullable=False)  # Ссылка на исходное объявление

    # Внешние ключи справочников (3НФ)
    model_id = Column(Integer, ForeignKey("car_models.id"), nullable=False)
    generation_id = Column(Integer, ForeignKey("generations.id"), nullable=True)
    city_id = Column(Integer, ForeignKey("cities.id"), nullable=True)
    source_id = Column(Integer, ForeignKey("sources.id"), nullable=False)
    engine_type_id = Column(Integer, ForeignKey("engine_types.id"), nullable=True)
    engine_volume_id = Column(Integer, ForeignKey("engine_volumes.id"), nullable=True)
    transmission_id = Column(Integer, ForeignKey("transmissions.id"), nullable=True)
    drive_id = Column(Integer, ForeignKey("drives.id"), nullable=True)
    color_id = Column(Integer, ForeignKey("colors.id"), nullable=True)
    steering_wheel_id = Column(Integer, ForeignKey("steering_wheels.id"), nullable=True)

    year = Column(Integer, index=True, nullable=False)      # Год выпуска
    price = Column(Integer, index=True, nullable=False)     # Цена в рублях
    mileage = Column(Integer, index=True, nullable=True)    # Пробег (км)
    power_hp = Column(Integer, nullable=True)               # Мощность (л.с.)
    owners_count = Column(Integer, nullable=True)           # Количество владельцев
    trim = Column(String(255), nullable=True)               # Комплектация
    is_sold = Column(Boolean, default=False, nullable=False) # Статус: продан / в продаже
    description = Column(Text, nullable=True)

    # ML-заглушки
    predicted_price = Column(Integer, nullable=True)
    price_deviation = Column(String(50), nullable=True)
    wear_score = Column(Float, nullable=True)

    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Связи с сущностями
    model_rel = relationship("CarModel", back_populates="cars")
    generation_rel = relationship("Generation", back_populates="cars")
    city = relationship("City", back_populates="cars")
    source_rel = relationship("Source", back_populates="cars")
    engine_type_rel = relationship("EngineType", back_populates="cars")
    engine_volume_rel = relationship("EngineVolume", back_populates="cars")
    transmission_rel = relationship("Transmission", back_populates="cars")
    drive_rel = relationship("Drive", back_populates="cars")
    color_rel = relationship("Color", back_populates="cars")
    steering_wheel_rel = relationship("SteeringWheel", back_populates="cars")

    photos = relationship("CarPhoto", back_populates="car", cascade="all, delete-orphan")
    favorites = relationship("Favorite", back_populates="car", cascade="all, delete-orphan")


# --- 12. Фотографии автомобилей (1НФ) ---
class CarPhoto(Base):
    __tablename__ = "car_photos"

    id = Column(Integer, primary_key=True, index=True)
    car_id = Column(Integer, ForeignKey("cars.id"), nullable=False)
    photo_url = Column(String(1000), nullable=False)
    is_main = Column(Boolean, default=False)

    car = relationship("Car", back_populates="photos")


# --- 13. Избранное ---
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


# --- 14. История поисковых запросов ---
class SearchHistory(Base):
    __tablename__ = "search_history"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    query_text = Column(String(255), nullable=True)
    brand_name = Column(String(100), nullable=True)
    model_name = Column(String(100), nullable=True)
    year_from = Column(Integer, nullable=True)
    year_to = Column(Integer, nullable=True)
    price_from = Column(Integer, nullable=True)
    price_to = Column(Integer, nullable=True)
    filters_json = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="search_history")
