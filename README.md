# АвтоРадар (AutoRadar) — Анализ и оценка цен на авторынке

Веб-приложение для мониторинга, парсинга и интеллектуальной оценки рыночной стоимости подержанных автомобилей на основе агрегации данных с автомобильных классифайдов (Drom.ru, Авито, Auto.ru).

---

## 🛠 Стек технологий

* **Frontend:** React 18, Vite, React Router v6, Tailwind CSS, Lucide Icons.
* **Backend:** Python 3.11, FastAPI, SQLAlchemy 2.0 (3НФ), Pydantic v2, JWT (Jose), Bcrypt.
* **База данных:** PostgreSQL 16.
* **Администрирование БД:** pgAdmin 4 (веб-интерфейс).
* **Сбор данных (Парсинг):** Playwright, BeautifulSoup4 (сбор галерей оригинального качества `gen1200`).
* **Контейнеризация:** Docker, Docker Compose, Nginx (Alpine).

---

## 🚀 Запуск через Docker (Основной и рекомендуемый способ)

Вся инфраструктура проекта запускается одной командой:

```bash
docker-compose up -d --build
```

### Доступные сервисы после старта:
* 🌐 **Веб-интерфейс (React SPA):** [http://localhost:3000](http://localhost:3000)
* ⚙️ **API бэкенда и интерактивная документация (Swagger UI):** [http://localhost:8000/docs](http://localhost:8000/docs)
* 🗄️ **pgAdmin 4 (Панель управления базой данных):** [http://localhost:5050](http://localhost:5050)
* 🐘 **PostgreSQL 16:** внешний порт `localhost:5433` (внутри docker-сети `5432`)

> **Примечание:** При первом старте контейнера бэкенда все таблицы базы данных (3-я нормальная форма) и базовые роли (`buyer`, `admin`) создаются автоматически.

Остановка контейнеров:
```bash
docker-compose down
```

Полная остановка с очисткой хранилищ данных (при необходимости начать с чистой базы):
```bash
docker-compose down -v
```

---

## 🔍 Как открыть базу данных и посмотреть что внутри (pgAdmin 4)

В `docker-compose.yml` уже встроен сервис **pgAdmin 4**:

1. Откройте в браузере: [http://localhost:5050](http://localhost:5050)
2. Введите данные для входа:
   * **Email:** `admin@autoradar.ru`
   * **Password:** `admin`
3. Подключитесь к базе PostgreSQL внутри Docker:
   * В левом меню нажмите правой кнопкой на **Servers** → **Register** → **Server...**
   * Во вкладке **General**:
     * Name: `AutoRadar DB`
   * Во вкладке **Connection**:
     * Host name/address: `db` *(имя контейнера в докер-сети)* или `host.docker.internal`
     * Port: `5432`
     * Maintenance database: `carmarket_db`
     * Username: `postgres`
     * Password: `postgrespassword`
     * Поставьте галочку **Save password**
   * Нажмите **Save**.
4. Готово! В дереве слева раскройте:  
   `Servers` → `AutoRadar DB` → `Databases` → `carmarket_db` → `Schemas` → `public` → `Tables`.  
   Там находятся все таблицы системы:
   * `cars` — объявления об автомобилях;
   * `car_photos` — галерея ссылок на фото высокого разрешения (`gen1200`);
   * `brands` — марки авто (Toyota и др.);
   * `models` — модели (Camry и др.);
   * `cities` — города;
   * `users` — пользователи и их хешированные пароли;
   * `roles` — роли доступа (`buyer`, `admin`);
   * `favorites` — избранные автомобили пользователей.
   
   *Чтобы просмотреть строки таблицы:* нажмите правой кнопкой мыши по любой таблице → **View/Edit Data** → **All Rows**.

---

## 🕷 Как работает парсинг в базу данных, которая в Docker

Так как в `docker-compose.yml` порт PostgreSQL проброшен наружу (`5433:5432`), база данных доступна как для сервисов внутри Docker (`db:5432`), так и для хостовой машины по адресу `localhost:5433`.

### Запуск парсера Drom.ru:
Для запуска парсера с хост-машины (где установлен Playwright и браузер Chromium):

```bash
# Активируйте виртуальное окружение
.\venv\Scripts\Activate.ps1

# Запустите скрипт сбора данных
python scrapers/drom_scraper.py
```

### Как устроен процесс сохранения:
1. Скрипт подключается к `localhost:5433` (пользователь `postgres`, пароль `postgrespassword`, база `carmarket_db`).
2. Playwright открывает каталог объявлений и собирает ссылки на карточки авто.
3. Парсер заходит в каждую карточку, извлекает характеристики (двигатель, привод, коробка, пробег, описание) и с помощью регулярного выражения извлекает массив ссылок на все полноразмерные фотографии (`gen1200`).
4. Данные нормализуются и записываются напрямую в таблицы `cars` и `car_photos` внутри Docker-контейнера PostgreSQL.
5. Данные сразу отображаются в веб-интерфейсе React на [http://localhost:3000](http://localhost:3000) без перезагрузки контейнеров.

---

## 📂 Структура проекта

```text
CarMarketAnalyzer/
├── backend/                  # FastAPI бэкенд
│   ├── app/
│   │   ├── auth.py           # Аутентификация, JWT, хеширование паролей
│   │   ├── database.py       # Подключение к PostgreSQL через SQLAlchemy
│   │   ├── main.py           # REST API эндпоинты (каталог, авто, фильтры, избранное, админка)
│   │   ├── models.py         # 3НФ модели SQLAlchemy
│   │   └── schemas.py        # Pydantic схемы валидации
│   ├── Dockerfile            # Контейнер бэкенда Python 3.11-slim
│   └── requirements.txt      # Зависимости Python
├── frontend/                 # React 18 SPA (Vite + Tailwind CSS)
│   ├── src/
│   │   ├── components/       # UI компоненты (Navbar, Footer, CarCard)
│   │   ├── context/          # AuthContext (управление сессией и избранным)
│   │   ├── pages/            # Страницы (Catalog, CarDetail, Favorites, Auth, Admin)
│   │   └── App.jsx           # Маршрутизация React Router
│   ├── Dockerfile            # Multi-stage сборка (Node build + Nginx Alpine)
│   └── nginx.conf            # Конфигурация Nginx для SPA и проксирования API
├── scrapers/
│   └── drom_scraper.py       # Парсер Drom.ru с поддержкой gen1200 фотогалерей
├── docker-compose.yml        # Оркестрация: PostgreSQL 16 + Backend + Frontend + pgAdmin 4
└── README.md                 # Документация проекта
```
