from app.database import engine, Base, SessionLocal
from app.auth import hash_password
from app.models import (
    Role, User, Brand, CarModel, Generation, City,
    Source, EngineType, EngineVolume, Transmission, Drive,
    Color, SteeringWheel,
    Car, CarPhoto, Favorite, SearchHistory
)

def init_db():
    print("Пересоздаем таблицы в PostgreSQL (строгая 3НФ с отдельными справочниками)...")
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)

    db = SessionLocal()
    # 1. Базовые роли
    if not db.query(Role).first():
        db.add_all([
            Role(id=1, name="buyer"),
            Role(id=2, name="admin")
        ])

    # 2. Справочник источников
    if not db.query(Source).first():
        db.add_all([
            Source(name="drom"),
            Source(name="avito"),
            Source(name="autoru")
        ])

    # 3. Справочник типов двигателей
    if not db.query(EngineType).first():
        db.add_all([
            EngineType(name="бензин"),
            EngineType(name="дизель"),
            EngineType(name="гибрид"),
            EngineType(name="электро")
        ])

    # 4. Справочник КПП
    if not db.query(Transmission).first():
        db.add_all([
            Transmission(name="автомат"),
            Transmission(name="механика"),
            Transmission(name="вариатор"),
            Transmission(name="робот")
        ])

    # 5. Справочник приводов
    if not db.query(Drive).first():
        db.add_all([
            Drive(name="передний"),
            Drive(name="полный"),
            Drive(name="задний")
        ])

    # 5.1 Справочник руля
    if not db.query(SteeringWheel).first():
        db.add_all([
            SteeringWheel(name="левый"),
            SteeringWheel(name="правый")
        ])

    # 6. Учётная запись администратора
    admin_user = db.query(User).filter(User.email == "admin@autoradar.ru").first()
    if not admin_user:
        db.add(User(
            email="admin@autoradar.ru",
            hashed_password=hash_password("admin123"),
            role_id=2,
            is_active=True
        ))

    db.commit()
    db.close()
    print("Все таблицы 3НФ успешно созданы и базовые справочники заполнены!")

if __name__ == "__main__":
    init_db()
