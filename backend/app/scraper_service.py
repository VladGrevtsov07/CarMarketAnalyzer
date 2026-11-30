import asyncio
import re
from datetime import datetime
from typing import List, Optional
from bs4 import BeautifulSoup
from curl_cffi.requests import AsyncSession

from .database import SessionLocal
from .models import (
    Brand, CarModel, City, Car, CarPhoto,
    Source, EngineType, EngineVolume, Transmission, Drive
)

# Глобальное состояние фонового парсера для админки
scraper_state = {
    "is_running": False,
    "current_brand": "",
    "progress": "Не запущен",
    "target_count": 0,
    "saved_total": 0,
    "logs": [
        {"time": datetime.now().strftime("%H:%M:%S"), "message": "Модуль сбора данных готов к работе"}
    ],
    "should_stop": False
}


def add_log(message: str):
    timestamp = datetime.now().strftime("%H:%M:%S")
    scraper_state["logs"].insert(0, {"time": timestamp, "message": message})
    if len(scraper_state["logs"]) > 100:
        scraper_state["logs"].pop()
    print(f"[{timestamp}] [Scraper] {message}")


# --- 3НФ Хелперы для привязки сущностей ---

def get_or_create_source(db, name: str = "drom") -> Source:
    name_clean = name.strip().lower()
    src = db.query(Source).filter(Source.name == name_clean).first()
    if not src:
        src = Source(name=name_clean)
        db.add(src)
        db.flush()
    return src


def get_or_create_engine_type(db, name: Optional[str]) -> Optional[EngineType]:
    if not name:
        return None
    name_clean = name.strip().lower()
    et = db.query(EngineType).filter(EngineType.name == name_clean).first()
    if not et:
        et = EngineType(name=name_clean)
        db.add(et)
        db.flush()
    return et


def get_or_create_engine_volume(db, volume: Optional[float]) -> Optional[EngineVolume]:
    if not volume:
        return None
    vol_round = round(float(volume), 1)
    ev = db.query(EngineVolume).filter(EngineVolume.volume == vol_round).first()
    if not ev:
        ev = EngineVolume(volume=vol_round)
        db.add(ev)
        db.flush()
    return ev


def get_or_create_transmission(db, name: Optional[str]) -> Optional[Transmission]:
    if not name:
        return None
    name_clean = name.strip().lower()
    tr = db.query(Transmission).filter(Transmission.name == name_clean).first()
    if not tr:
        tr = Transmission(name=name_clean)
        db.add(tr)
        db.flush()
    return tr


def get_or_create_drive(db, name: Optional[str]) -> Optional[Drive]:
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
    name_clean = name.strip()
    city = db.query(City).filter(City.name.ilike(name_clean)).first()
    if not city:
        city = City(name=name_clean, region=region)
        db.add(city)
        db.flush()
    return city


# --- Сбор детальной информации одного авто ---

async def parse_drom_car(session: AsyncSession, url: str, brand_name: str, min_year: int = 2014):
    try:
        resp = await session.get(url, timeout=15)
        if resp.status_code != 200:
            return None

        html = resp.text
        soup = BeautifulSoup(html, "html.parser")

        title_elem = soup.find("h1")
        title = title_elem.text.strip() if title_elem else f"{brand_name} Авто"
        year_match = re.search(r'\b(20\d\d|19\d\d)\b', title)
        year = int(year_match.group(1)) if year_match else 2018

        if year < min_year:
            return None

        url_parts = url.split('/')
        model_slug = url_parts[5] if len(url_parts) > 5 else "model"
        model_name = None
        for a in soup.find_all("a", href=re.compile(rf'/{url_parts[4]}/{model_slug}/')):
            t = a.text.strip()
            if t and t.lower() != brand_name.lower():
                model_name = t
                break

        if not model_name:
            model_name = model_slug.replace('_', ' ').title()

        city_name = "Новосибирск"
        for div in soup.find_all(["div", "span", "p"]):
            t = div.text.strip()
            if t.startswith("Город:"):
                city_name = t.replace("Город:", "").strip().title()
                break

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
            pr_match = re.search(r'(\d[\d\s]{3,})\s*₽', html)
            if pr_match:
                raw_pr = re.sub(r'\D', '', pr_match.group(1))
                if raw_pr:
                    price = int(raw_pr)

        specs = {}
        for tr in soup.find_all("tr"):
            cols = tr.find_all(["td", "th"])
            if len(cols) == 2:
                k = cols[0].text.strip().lower()
                v = cols[1].text.strip()
                if k and v:
                    specs[k] = v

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
            try:
                engine_vol = float(vol_match.group(1).replace(',', '.'))
            except ValueError:
                pass

        trans_str = specs.get("коробка передач", "").lower()
        transmission = "автомат"
        if "механика" in trans_str:
            transmission = "механика"
        elif "вариатор" in trans_str:
            transmission = "вариатор"
        elif "робот" in trans_str:
            transmission = "робот"

        drive_str = specs.get("привод", "").lower()
        drive = "передний"
        if "полный" in drive_str or "4wd" in drive_str or "awd" in drive_str:
            drive = "полный"
        elif "задний" in drive_str:
            drive = "задний"

        mileage_str = specs.get("пробег", "") or specs.get("пробег, км", "")
        mileage = 0
        if "новый" in mileage_str.lower():
            mileage = 0
        elif mileage_str:
            raw_m = re.sub(r'\D', '', mileage_str)
            if raw_m:
                mileage = int(raw_m)

        power_hp = None
        power_str = specs.get("мощность", "")
        if power_str:
            pw_match = re.search(r'(\d+)\s*л\.с\.', power_str)
            if pw_match:
                power_hp = int(pw_match.group(1))

        color = specs.get("цвет", None)
        body_type = specs.get("кузов", None)

        description = "Описание от продавца отсутствует."
        desc_elem = soup.find("span", attrs={"data-ftid": "bull_description"}) or soup.find("div", attrs={"data-ftid": "bull_description"})
        if desc_elem:
            description = desc_elem.text.strip()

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
            "power_hp": power_hp,
            "color": color,
            "body_type": body_type,
            "engine_volume": engine_vol,
            "engine_type": engine_type,
            "transmission": transmission,
            "drive": drive,
            "description": description,
            "images": images,
            "url": url
        }
    except Exception as e:
        return None


# --- Основной цикл выполнения задачи парсинга ---

BRAND_SLUGS = {
    "lada": "lada",
    "ваз": "lada",
    "toyota": "toyota",
    "kia": "kia",
    "hyundai": "hyundai",
    "nissan": "nissan",
    "honda": "honda",
    "bmw": "bmw",
    "mercedes-benz": "mercedes-benz",
    "volkswagen": "volkswagen",
    "mazda": "mazda",
    "ford": "ford",
    "renault": "renault",
    "skoda": "skoda",
    "audi": "audi",
    "chevrolet": "chevrolet",
    "mitsubishi": "mitsubishi",
    "lexus": "lexus",
    "subaru": "subaru",
    "geely": "geely",
    "haval": "haval",
    "chery": "chery"
}

REGION_SLUGS = {
    "новосибирская область": "novosibirsk",
    "новосибирск": "novosibirsk",
    "москва": "moscow",
    "санкт-петербург": "spb",
    "красноярский край": "krasnoyarsk",
    "все регионы": ""
}


async def run_admin_scraper(
    brands: List[str],
    region_name: str = "Новосибирская область",
    target_count: int = 15,
    min_year: int = 2014,
    model_filter: Optional[str] = None
):
    scraper_state["is_running"] = True
    scraper_state["should_stop"] = False
    scraper_state["target_count"] = target_count * len(brands)
    scraper_state["saved_total"] = 0

    region_key = region_name.strip().lower()
    region_slug = REGION_SLUGS.get(region_key, "novosibirsk")
    if region_key == "все регионы" or region_key == "all":
        region_slug = ""

    add_log(f"Запуск сбора данных: {len(brands)} марок ({', '.join(brands)}), регион: {region_name}, лимит: {target_count} авто на марку")

    db = SessionLocal()
    try:
        source_obj = get_or_create_source(db, "drom")
        db.commit()

        async with AsyncSession(impersonate="chrome120") as session:
            for b_idx, brand_input in enumerate(brands, 1):
                if scraper_state["should_stop"]:
                    add_log("Сбор данных был остановлен администратором.")
                    break

                brand_clean = brand_input.strip()
                brand_slug = BRAND_SLUGS.get(brand_clean.lower(), brand_clean.lower().replace(" ", "-"))
                scraper_state["current_brand"] = brand_clean
                scraper_state["progress"] = f"Сбор марки {brand_clean} ({b_idx}/{len(brands)})"
                add_log(f"--- Начало обработки марки [{brand_clean}] (цель: {target_count} авто) ---")

                # Формируем URL каталога
                if region_slug:
                    catalog_base = f"https://auto.drom.ru/{region_slug}/{brand_slug}/?minyear={min_year}"
                else:
                    catalog_base = f"https://auto.drom.ru/{brand_slug}/?minyear={min_year}"

                if model_filter and model_filter.strip():
                    m_slug = model_filter.strip().lower().replace(" ", "_")
                    if region_slug:
                        catalog_base = f"https://auto.drom.ru/{region_slug}/{brand_slug}/{m_slug}/?minyear={min_year}"
                    else:
                        catalog_base = f"https://auto.drom.ru/{brand_slug}/{m_slug}/?minyear={min_year}"

                # 1. Сбор ссылок со страниц каталога
                links = []
                page_num = 1
                while len(links) < target_count and page_num <= 4:
                    if scraper_state["should_stop"]:
                        break

                    page_url = f"{catalog_base}&page={page_num}" if page_num > 1 else catalog_base
                    try:
                        resp = await session.get(page_url, timeout=15)
                        if resp.status_code != 200:
                            add_log(f"Страница каталога {page_num} вернула код {resp.status_code}")
                            break

                        soup = BeautifulSoup(resp.text, "html.parser")
                        added_on_page = 0
                        for a in soup.find_all("a", attrs={"data-ftid": "bull_title"}):
                            href = a.get("href")
                            if href and href not in links and href.endswith(".html"):
                                links.append(href)
                                added_on_page += 1
                                if len(links) >= target_count:
                                    break

                        if added_on_page == 0:
                            # Пробуем по общей маске ссылок
                            for a in soup.find_all("a", href=re.compile(rf'/{brand_slug}/.+/\d+\.html')):
                                href = a.get("href")
                                if href and href not in links:
                                    links.append(href)
                                    added_on_page += 1
                                    if len(links) >= target_count:
                                        break

                        add_log(f"[{brand_clean}] Стр. {page_num}: найдено +{added_on_page} ссылок (всего: {len(links)})")
                        if added_on_page == 0:
                            break
                        page_num += 1
                        await asyncio.sleep(0.5)
                    except Exception as e:
                        add_log(f"Ошибка получения каталога {page_url}: {e}")
                        break

                if not links:
                    add_log(f"Не найдено ссылок для {brand_clean}")
                    continue

                # 2. Детальный парсинг и сохранение карточек
                brand_obj = get_or_create_brand(db, brand_clean)
                db.commit()

                brand_saved = 0
                for l_idx, link in enumerate(links, 1):
                    if scraper_state["should_stop"]:
                        break

                    # Проверка на существование в БД
                    existing_car = db.query(Car).filter(Car.url == link).first()
                    if existing_car:
                        add_log(f"  Пропуск [{brand_clean}] #{existing_car.id} — уже есть в БД")
                        continue

                    try:
                        car_data = await parse_drom_car(session, link, brand_clean, min_year=min_year)
                        if not car_data or not car_data["price"]:
                            continue

                        model_obj = get_or_create_model(db, brand_obj.id, car_data["model"])
                        city_obj = get_or_create_city(db, car_data["city"], region=region_name)
                        engine_type_obj = get_or_create_engine_type(db, car_data["engine_type"])
                        engine_volume_obj = get_or_create_engine_volume(db, car_data["engine_volume"])
                        transmission_obj = get_or_create_transmission(db, car_data["transmission"])
                        drive_obj = get_or_create_drive(db, car_data["drive"])

                        new_car = Car(
                            url=car_data["url"],
                            model_id=model_obj.id,
                            city_id=city_obj.id,
                            source_id=source_obj.id,
                            engine_type_id=engine_type_obj.id if engine_type_obj else None,
                            engine_volume_id=engine_volume_obj.id if engine_volume_obj else None,
                            transmission_id=transmission_obj.id if transmission_obj else None,
                            drive_id=drive_obj.id if drive_obj else None,
                            year=car_data["year"],
                            price=car_data["price"],
                            mileage=car_data["mileage"],
                            description=car_data["description"]
                        )
                        db.add(new_car)
                        db.flush()

                        photos = car_data.get("images", [])
                        for p_idx, p_url in enumerate(photos):
                            db.add(CarPhoto(
                                car_id=new_car.id,
                                photo_url=p_url,
                                is_main=(p_idx == 0)
                            ))

                        db.commit()
                        brand_saved += 1
                        scraper_state["saved_total"] += 1
                        price_fmt = f"{car_data['price']:,}".replace(',', ' ')
                        add_log(f"  ✓ Добавлено ({scraper_state['saved_total']}): {brand_clean} {car_data['model']} {car_data['year']} г. ({price_fmt} ₽, {len(photos)} фото)")

                    except Exception as err:
                        db.rollback()
                        add_log(f"  Ошибка сохранения {link}: {err}")

                    await asyncio.sleep(0.4)

                add_log(f"Итог по марке [{brand_clean}]: сохранено {brand_saved} новых автомобилей")
                await asyncio.sleep(1.0)

        total_in_db = db.query(Car).count()
        add_log(f"=== Сбор данных завершён! Сохранено новых: {scraper_state['saved_total']}. Всего в базе: {total_in_db} авто ===")
        scraper_state["progress"] = "Завершено успешно"
    except Exception as e:
        add_log(f"Критическая ошибка процесса сбора: {e}")
        scraper_state["progress"] = "Завершено с ошибкой"
    finally:
        scraper_state["is_running"] = False
        db.close()


def stop_admin_scraper():
    if scraper_state["is_running"]:
        scraper_state["should_stop"] = True
        add_log("Сигнал на остановку скрапера отправлен...")
        return True
    return False
