import asyncio
import re
from datetime import datetime
from typing import List, Optional
from bs4 import BeautifulSoup
from curl_cffi.requests import AsyncSession

from .database import SessionLocal
from .models import (
    Brand, CarModel, Generation, City, Car, CarPhoto,
    Source, EngineType, EngineVolume, Transmission, Drive,
    Color, SteeringWheel
)

# Глобальное состояние фонового парсера для админки
scraper_state = {
    "is_running": False,
    "mode": "idle",  # 'scrape' | 'update' | 'idle'
    "current_brand": "",
    "progress": "Не запущен",
    "target_count": 0,
    "saved_total": 0,
    "updated_total": 0,
    "sold_total": 0,
    "deleted_total": 0,
    "logs": [
        {"time": datetime.now().strftime("%H:%M:%S"), "message": "Модуль сбора данных готов к работе"}
    ],
    "should_stop": False
}


def add_log(message: str):
    timestamp = datetime.now().strftime("%H:%M:%S")
    scraper_state["logs"].insert(0, {"time": timestamp, "message": message})
    if len(scraper_state["logs"]) > 150:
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


def get_or_create_color(db, name: Optional[str]) -> Optional[Color]:
    if not name:
        return None
    name_clean = name.strip().lower()
    if not name_clean:
        return None
    col = db.query(Color).filter(Color.name == name_clean).first()
    if not col:
        col = Color(name=name_clean)
        db.add(col)
        db.flush()
    return col


def get_or_create_steering_wheel(db, name: Optional[str]) -> Optional[SteeringWheel]:
    if not name:
        return None
    name_clean = name.strip().lower()
    if "лев" in name_clean:
        name_clean = "левый"
    elif "прав" in name_clean:
        name_clean = "правый"
    else:
        return None
    sw = db.query(SteeringWheel).filter(SteeringWheel.name == name_clean).first()
    if not sw:
        sw = SteeringWheel(name=name_clean)
        db.add(sw)
        db.flush()
    return sw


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


ROMAN_TO_INT = {
    "XII": 12, "XI": 11, "X": 10, "IX": 9, "VIII": 8,
    "VII": 7, "VI": 6, "V": 5, "IV": 4, "III": 3, "II": 2, "I": 1
}


def normalize_generation(name: Optional[str]) -> Optional[str]:
    """Приводит названия поколений с Auto.ru (римские) и Drom.ru к единому формату 'N поколение[, рестайлинг]'."""
    if not name:
        return None
    s = name.strip()
    if not s:
        return None

    # Если строка начинается с римской цифры (например, 'IV', 'III Рестайлинг', 'II (Z51) Рестайлинг 2')
    m = re.match(r'^(XII|XI|IX|VIII|VII|VI|IV|III|II|X|V|I)(?:\s+|$)(.*)$', s)
    if m:
        roman, rest = m.group(1), m.group(2).strip()
        num = ROMAN_TO_INT[roman]
        # Убираем пометки в скобках типа (Global market), (Z51), (2020)
        rest_clean = re.sub(r'\([^)]*\)', '', rest).strip()
        rest_clean = re.sub(r'\b(?:China Market|Global market)\b', '', rest_clean, flags=re.IGNORECASE).strip()

        # Проверяем рестайлинг
        rest_m = re.search(r'рестайлинг(?:\s*(\d+))?', rest_clean, flags=re.IGNORECASE)
        if rest_m:
            r_num = rest_m.group(1)
            if r_num and int(r_num) > 1:
                return f"{num} поколение, {r_num} рестайлинг"
            return f"{num} поколение, рестайлинг"
        return f"{num} поколение"

    # Если уже в формате Дрома ('3 поколение, рестайлинг' или '4 поколение')
    s = re.sub(r'\s+', ' ', s).strip()
    return s


def get_or_create_generation(db, model_id: int, name: Optional[str]) -> Optional[Generation]:
    name_clean = normalize_generation(name)
    if not name_clean:
        return None
    gen = db.query(Generation).filter(
        Generation.model_id == model_id,
        Generation.name.ilike(name_clean)
    ).first()
    if not gen:
        gen = Generation(model_id=model_id, name=name_clean)
        db.add(gen)
        db.flush()
    return gen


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
        if resp.status_code == 404:
            return {"_status": 404}
        if resp.status_code != 200:
            return None

        html = resp.text
        soup = BeautifulSoup(html, "html.parser")

        # Проверка, снято ли / продано ли авто
        page_text_lower = soup.get_text(" ", strip=True).lower()
        is_sold = False
        if (
            "автомобиль продан" in page_text_lower
            or "этот автомобиль уже продан" in page_text_lower
            or "уже продан" in page_text_lower
            or "объявление снято с публикации" in page_text_lower
            or "снят с продажи" in page_text_lower
            or soup.select_one('[class*="CardSold"]') is not None
        ):
            is_sold = True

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

        DROM_CITY_SLUGS = {
            "moscow": "Москва",
            "spb": "Санкт-Петербург",
            "novosibirsk": "Новосибирск",
            "krasnodar": "Краснодар",
            "ekaterinburg": "Екатеринбург",
            "vladivostok": "Владивосток",
            "khabarovsk": "Хабаровск",
            "irkutsk": "Иркутск",
            "krasnoyarsk": "Красноярск",
            "omsk": "Омск",
            "tomsk": "Томск",
            "barnaul": "Барнаул",
            "kemerovo": "Кемерово",
            "tyumen": "Тюмень",
            "kazan": "Казань",
            "samara": "Самара",
            "ufa": "Уфа",
            "chelyabinsk": "Челябинск",
            "perm": "Пермь",
            "rostov-na-donu": "Ростов-на-Дону",
            "voronezh": "Воронеж",
            "volgograd": "Волгоград",
            "nizhny-novgorod": "Нижний Новгород",
            "sochi": "Сочи",
            "kaliningrad": "Калининград",
            "novokuznetsk": "Новокузнецк",
            "chita": "Чита",
            "yakutsk": "Якутск",
            "surgut": "Сургут",
            "blagoveshchensk": "Благовещенск",
            "ulan-ude": "Улан-Удэ",
            "yuzhno-sakhalinsk": "Южно-Сахалинск",
            "petropavlovsk-kamchatskiy": "Петропавловск-Камчатский"
        }

        city_name = None
        for div in soup.find_all(["div", "span", "p"]):
            t = div.text.strip()
            if t.startswith("Город:"):
                city_name = t.replace("Город:", "").strip().title()
                break

        if not city_name:
            # Берём из слага в URL (например auto.drom.ru/moscow/...)
            city_slug = url_parts[3].lower() if len(url_parts) > 3 else ""
            if city_slug in DROM_CITY_SLUGS:
                city_name = DROM_CITY_SLUGS[city_slug]

        if not city_name:
            # Берём из хлебных крошек: "Продажа авто в Москве"
            for a in soup.find_all("a", attrs={"data-ftid": "header_breadcrumb_link"}):
                txt = a.get_text(" ", strip=True)
                m_city = re.search(r'Продажа авто в\s+(.+)', txt, re.IGNORECASE)
                if m_city:
                    raw_c = m_city.group(1).strip()
                    if raw_c.lower() == "москве":
                        city_name = "Москва"
                    elif raw_c.lower().endswith("е") and len(raw_c) > 3:
                        city_name = raw_c[:-1]
                    else:
                        city_name = raw_c
                    break

        if not city_name:
            city_name = "Новосибирск"

        # Цена
        price = 0
        price_elem = soup.find(attrs={"data-ftid": "bulletin-price"})
        if price_elem:
            raw_pr = re.sub(r'\D', '', price_elem.text)
            if raw_pr:
                price = int(raw_pr)

        if not price:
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

        # Таблица характеристик
        specs = {}
        for tr in soup.find_all("tr"):
            cols = tr.find_all(["td", "th"])
            if len(cols) == 2:
                k = cols[0].text.strip().lower()
                v = cols[1].text.strip()
                if k and v:
                    specs[k] = v

        # Двигатель и объём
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
        if "новый" in mileage_str.lower() or "без пробега" in mileage_str.lower():
            mileage = 0
        elif mileage_str:
            raw_m = re.sub(r'\D', '', mileage_str)
            if raw_m:
                mileage = int(raw_m)

        # Мощность (л.с.)
        power_hp = None
        power_str = specs.get("мощность", "")
        if power_str:
            pw_match = re.search(r'(\d+)\s*л\.с\.', power_str)
            if pw_match:
                power_hp = int(pw_match.group(1))

        # Цвет, Владельцы, Руль, Поколение, Комплектация
        color = specs.get("цвет", None)
        steering_wheel = specs.get("руль", None)
        generation = specs.get("поколение", None)
        trim = specs.get("комплектация", None)

        owners_count = None
        owners_str = specs.get("владельцы", "")
        if owners_str:
            ow_match = re.search(r'(\d+)', owners_str)
            if ow_match:
                owners_count = int(ow_match.group(1))

        # Описание продавца (актуальный data-ftid="bulletin-description")
        description = "Описание от продавца отсутствует."
        desc_elem = (
            soup.find(attrs={"data-ftid": "bulletin-description"})
            or soup.find(attrs={"data-ftid": "bull_description"})
        )
        if desc_elem:
            desc_text = desc_elem.get_text("\n", strip=True)
            desc_text = re.sub(r'^Дополнительно\s*:?\s*', '', desc_text, flags=re.IGNORECASE).strip()
            if desc_text:
                description = desc_text

        raw_photos = re.findall(r'https?://[^\s"\']+/gen1200\.[a-z]+', html)
        images = list(dict.fromkeys(raw_photos))

        return {
            "_status": 200,
            "is_sold": is_sold,
            "title": title,
            "brand": brand_name,
            "model": model_name,
            "generation": generation,
            "city": city_name,
            "year": year,
            "price": price,
            "mileage": mileage,
            "power_hp": power_hp,
            "color": color,
            "steering_wheel": steering_wheel,
            "owners_count": owners_count,
            "trim": trim,
            "engine_volume": engine_vol,
            "engine_type": engine_type,
            "transmission": transmission,
            "drive": drive,
            "description": description,
            "images": images,
            "url": url
        }
    except Exception:
        return None


# --- Сбор детальной информации одного авто (Auto.ru) ---

async def parse_autoru_car(session: AsyncSession, url: str, brand_name: str, min_year: int = 2014):
    try:
        resp = await session.get(url, timeout=15)
        if resp.status_code == 404:
            return {"_status": 404}
        if resp.status_code != 200:
            return None

        html = resp.text
        soup = BeautifulSoup(html, "html.parser")

        page_text_lower = soup.get_text(" ", strip=True).lower()
        is_sold = False
        if (
            "автомобиль продан" in page_text_lower
            or "этот автомобиль уже продан" in page_text_lower
            or "уже продан" in page_text_lower
            or "объявление снято с публикации" in page_text_lower
            or "снят с продажи" in page_text_lower
            or soup.select_one('[class*="CardSold"]') is not None
        ):
            is_sold = True

        title_elem = soup.find("h1")
        title = title_elem.text.strip() if title_elem else f"{brand_name} Авто"

        # Характеристики из строк карточки Auto.ru
        specs = {}
        for row in soup.select('[class*="CardInfoSummarySimpleRow-"], [class*="CardInfoSummaryComplexRow-"]'):
            parts = [p.strip() for p in row.get_text("|", strip=True).split("|") if p.strip()]
            if len(parts) >= 2:
                k = parts[0].lower()
                v = " ".join(parts[1:])
                specs[k] = v

        # Год выпуска
        year = 2018
        if specs.get("год выпуска"):
            ym = re.search(r'\b(20\d\d|19\d\d)\b', specs["год выпуска"])
            if ym:
                year = int(ym.group(1))
        else:
            ym = re.search(r'\b(20\d\d|19\d\d)\b', title)
            if ym:
                year = int(ym.group(1))

        if year < min_year:
            return None

        # Хлебные крошки: [Продажа авто, С пробегом/Новые, Марка, Модель, Поколение, Кузов, Модификация]
        breadcrumbs = [a.get_text(strip=True) for a in soup.select('[class*="CardBreadcrumbs"] a')]
        url_parts = url.rstrip('/').split('/')
        model_name = breadcrumbs[3] if len(breadcrumbs) > 3 else (url_parts[6].replace('_', ' ').title() if len(url_parts) > 6 else "Model")
        generation = breadcrumbs[4] if len(breadcrumbs) > 4 else None
        trim = breadcrumbs[6] if len(breadcrumbs) > 6 else specs.get("комплектация")

        # Город (берём именно MetroListPlace__regionName, чтобы не брать станцию метро!)
        city_name = "Новосибирск"
        region_el = soup.select_one('[class*="MetroListPlace__regionName"]')
        if region_el:
            city_txt = region_el.get_text(" ", strip=True)
            if city_txt:
                city_name = city_txt.split(",")[0].strip().title()
        else:
            city_el = soup.select_one('[class*="MetroListPlace"]')
            if city_el:
                for m_el in city_el.select('[class*="MetroListPlace__metro"], [class*="MetroList"]'):
                    m_el.decompose()
                city_txt = city_el.get_text(" ", strip=True).lstrip(", ")
                if city_txt:
                    city_name = city_txt.split(",")[0].strip().title()

        # Цена
        price = 0
        price_tag = soup.select_one('[class*="OfferPriceCaption__price"]')
        if price_tag:
            raw_pr = re.sub(r'\D', '', price_tag.get_text(strip=True))
            if raw_pr and int(raw_pr) >= 30000:
                price = int(raw_pr)
        if not price:
            pr_match = re.search(r'за\s+([\d\s\xa0]+)\s+руб', html)
            if pr_match:
                raw_pr = re.sub(r'\D', '', pr_match.group(1))
                if raw_pr and int(raw_pr) >= 30000:
                    price = int(raw_pr)

        # Двигатель, объём, мощность
        engine_str = specs.get("двигатель", "").lower()
        engine_type = "бензин"
        if "дизель" in engine_str:
            engine_type = "дизель"
        elif "гибрид" in engine_str:
            engine_type = "гибрид"
        elif "электро" in engine_str:
            engine_type = "электро"

        engine_vol = None
        vol_match = re.search(r'(\d[\.,]\d)\s?л', engine_str)
        if vol_match:
            try:
                engine_vol = float(vol_match.group(1).replace(',', '.'))
            except ValueError:
                pass

        power_hp = None
        pw_match = re.search(r'(\d+)\s*л\.с\.', engine_str)
        if pw_match:
            power_hp = int(pw_match.group(1))

        # КПП
        trans_str = specs.get("коробка", "").lower()
        transmission = "автомат"
        if "механ" in trans_str:
            transmission = "механика"
        elif "вариат" in trans_str:
            transmission = "вариатор"
        elif "робот" in trans_str:
            transmission = "робот"

        # Привод
        drive_str = specs.get("привод", "").lower()
        drive = "передний"
        if "полн" in drive_str or "4wd" in drive_str or "awd" in drive_str:
            drive = "полный"
        elif "задн" in drive_str:
            drive = "задний"

        # Пробег
        mileage = 0
        mileage_str = specs.get("пробег", "")
        if "новый" in mileage_str.lower():
            mileage = 0
        elif mileage_str:
            raw_m = re.sub(r'\D', '', mileage_str)
            if raw_m:
                mileage = int(raw_m)

        # Цвет, руль, владельцы
        color = specs.get("цвет")
        if color:
            color = color.strip().lower().replace("ё", "е")

        steering_wheel = specs.get("руль")

        owners_count = None
        owners_str = specs.get("владельцы", "")
        if owners_str:
            ow_m = re.search(r'(\d+)', owners_str)
            if ow_m:
                owners_count = int(ow_m.group(1))

        # Описание продавца
        description = "Описание от продавца отсутствует."
        desc_elem = soup.find(class_=re.compile(r'CardDescription'))
        if desc_elem:
            desc_text = desc_elem.get_text("\n", strip=True)
            desc_text = re.sub(r'^Комментарий продавца\s*', '', desc_text, flags=re.IGNORECASE).strip()
            if desc_text:
                description = desc_text

        # Фотографии 1200x900n (оригинальные пропорции без кропа!)
        images = []
        for img in soup.find_all("img"):
            src = img.get("src") or img.get("data-src") or ""
            if "get-autoru-vos/" in src and not src.endswith("/small"):
                if src.startswith("//"):
                    src = "https:" + src
                hi_res = re.sub(r'/(?:1200x900|832x624n?|584x438n?|456x342n?|320x240n?|small)$', '/1200x900n', src)
                if hi_res not in images:
                    images.append(hi_res)

        if not images:
            og_img = soup.find("meta", property="og:image")
            if og_img and og_img.get("content"):
                images.append(re.sub(r'/1200x900$', '/1200x900n', og_img["content"]))

        return {
            "_status": 200,
            "is_sold": is_sold,
            "title": title,
            "brand": brand_name,
            "model": model_name,
            "generation": generation,
            "city": city_name,
            "year": year,
            "price": price,
            "mileage": mileage,
            "power_hp": power_hp,
            "color": color,
            "steering_wheel": steering_wheel,
            "owners_count": owners_count,
            "trim": trim,
            "engine_volume": engine_vol,
            "engine_type": engine_type,
            "transmission": transmission,
            "drive": drive,
            "description": description,
            "images": images,
            "url": url
        }
    except Exception:
        return None


# --- Конфигурация слагов ---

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

AUTORU_BRAND_SLUGS = {
    "lada": "vaz",
    "ваз": "vaz",
    "mercedes-benz": "mercedes",
}

AUTORU_REGION_SLUGS = {
    "новосибирская область": "novosibirsk",
    "новосибирск": "novosibirsk",
    "москва": "moskva",
    "санкт-петербург": "sankt-peterburg",
    "красноярский край": "krasnoyarsk",
    "все регионы": ""
}


# --- Режим 1: Сбор НОВЫХ объявлений (дубликаты скипаются и не учитываются в лимите) ---

async def run_admin_scraper(
    brands: List[str],
    region_name: str = "Новосибирская область",
    target_count: int = 15,
    min_year: int = 2014,
    model_filter: Optional[str] = None,
    source: str = "drom"
):
    scraper_state["is_running"] = True
    scraper_state["mode"] = "scrape"
    scraper_state["should_stop"] = False
    scraper_state["target_count"] = target_count * len(brands)
    scraper_state["saved_total"] = 0
    scraper_state["updated_total"] = 0
    scraper_state["sold_total"] = 0
    scraper_state["deleted_total"] = 0

    source_clean = source.strip().lower()
    if source_clean not in ("drom", "autoru"):
        source_clean = "drom"

    region_key = region_name.strip().lower()
    if source_clean == "autoru":
        region_slug = AUTORU_REGION_SLUGS.get(region_key, "novosibirsk")
    else:
        region_slug = REGION_SLUGS.get(region_key, "novosibirsk")
    if region_key == "все регионы" or region_key == "all":
        region_slug = ""

    add_log(f"Запуск сбора НОВЫХ объявлений [{source_clean.upper()}]: {len(brands)} марок ({', '.join(brands)}), регион: {region_name}, цель: {target_count} новых авто на марку")

    db = SessionLocal()
    try:
        source_obj = get_or_create_source(db, source_clean)
        db.commit()

        # Кешируем существующие URL в БД, чтобы не считать дубликаты в лимит
        existing_urls = set(row[0] for row in db.query(Car.url).all())

        async with AsyncSession(impersonate="chrome120") as session:
            for b_idx, brand_input in enumerate(brands, 1):
                if scraper_state["should_stop"]:
                    add_log("Сбор данных остановлен администратором.")
                    break

                brand_clean = brand_input.strip()
                if source_clean == "autoru":
                    brand_slug = AUTORU_BRAND_SLUGS.get(brand_clean.lower(), BRAND_SLUGS.get(brand_clean.lower(), brand_clean.lower().replace(" ", "_")))
                else:
                    brand_slug = BRAND_SLUGS.get(brand_clean.lower(), brand_clean.lower().replace(" ", "-"))

                scraper_state["current_brand"] = f"{brand_clean} ({source_clean})"
                scraper_state["progress"] = f"[{source_clean.upper()}] {brand_clean} ({b_idx}/{len(brands)})"
                add_log(f"--- Старт марки [{brand_clean}] на {source_clean.upper()} (нужно {target_count} новых авто) ---")

                brand_obj = get_or_create_brand(db, brand_clean)
                db.commit()

                brand_saved = 0
                page_num = 1
                max_pages = 25

                while brand_saved < target_count and page_num <= max_pages:
                    if scraper_state["should_stop"]:
                        break

                    if source_clean == "autoru":
                        m_part = f"/{model_filter.strip().lower().replace(' ', '_')}" if (model_filter and model_filter.strip()) else ""
                        if region_slug:
                            base_path = f"https://auto.ru/{region_slug}/cars/{brand_slug}{m_part}/all/"
                        else:
                            base_path = f"https://auto.ru/cars/{brand_slug}{m_part}/all/"
                        page_url = f"{base_path}?year_from={min_year}&page={page_num}"
                    else:
                        # Формируем URL страницы каталога Дрома
                        if model_filter and model_filter.strip():
                            m_slug = model_filter.strip().lower().replace(" ", "_")
                            base_path = f"https://auto.drom.ru/{region_slug}/{brand_slug}/{m_slug}" if region_slug else f"https://auto.drom.ru/{brand_slug}/{m_slug}"
                        else:
                            base_path = f"https://auto.drom.ru/{region_slug}/{brand_slug}" if region_slug else f"https://auto.drom.ru/{brand_slug}"
                        page_url = f"{base_path}/page{page_num}/?minyear={min_year}" if page_num > 1 else f"{base_path}/?minyear={min_year}"

                    try:
                        resp = await session.get(page_url, timeout=15)
                        if resp.status_code != 200:
                            add_log(f"[{brand_clean}] Стр. {page_num} вернула статус {resp.status_code}")
                            break

                        page_links = []
                        if source_clean == "autoru":
                            found = re.findall(r'https://auto\.ru/cars/(?:used|new)/sale/[^"\'\s<>]+', resp.text)
                            for href in found:
                                if href not in page_links:
                                    page_links.append(href)
                        else:
                            soup = BeautifulSoup(resp.text, "html.parser")
                            for a in soup.find_all("a", attrs={"data-ftid": "bull_title"}):
                                href = a.get("href")
                                if href and href.endswith(".html") and href not in page_links:
                                    page_links.append(href)

                            if not page_links:
                                for a in soup.find_all("a", href=re.compile(rf'/{brand_slug}/.+/\d+\.html')):
                                    href = a.get("href")
                                    if href and href not in page_links:
                                        page_links.append(href)

                        if not page_links:
                            add_log(f"[{brand_clean}] На стр. {page_num} объявления закончились.")
                            break

                        # Фильтруем уже спаршенные объявления (скипаются и не считаются)
                        new_links = [lnk for lnk in page_links if lnk not in existing_urls]
                        skipped_cnt = len(page_links) - len(new_links)
                        add_log(f"[{brand_clean}] Стр. {page_num}: найдено {len(page_links)} (пропущено дублей: {skipped_cnt}, новых: {len(new_links)})")

                        for link in new_links:
                            if scraper_state["should_stop"] or brand_saved >= target_count:
                                break

                            try:
                                if source_clean == "autoru":
                                    car_data = await parse_autoru_car(session, link, brand_clean, min_year=min_year)
                                else:
                                    car_data = await parse_drom_car(session, link, brand_clean, min_year=min_year)
                                if not car_data or car_data.get("_status") == 404 or not car_data.get("price"):
                                    continue

                                model_obj = get_or_create_model(db, brand_obj.id, car_data["model"])
                                gen_obj = get_or_create_generation(db, model_obj.id, car_data.get("generation"))
                                city_obj = get_or_create_city(db, car_data["city"], region=region_name)
                                engine_type_obj = get_or_create_engine_type(db, car_data["engine_type"])
                                engine_volume_obj = get_or_create_engine_volume(db, car_data["engine_volume"])
                                transmission_obj = get_or_create_transmission(db, car_data["transmission"])
                                drive_obj = get_or_create_drive(db, car_data["drive"])
                                color_obj = get_or_create_color(db, car_data.get("color"))
                                sw_obj = get_or_create_steering_wheel(db, car_data.get("steering_wheel"))

                                new_car = Car(
                                    url=car_data["url"],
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
                                    year=car_data["year"],
                                    price=car_data["price"],
                                    mileage=car_data["mileage"],
                                    power_hp=car_data.get("power_hp"),
                                    owners_count=car_data.get("owners_count"),
                                    trim=car_data.get("trim"),
                                    is_sold=car_data.get("is_sold", False),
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
                                existing_urls.add(car_data["url"])
                                brand_saved += 1
                                scraper_state["saved_total"] += 1

                                price_fmt = f"{car_data['price']:,}".replace(',', ' ')
                                gen_str = f" ({car_data['generation']})" if car_data.get("generation") else ""
                                add_log(f"  ✓ [{brand_clean} {brand_saved}/{target_count}] {car_data['model']}{gen_str}, {car_data['year']} г. — {price_fmt} ₽, {len(photos)} фото")

                            except Exception as err:
                                db.rollback()
                                add_log(f"  Ошибка сохранения {link}: {err}")

                            await asyncio.sleep(0.35)

                        page_num += 1
                        await asyncio.sleep(0.5)
                    except Exception as e:
                        add_log(f"Ошибка загрузки стр. {page_num}: {e}")
                        break

                add_log(f"Итог по марке [{brand_clean}]: добавлено {brand_saved} новых авто")
                await asyncio.sleep(0.8)

        total_in_db = db.query(Car).count()
        add_log(f"=== Сбор завершён! Добавлено новых: {scraper_state['saved_total']}. Всего в базе: {total_in_db} авто ===")
        scraper_state["progress"] = "Завершено успешно"
    except Exception as e:
        add_log(f"Критическая ошибка процесса сбора: {e}")
        scraper_state["progress"] = "Завершено с ошибкой"
    finally:
        scraper_state["is_running"] = False
        scraper_state["mode"] = "idle"
        db.close()


# --- Режим 2: Проверка и обновление существующих объявлений (цена, продан, 404 удаление) ---

async def run_update_scraper(brands: Optional[List[str]] = None):
    scraper_state["is_running"] = True
    scraper_state["mode"] = "update"
    scraper_state["should_stop"] = False
    scraper_state["saved_total"] = 0
    scraper_state["updated_total"] = 0
    scraper_state["sold_total"] = 0
    scraper_state["deleted_total"] = 0

    db = SessionLocal()
    try:
        query = db.query(Car).join(Car.model_rel).join(CarModel.brand)
        if brands:
            query = query.filter(Brand.name.in_(brands))

        cars = query.order_by(Car.id.asc()).all()
        scraper_state["target_count"] = len(cars)
        add_log(f"Запуск проверки актуальности базы: к проверке {len(cars)} объявлений")

        async with AsyncSession(impersonate="chrome120") as session:
            for idx, car in enumerate(cars, 1):
                if scraper_state["should_stop"]:
                    add_log("Обновление данных остановлено администратором.")
                    break

                b_name = car.model_rel.brand.name if car.model_rel and car.model_rel.brand else "Авто"
                m_name = car.model_rel.name if car.model_rel else ""
                scraper_state["current_brand"] = f"{b_name} {m_name}"
                scraper_state["progress"] = f"Проверка {idx}/{len(cars)}"

                try:
                    if "auto.ru" in car.url:
                        data = await parse_autoru_car(session, car.url, b_name, min_year=1950)
                    else:
                        data = await parse_drom_car(session, car.url, b_name, min_year=1950)
                    if not data:
                        continue

                    if data.get("_status") == 404:
                        car_id = car.id
                        db.delete(car)
                        db.commit()
                        scraper_state["deleted_total"] += 1
                        add_log(f"  ✕ Удалено #{car_id} ({b_name} {m_name}) — страница вернула 404")
                        continue

                    changed = False

                    # Проверка статуса «Продан»
                    if data.get("is_sold") and not car.is_sold:
                        car.is_sold = True
                        scraper_state["sold_total"] += 1
                        changed = True
                        add_log(f"  ● Помечено «Продан» #{car.id} ({b_name} {m_name}, {car.year})")

                    # Проверка изменения цены (не обновляем цену на фейковую < 30 000 ₽ или у проданного авто)
                    new_price = data.get("price", 0)
                    if new_price >= 30000 and not data.get("is_sold") and new_price != car.price:
                        old_fmt = f"{car.price:,}".replace(',', ' ')
                        new_fmt = f"{new_price:,}".replace(',', ' ')
                        car.price = new_price
                        scraper_state["updated_total"] += 1
                        changed = True
                        add_log(f"  ↻ Цена изменена #{car.id} ({b_name} {m_name}): {old_fmt} ₽ -> {new_fmt} ₽")

                    # Дозаполняем характеристики и описание, если раньше отсутствовали
                    if data.get("description") and data["description"] != "Описание от продавца отсутствует." and car.description == "Описание от продавца отсутствует.":
                        car.description = data["description"]
                        changed = True
                    if not car.generation_id and data.get("generation"):
                        gen_obj = get_or_create_generation(db, car.model_id, data["generation"])
                        if gen_obj:
                            car.generation_id = gen_obj.id
                            changed = True
                    if not car.color_id and data.get("color"):
                        col_obj = get_or_create_color(db, data["color"])
                        if col_obj:
                            car.color_id = col_obj.id
                            changed = True
                    if not car.steering_wheel_id and data.get("steering_wheel"):
                        sw_obj = get_or_create_steering_wheel(db, data["steering_wheel"])
                        if sw_obj:
                            car.steering_wheel_id = sw_obj.id
                            changed = True
                    if not car.power_hp and data.get("power_hp"):
                        car.power_hp = data["power_hp"]
                        changed = True
                    if not car.owners_count and data.get("owners_count"):
                        car.owners_count = data["owners_count"]
                        changed = True
                    if not car.trim and data.get("trim"):
                        car.trim = data["trim"]
                        changed = True

                    if changed:
                        car.updated_at = datetime.utcnow()
                        db.commit()

                except Exception as err:
                    db.rollback()
                    add_log(f"  Ошибка проверки #{car.id}: {err}")

                await asyncio.sleep(0.3)

        add_log(
            f"=== Проверка завершена! Обновлено цен: {scraper_state['updated_total']}, "
            f"продано: {scraper_state['sold_total']}, удалено (404): {scraper_state['deleted_total']} ==="
        )
        scraper_state["progress"] = "Обновление завершено"
    except Exception as e:
        add_log(f"Критическая ошибка обновления: {e}")
        scraper_state["progress"] = "Завершено с ошибкой"
    finally:
        scraper_state["is_running"] = False
        scraper_state["mode"] = "idle"
        db.close()


def stop_admin_scraper():
    if scraper_state["is_running"]:
        scraper_state["should_stop"] = True
        add_log("Сигнал на остановку парсера отправлен...")
        return True
    return False
