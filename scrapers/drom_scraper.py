import asyncio
import os
import re
import sys
from bs4 import BeautifulSoup
from playwright.async_api import async_playwright

# Подключаем модули базы данных
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '../backend')))

from app.database import SessionLocal
from app.models import (
    Brand, CarModel, City, Car, CarPhoto,
    Source, EngineType, EngineVolume, Transmission, Drive
)


# Маппинг слагов Дрома на официальные названия марок
BRAND_CONFIG = [
    {"slug": "lada", "name": "Lada", "target": 45},
    {"slug": "toyota", "name": "Toyota", "target": 45},
    {"slug": "kia", "name": "Kia", "target": 45},
    {"slug": "hyundai", "name": "Hyundai", "target": 45},
    {"slug": "nissan", "name": "Nissan", "target": 45},
]


def get_or_create_source(db, name: str = "drom") -> Source:
    name_clean = name.strip().lower()
    src = db.query(Source).filter(Source.name == name_clean).first()
    if not src:
        src = Source(name=name_clean)
        db.add(src)
        db.flush()
    return src


def get_or_create_engine_type(db, name: str) -> EngineType:
    if not name:
        return None
    name_clean = name.strip().lower()
    et = db.query(EngineType).filter(EngineType.name == name_clean).first()
    if not et:
        et = EngineType(name=name_clean)
        db.add(et)
        db.flush()
    return et


def get_or_create_engine_volume(db, volume: float) -> EngineVolume:
    if not volume:
        return None
    vol_round = round(float(volume), 1)
    ev = db.query(EngineVolume).filter(EngineVolume.volume == vol_round).first()
    if not ev:
        ev = EngineVolume(volume=vol_round)
        db.add(ev)
        db.flush()
    return ev


def get_or_create_transmission(db, name: str) -> Transmission:
    if not name:
        return None
    name_clean = name.strip().lower()
    tr = db.query(Transmission).filter(Transmission.name == name_clean).first()
    if not tr:
        tr = Transmission(name=name_clean)
        db.add(tr)
        db.flush()
    return tr


def get_or_create_drive(db, name: str) -> Drive:
    if not name:
        return None
    name_clean = name.strip().lower()
    dr = db.query(Drive).filter(Drive.name == name_clean).first()
    if not dr:
        dr = Drive(name=name_clean)
        db.add(dr)
        db.flush()
    return dr


def get_or_create_brand(db, name: str) -> Brand:
    name_clean = name.strip()
    brand = db.query(Brand).filter(Brand.name.ilike(name_clean)).first()
    if not brand:
        brand = Brand(name=name_clean)
        db.add(brand)
        db.flush()
    return brand


def get_or_create_model(db, brand_id: int, name: str) -> CarModel:
    name_clean = name.strip()
    model = db.query(CarModel).filter(
        CarModel.brand_id == brand_id,
        CarModel.name.ilike(name_clean)
    ).first()
    if not model:
        model = CarModel(brand_id=brand_id, name=name_clean)
        db.add(model)
        db.flush()
    return model


def get_or_create_city(db, name: str, region: str = "Новосибирская область") -> City:
    name_clean = name.strip().title()
    city = db.query(City).filter(City.name.ilike(name_clean)).first()
    if not city:
        city = City(name=name_clean, region=region)
        db.add(city)
        db.flush()
    elif not city.region and region:
        city.region = region
        db.flush()
    return city


async def parse_single_car(page, url: str, brand_name: str):
    """Глубокий сбор данных отдельного объявления с извлечением модели и фото gen1200"""
    try:
        await page.goto(url, wait_until="domcontentloaded", timeout=25000)
        html = await page.content()
        soup = BeautifulSoup(html, "html.parser")

        # 1. Заголовок и Год
        title_elem = soup.find("h1")
        title = title_elem.text.strip() if title_elem else f"{brand_name} Авто"
        year_match = re.search(r'\b(20\d\d|19\d\d)\b', title)
        year = int(year_match.group(1)) if year_match else 2018

        # Пропускаем авто старше 10 лет (до 2014 года)
        if year < 2014:
            return None

        # 2. Модель авто
        # Извлекаем из хлебных крошек или URL
        url_parts = url.split('/')
        model_slug = url_parts[5] if len(url_parts) > 5 else "model"
        
        # Ищем точное название модели в хлебных крошках Дрома
        model_name = None
        for a in soup.find_all("a", href=re.compile(rf'/{url_parts[4]}/{model_slug}/')):
            t = a.text.strip()
            if t and t.lower() != brand_name.lower():
                model_name = t
                break

        if not model_name:
            # Преобразуем слаг URL: iskra_cross -> Iskra Cross, rav4 -> Rav4
            model_name = model_slug.replace('_', ' ').title()

        # 3. Город и регион
        city_name = "Новосибирск"
        for div in soup.find_all(["div", "span", "p"]):
            t = div.text.strip()
            if t.startswith("Город:"):
                city_name = t.replace("Город:", "").strip().title()
                break

        # 4. Цена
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

        if not price:
            # Ищем по заголовку или тексту
            pr_match = re.search(r'(\d[\d\s]{3,})\s*₽', html)
            if pr_match:
                raw_pr = re.sub(r'\D', '', pr_match.group(1))
                if raw_pr:
                    price = int(raw_pr)

        # 5. Характеристики из таблицы
        specs = {}
        for tr in soup.find_all("tr"):
            cols = tr.find_all(["td", "th"])
            if len(cols) == 2:
                k = cols[0].text.strip().lower()
                v = cols[1].text.strip()
                if k and v:
                    specs[k] = v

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

        # КПП
        trans_str = specs.get("коробка передач", "").lower()
        transmission = "автомат"
        if "механика" in trans_str:
            transmission = "механика"
        elif "вариатор" in trans_str:
            transmission = "вариатор"
        elif "робот" in trans_str:
            transmission = "робот"

        # Привод
        drive_str = specs.get("привод", "").lower()
        drive = "передний"
        if "полный" in drive_str or "4wd" in drive_str or "awd" in drive_str:
            drive = "полный"
        elif "задний" in drive_str:
            drive = "задний"

        # Пробег
        mileage_str = specs.get("пробег", "") or specs.get("пробег, км", "")
        mileage = 0
        if "новый" in mileage_str.lower():
            mileage = 0
        elif mileage_str:
            raw_m = re.sub(r'\D', '', mileage_str)
            if raw_m:
                mileage = int(raw_m)

        # Описание продавца
        description = "Описание от продавца отсутствует."
        desc_elem = soup.find("span", attrs={"data-ftid": "bull_description"}) or soup.find("div", attrs={"data-ftid": "bull_description"})
        if desc_elem:
            description = desc_elem.text.strip()

        # 6. Фотографии оригинального высокого разрешения (gen1200)
        raw_photos = re.findall(r'https?://[^\s"\']+/gen1200\.[a-z]+', html)
        images = list(dict.fromkeys(raw_photos))

        return {
            "title": title,
            "brand": brand_name,
            "model": model_name,
            "city": city_name,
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
        print(f"   [Ошибка] {url}: {e}")
        return None


async def collect_brand_links(page, brand_slug: str, target_count: int = 45):
    """Сбор прямых ссылок на объявления марки с фильтром не старше 10 лет (?minyear=2014)"""
    base_url = f"https://auto.drom.ru/novosibirsk/{brand_slug}/?minyear=2014"
    links = []
    page_num = 1

    print(f"\nСбор ссылок каталога для {brand_slug.upper()} (цель: {target_count} авто)...")

    while len(links) < target_count and page_num <= 5:
        url = f"https://auto.drom.ru/novosibirsk/{brand_slug}/page{page_num}/?minyear=2014" if page_num > 1 else base_url
        try:
            await page.goto(url, wait_until="domcontentloaded", timeout=25000)
            cards = await page.locator('a[data-ftid="bull_title"]').all()
            if not cards:
                cards = await page.locator(f'a[href*="/{brand_slug}/"]').all()

            added = 0
            for c in cards:
                href = await c.get_attribute("href") or ""
                if href.endswith(".html") and any(ch.isdigit() for ch in href.split("/")[-1]) and href not in links:
                    links.append(href)
                    added += 1
                    if len(links) >= target_count:
                        break

            print(f"  Стр. {page_num}: найдено +{added} ссылок (всего собрано: {len(links)})")
            if added == 0:
                break
            page_num += 1
            await asyncio.sleep(0.5)
        except Exception as e:
            print(f"  Ошибка перехода на стр. {page_num}: {e}")
            break

    return links[:target_count]


async def process_brand(context, brand_info, sem, db):
    """Сбор и сохранение всех объявлений для одной марки с контролем параллелизма"""
    slug = brand_info["slug"]
    brand_name = brand_info["name"]
    target = brand_info["target"]

    catalog_page = await context.new_page()
    try:
        links = await collect_brand_links(catalog_page, slug, target)
    finally:
        await catalog_page.close()

    print(f"\n--- Старт детального сбора [{brand_name}]: {len(links)} объявлений ---")
    brand_obj = get_or_create_brand(db, brand_name)
    db.commit()

    saved_count = 0

    async def fetch_and_save(url, idx):
        nonlocal saved_count
        async with sem:
            page = await context.new_page()
            try:
                data = await parse_single_car(page, url, brand_name)
                if not data or not data["price"]:
                    return

                # Проверяем на дубликат по URL
                existing_car = db.query(Car).filter(Car.url == data["url"]).first()
                if existing_car:
                    return

                # Модель, город и характеристики в отдельных сущностях (3НФ)
                model_obj = get_or_create_model(db, brand_obj.id, data["model"])
                city_obj = get_or_create_city(db, data["city"], region="Новосибирская область")
                source_obj = get_or_create_source(db, "drom")
                engine_type_obj = get_or_create_engine_type(db, data["engine_type"])
                engine_volume_obj = get_or_create_engine_volume(db, data["engine_volume"])
                transmission_obj = get_or_create_transmission(db, data["transmission"])
                drive_obj = get_or_create_drive(db, data["drive"])

                car_entry = Car(
                    url=data["url"],
                    model_id=model_obj.id,
                    city_id=city_obj.id,
                    source_id=source_obj.id,
                    engine_type_id=engine_type_obj.id if engine_type_obj else None,
                    engine_volume_id=engine_volume_obj.id if engine_volume_obj else None,
                    transmission_id=transmission_obj.id if transmission_obj else None,
                    drive_id=drive_obj.id if drive_obj else None,
                    year=data["year"],
                    price=data["price"],
                    mileage=data["mileage"],
                    description=data["description"]
                )
                db.add(car_entry)
                db.flush()

                # Сохраняем галерею gen1200 фото
                photos = data["images"]
                for p_idx, p_url in enumerate(photos):
                    db.add(CarPhoto(
                        car_id=car_entry.id,
                        photo_url=p_url,
                        is_main=(p_idx == 0)
                    ))

                db.commit()
                saved_count += 1
                price_fmt = f"{data['price']:,}".replace(',', ' ')
                print(f"  ✓ [{brand_name}] {saved_count}/{len(links)}: {brand_name} {data['model']}, {data['year']} г. ({price_fmt} ₽, {len(photos)} фото)")

            except Exception as e:
                db.rollback()
                print(f"  [Ошибка сохранения {url}]: {e}")
            finally:
                await page.close()

    # Запускаем сбор с семафором на 3 параллельных вкладки
    tasks = [fetch_and_save(url, i) for i, url in enumerate(links, 1)]
    await asyncio.gather(*tasks)

    print(f"=== Марка [{brand_name}] успешно собрана: сохранено {saved_count} авто ===")


async def run_full_scraper():
    print("=" * 70)
    print(" АВТОРАДАР: МАССОВЫЙ ПАРСИНГ АВТОРЫНКА DROM.RU")
    print(" Марки: Lada, Toyota, Kia, Hyundai, Nissan")
    print(" Критерии: не старше 10 лет (>= 2014 г.), по 45 объявлений на марку")
    print(" Всего к сбору: 225 автомобилей с полными фотогалереями (gen1200)")
    print("=" * 70)

    db = SessionLocal()

    # Очищаем базу для полного свежего набора данных
    print("\nПодготовка базы данных PostgreSQL в Docker...")
    db.query(CarPhoto).delete()
    db.query(Car).delete()
    db.commit()
    print("Таблицы объявлений очищены. Запуск Playwright...")

    sem = asyncio.Semaphore(3)  # 3 одновременных запроса для скорости и защиты от блокировок

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(
            user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
            viewport={'width': 1920, 'height': 1080}
        )

        for brand_cfg in BRAND_CONFIG:
            await process_brand(context, brand_cfg, sem, db)
            await asyncio.sleep(1.0)

        await browser.close()

    total_cars = db.query(Car).count()
    total_photos = db.query(CarPhoto).count()
    db.close()

    print("\n" + "=" * 70)
    print(f" ГОТОВО! Сбор завершён успешно!")
    print(f" Сохранено автомобилей в БД: {total_cars}")
    print(f" Сохранено оригинальных фото (gen1200): {total_photos}")
    print("=" * 70)


if __name__ == "__main__":
    asyncio.run(run_full_scraper())
