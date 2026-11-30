from app.database import engine, Base, SessionLocal
from app.models import (
    Role, User, Brand, CarModel, City,
    Source, EngineType, EngineVolume, Transmission, Drive,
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

    db.commit()
    db.close()
    print("Все таблицы 3НФ успешно созданы и базовые справочники заполнены!")

if __name__ == "__main__":
    init_db()
