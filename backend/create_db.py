from app.database import engine, Base, SessionLocal
from app.models import Role, User, Brand, CarModel, City, Car, CarPhoto, Favorite, SearchHistory

def init_db():
    print("Пересоздаем таблицы в PostgreSQL (3НФ)...")
    # Удаляем старые таблицы и создаем новые
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)

    # Заполняем дефолтные роли
    db = SessionLocal()
    if not db.query(Role).first():
        buyer_role = Role(id=1, name="buyer")
        admin_role = Role(id=2, name="admin")
        db.add_all([buyer_role, admin_role])
        db.commit()
        print("Базовые роли (buyer, admin) добавлены!")
    db.close()

    print("Все таблицы 3НФ успешно созданы!")

if __name__ == "__main__":
    init_db()