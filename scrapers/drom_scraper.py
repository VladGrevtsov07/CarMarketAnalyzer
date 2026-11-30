import asyncio
import os
import re
import sys
from bs4 import BeautifulSoup
from playwright.async_api import async_playwright

# Подключаем модули базы данных
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '../backend')))

from app.database import SessionLocal
from app.models import Brand, CarModel, City, Car, CarPhoto


def get_or_create_brand(db, name: str) -> Brand:
    name_clean = name.strip().title()
    brand = db.query(Brand).filter(Brand.name.ilike(name_clean)).first()
    if not brand:
        brand = Brand(name=name_clean)
        db.add(brand)
        db.flush()
    return brand


def get_or_create_model(db, brand_id: int, name: str) -> CarModel:
    name_clean = name.strip().title()
    model = db.query(CarModel).filter(
        CarModel.brand_id == brand_id,
        CarModel.name.ilike(name_clean)
    ).first()
    if not model:
        model = CarModel(brand_id=brand_id, name=name_clean)
        db.add(model)
        db.flush()
    return model


def get_or_create_city(db, name: str) -> City:
    name_clean = name.strip().title()
    city = db.query(City).filter(City.name.ilike(name_clean)).first()
    if not city:
        city = City(name=name_clean)
        db.add(city)
        db.flush()
    return city


async def parse_single_car(page, url: str):
    """Парсинг детальной страницы машины по твоему проверенному алгоритму"""
    try:
        await page.goto(url, wait_until="domcontentloaded", timeout=25000)
        html = await page.content()
        soup = BeautifulSoup(html, "html.parser")

        # 1. Заголовок и Год
        title_elem = soup.find("h1")
        title = title_elem.text.strip() if title_elem else "Toyota Camry"
        year_match = re.search(r'\b(19\d\d|20\d\d)\b', title)
        year = int(year_match.group(1)) if year_match else 2015

        # 2. Цена
        price = 0
        price_meta = soup.find("meta", attrs={"property": "product:price:amount"}) or soup.find("meta", attrs={"itemprop": "price"})
        if price_meta and price_meta.get("content"):
            try:
                price = int(float(price_meta["content"]))
            except ValueError:
                pass

        if not price:
            price_match = re.search(r'\"price\":\s*(\d+)', html)
            if price_match:
                price = int(price_match.group(1))

        # 3. Характеристики из таблицы
        specs = {}
        for tr in soup.find_all("tr"):
            cols = tr.find_all(["td", "th"])
            if len(cols) == 2:
                k = cols[0].text.strip().lower()
                v = cols[1].text.strip()
                if k and v:
                    specs[k] = v

        # Извлекаем характеристики
        # Двигатель и объем
        engine_str = specs.get("двигатель", "")
        engine_type = "бензин"
        engine_vol = None
        if "дизель" in engine_str.lower():
            engine_type = "дизель"
        elif "гибрид" in engine_str.lower():
            engine_type = "гибрид"
        elif "электро" in engine_str.lower():
            engine_type = "электро"

        vol_match = re.search(r'(\d[\.,]\d)\s?л', engine_str)
        if vol_match:
            engine_vol = float(vol_match.group(1).replace(',', '.'))

        # Коробка передач
        trans_str = specs.get("коробка передач", "").lower()
        transmission = "автомат"
        if "механика" in trans_str:
            transmission = "механика"
        elif "вариатор" in trans_str:
            transmission = "вариатор"

        # Привод
        drive_str = specs.get("привод", "").lower()
        drive = "передний"
        if "полный" in drive_str or "4wd" in drive_str:
            drive = "полный"
        elif "задний" in drive_str:
            drive = "задний"

        # Пробег
        mileage_str = specs.get("пробег", "") or specs.get("пробег, км", "")
        mileage = None
        if mileage_str:
            raw_m = re.sub(r'\D', '', mileage_str)
            if raw_m:
                mileage = int(raw_m)

        # 4. Описание
        description = "Описание от продавца отсутствует."
        desc_elem = soup.find("span", attrs={"data-ftid": "bull_description"}) or soup.find("div", attrs={"data-ftid": "bull_description"})
        if desc_elem:
            description = desc_elem.text.strip()

        # 5. ТОТ САМЫЙ РАБОЧИЙ ПАРСИНГ ВСЕХ ФОТОГРАФИЙ (gen1200)
        raw_photos = re.findall(r'https?://[^\s"\']+/gen1200\.[a-z]+', html)
        # Убираем дубликаты с сохранением порядка
        images = list(dict.fromkeys(raw_photos))

        return {
            "title": title,
            "year": year,
            "price": price,
            "mileage": mileage,
            "engine_volume": engine_vol,
            "engine_type": engine_type,
            "transmission": transmission,
            "drive": drive,
            "description": description,
            "images": images,
            "url": url
        }
    except Exception as e:
        print(f"Ошибка парсинга {url}: {e}")
        return None


async def run_scraper(brand_name="Toyota", model_name="Camry", city_name="Новосибирск", target_count=10):
    catalog_url = f"https://auto.drom.ru/novosibirsk/{brand_name.lower()}/{model_name.lower()}/"
    db = SessionLocal()

    # Очищаем старые объявления перед новым сбором
    print("=" * 60)
    print("Очищаем базу данных от старых объявлений...")
    db.query(CarPhoto).delete()
    db.query(Car).delete()
    db.commit()
    print("База очищена! Запускаем Playwright...")
    print("=" * 60)

    brand_obj = get_or_create_brand(db, brand_name)
    model_obj = get_or_create_model(db, brand_obj.id, model_name)
    city_obj = get_or_create_city(db, city_name)
    db.commit()

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(
            user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
            viewport={'width': 1920, 'height': 1080}
        )
        page = await context.new_page()

        # 1. Собираем ссылки на объявления
        print(f"Сбор ссылок из каталога: {catalog_url}")
        links = []
        page_num = 1

        while len(links) < target_count:
            url = f"{catalog_url}page{page_num}/" if page_num > 1 else catalog_url
            try:
                await page.goto(url, wait_until="domcontentloaded", timeout=25000)
                cards = await page.locator(f'a[href*="/{brand_name.lower()}/{model_name.lower()}/"]').all()

                page_new_links = 0
                for c in cards:
                    href = await c.get_attribute("href") or ""
                    if href.endswith(".html") and any(char.isdigit() for char in href.split("/")[-1]) and href not in links:
                        links.append(href)
                        page_new_links += 1
                        if len(links) >= target_count:
                            break

                print(f"Страница {page_num}: добавлено {page_new_links} ссылок (Всего: {len(links)})")
                if page_new_links == 0:
                    break
                page_num += 1
                await asyncio.sleep(1.0)
            except Exception as e:
                print(f"Ошибка при сборе ссылок: {e}")
                break

        print(f"\nСобрано {len(links)} ссылок. Начинаем глубокий сбор...\n")

        # 2. Глубокий парсинг каждого авто и запись в PostgreSQL
        for idx, car_url in enumerate(links, 1):
            print(f"[{idx}/{len(links)}] Парсим: {car_url}")
            data = await parse_single_car(page, car_url)
            if not data or not data["price"]:
                print("   Пропущено: нет цены или ошибка")
                continue

            # Создаем запись в таблице cars (3НФ)
            car_entry = Car(
                source="drom",
                url=data["url"],
                model_id=model_obj.id,
                city_id=city_obj.id,
                year=data["year"],
                price=data["price"],
                mileage=data["mileage"],
                engine_volume=data["engine_volume"],
                engine_type=data["engine_type"],
                transmission=data["transmission"],
                drive=data["drive"],
                description=data["description"]
            )
            db.add(car_entry)
            db.flush()

            # Сохраняем ВСЕ найденные gen1200 фото в car_photos
            photos_list = data["images"]
            print(f"   ✓ Собрано фотографий высокого качества: {len(photos_list)}")

            for p_idx, photo_url in enumerate(photos_list):
                db.add(CarPhoto(
                    car_id=car_entry.id,
                    photo_url=photo_url,
                    is_main=(p_idx == 0)
                ))

            db.commit()
            await asyncio.sleep(0.8)

        await browser.close()

    db.close()
    print("\n" + "=" * 60)
    print("УСПЕХ! Все авто с полными фотогалереями (gen1200) сохранены в базу!")
    print("=" * 60)


if __name__ == "__main__":
    # Собираем 10 машин для проверки
    asyncio.run(run_scraper("Toyota", "Camry", "Новосибирск", target_count=10))