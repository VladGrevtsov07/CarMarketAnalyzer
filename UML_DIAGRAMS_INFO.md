# Исходные данные проекта «АвтоРадар» (CarMarketAnalyzer) для построения UML-диаграмм

Документ содержит полную и актуальную информацию о компонентах, акторах, вариантах использования (Use Case) и пошаговых сценариях (Sequence) для построения диаграмм по образцу.

---

## 1. Общая архитектура и компоненты системы (Участники / Lifelines)

| Компонент / Участник | Технологический стек и реализация в проекте | Роль в системе |
| :--- | :--- | :--- |
| **Покупатель (Гость / Пользователь)** | Браузер пользователя | Поиск авто, фильтрация, просмотр карточек, ведение избранного и истории поиска |
| **Администратор** | Браузер (`admin@autoradar.ru`) | Управление базой объявлений (CRUD), запуск/мониторинг парсеров, управление ролями |
| **Frontend (SPA)** | React 18, Vite, Tailwind CSS, Nginx (`autoradar_frontend`, порт `3000`) | Клиентский интерфейс (`CatalogPage`, `CarDetailPage`, `FavoritesPage`, `AuthPage`, `AdminPage`) |
| **Backend API** | Python 3.11, FastAPI, Uvicorn, SQLAlchemy (`autoradar_backend`, порт `8000`) | REST API, JWT-аутентификация, бизнес-логика, фильтрация, админ-эндпоинты |
| **База данных (PostgreSQL)** | PostgreSQL 16 (`autoradar_db`, порт `5433:5432`, 17 таблиц в 3НФ) | Хранение пользователей, объявлений, справочников, фото, избранного и истории |
| **Модуль парсинга (`scraper_service`)** | `curl_cffi` (Chrome TLS impersonation), `BeautifulSoup4`, `asyncio` | Фоновый сбор новых объявлений и проверка актуальности (цены, продажа, 404) |
| **ML-модуль оценки (`ml_service`)** | `CatBoostRegressor`, `scikit-learn`, `pandas`, `numpy` (`ml_model.cbm`) | Прогнозирование справедливой рыночной цены с учётом всех характеристик авто |
| **Внешние площадки (Классифайды)** | `auto.drom.ru` (Drom.ru) и `auto.ru` (Auto.ru) | Внешние источники HTML-страниц объявлений об автомобилях |

---

## 2. Данные для Диаграммы вариантов использования (Use Case Diagram)

**Граница системы:** Веб-платформа анализа автомобильного рынка «АвтоРадар» (`CarMarketAnalyzer`).

### 2.1. Акторы (Actors)
1. **Гость (Неавторизованный пользователь)** — базовый пользователь.
2. **Авторизованный покупатель** *(наследуется от Гостя)*.
3. **Администратор** *(наследуется от Авторизованного покупателя или выделен отдельно для админ-панели)*.
4. **Внешние классифайды (`Drom.ru`, `Auto.ru`)** — внешние системы-источники (справа на диаграмме).

### 2.2. Сценарии Гостя и Покупателя
- **Поиск и фильтрация объявлений в каталоге** *(марка, модель, поколение, год, пробег, цена, КПП, двигатель, привод, регион/город, статус «Непроданные», состояние «Новые / С пробегом»)*.
  - `<<extend>>` **Сохранение поискового запроса в историю** *(выполняется автоматически, если пользователь авторизован)*.
  - `<<include>>` **Динамическая загрузка опций фильтров** *(зависимые списки марок $\rightarrow$ моделей $\rightarrow$ поколений из БД)*.
- **Просмотр ленты объявлений (случайная выдача + бесконечная прокрутка)** *(при отсутствии фильтров генерируется `randomSeed`, при скролле догружается по 12 карточек)*.
- **Сортировка объявлений** *(по актуальности, цене, году, пробегу, объёму двигателя)*.
- **Просмотр детальной карточки автомобиля** *(все характеристики, описание продавца, ссылка на оригинал, статус «ПРОДАН»)*.
  - `<<include>>` **ML-оценка справедливой рыночной стоимости** *(вычисление `predicted_price` и отклонения в % от рынка)*.
  - `<<include>>` **Просмотр галереи фотографий (стрелки + полноэкранный Lightbox с зумом 2.3x)**.
- **Регистрация и вход в систему (JWT)**.
- **Управление списком избранного (добавление / удаление / просмотр)** *(только Авторизованный покупатель)*.
  - `<<include>>` **Проверка JWT-токена авторизации**.
- **Просмотр и повторное применение истории поисковых запросов** *(только Авторизованный покупатель)*.
- **Выход из аккаунта**.

### 2.3. Сценарии Администратора и Фоновых служб
- **Вход администратора с авто-редиректом в панель управления (`/admin`)**.
- **CRUD-управление объявлениями в базе данных**:
  - Просмотр таблицы авто, поиск, фильтрация.
  - Добавление нового объявления вручную.
  - Редактирование характеристик, цены, описания, фото и статуса продажи.
  - Удаление карточки объявления.
- **Запуск фонового сбора новых объявлений**:
  - Настройка параметров (площадка `Drom.ru` или `Auto.ru`, марки, модель, регион, лимит новых авто, минимальный год).
  - `<<include>>` **Пропуск уже существующих объявлений (дубликатов)** *(скипнутые ссылки не идут в счёт лимита)*.
  - `<<include>>` **Унификация поколений и нормализация в 3НФ** *(римские цифры Auto.ru $\rightarrow$ `N поколение`, метро/регион $\rightarrow$ город)*.
  - `<<include>>` **Мониторинг логов парсера в реальном времени**.
  - Взаимодействие с внешним актором: **Внешние классифайды (`Drom.ru`, `Auto.ru`)**.
- **Запуск проверки актуальности базы («Обновить цены и статусы»)**:
  - Проверка цен, пометка проданных (`is_sold = true`), удаление объявлений с ошибкой `404`.
  - Взаимодействие с внешним актором: **Внешние классифайды (`Drom.ru`, `Auto.ru`)**.
- **Остановка работающего парсера**.
- **Управление пользователями и ролями** *(назначение / снятие роли `admin`)*.
- **Переобучение ML-модели (`CatBoostRegressor`) на актуальной базе данных**.

---

## 3. Данные для Диаграмм последовательности (Sequence Diagrams)

Ниже приведены 5 основных сценариев со всеми участниками, точными запросами, ответами и внутренними шагами. Любой из них (или несколько) можно перенести в диаграмму последовательности по образцу.

---

### Сценарий 1. Вход пользователя / администратора в систему (JWT Auth)

**Участники (слева направо):**
1. `Пользователь`
2. `Frontend (React — AuthPage)`
3. `Backend API (FastAPI — /api/auth)`
4. `БД PostgreSQL (users, roles)`

**Последовательность шагов:**
1. `Пользователь` $\rightarrow$ `Frontend`: Ввод `email` и `password`, нажатие «Войти в аккаунт».
2. `Frontend` $\rightarrow$ `Backend API`: `POST /api/auth/login` `{ email, password }`.
3. `Backend API` $\rightarrow$ `БД PostgreSQL`: `SELECT * FROM users JOIN roles WHERE email = ...`.
4. `БД PostgreSQL` $\dashrightarrow$ `Backend API`: Запись пользователя (`id`, `hashed_password`, `role.name`).
5. `Backend API` *(самовызов)*: Проверка пароля через `bcrypt.checkpw(password, hashed_password)`.
6. `Backend API` *(самовызов)*: Генерация JWT (`HS256`, `sub = user.id`, срок 7 дней).
7. `Backend API` $\dashrightarrow$ `Frontend`: `200 OK` `{ access_token, token_type: "bearer", user: { id, email, role, is_admin } }`.
8. `Frontend` *(самовызов)*: Сохранение `access_token` и `user_info` в `localStorage`.
9. `Frontend` $\rightarrow$ `Backend API`: `GET /api/favorites/ids` (заголовок `Authorization: Bearer <token>`).
10. `Backend API` $\rightarrow$ `БД PostgreSQL`: `SELECT car_id FROM favorites WHERE user_id = ...`.
11. `БД PostgreSQL` $\dashrightarrow$ `Frontend`: Список ID избранных авто.
12. `Frontend` $\dashrightarrow$ `Пользователь`: Если `is_admin === true` $\rightarrow$ переход на `/admin` (Админ-панель), иначе $\rightarrow$ переход на `/` (Каталог).

---

### Сценарий 2. Поиск, фильтрация, рандомная выдача и бесконечная прокрутка в каталоге

**Участники (слева направо):**
1. `Покупатель`
2. `Frontend (React — CatalogPage)`
3. `Backend API (FastAPI — /api/filters, /api/cars, /api/search-history)`
4. `БД PostgreSQL`

**Последовательность шагов:**
1. `Покупатель` $\rightarrow$ `Frontend`: Открытие/обновление главной страницы `/` (генерация нового `randomSeed`).
2. `Frontend` $\rightarrow$ `Backend API`: `GET /api/filters`.
3. `Backend API` $\rightarrow$ `БД PostgreSQL`: Агрегация доступных марок, моделей, поколений (`generations_by_model`), КПП, двигателей, приводов, городов.
4. `БД PostgreSQL` $\dashrightarrow$ `Frontend`: JSON со справочниками и количеством объявлений.
5. `Frontend` $\rightarrow$ `Backend API`: `GET /api/cars?page=1&limit=12&region=...&seed=<randomSeed>` *(если фильтры не заданы)*.
6. `Backend API` $\rightarrow$ `БД PostgreSQL`: `SELECT` с `JOIN` 10 справочных таблиц, фильтрация, при `seed` — сортировка `md5(id || '_' || seed)`, `LIMIT 12 OFFSET 0`.
7. `БД PostgreSQL` $\dashrightarrow$ `Backend API`: 12 записей автомобилей + `predicted_price`.
8. `Backend API` $\dashrightarrow$ `Frontend`: `200 OK` `{ total, page, pages, items }`.
9. `Frontend` $\dashrightarrow$ `Покупатель`: Отображение 12 карточек авто.
10. `Покупатель` $\rightarrow$ `Frontend`: Выбор фильтров (например, `Kia`, `Rio`, `4 поколение`, `Непроданные`) и клик «Показать».
11. `Frontend` $\rightarrow$ `Backend API`: `GET /api/cars?brand=Kia&model=Rio&generation=4+поколение&only_unsold=true&page=1&limit=12`.
12. `Frontend` $\rightarrow$ `Backend API`: *(Если авторизован)* `POST /api/search-history` `{ filters, query_text }`.
13. `Backend API` $\rightarrow$ `БД PostgreSQL`: Сохранение/обновление записи в `search_history`.
14. `Покупатель` $\rightarrow$ `Frontend`: Прокрутка страницы вниз до конца списка (`IntersectionObserver`).
15. `Frontend` $\rightarrow$ `Backend API`: `GET /api/cars?...&page=2&limit=12`.
16. `Backend API` $\dashrightarrow$ `Frontend`: Следующие 12 объявлений.
17. `Frontend` $\dashrightarrow$ `Покупатель`: Дорисовка карточек в ленту без перезагрузки страницы.

---

### Сценарий 3. Просмотр карточки автомобиля и ML-оценка стоимости

**Участники (слева направо):**
1. `Покупатель`
2. `Frontend (React — CarDetailPage)`
3. `Backend API (FastAPI — /api/cars/{id})`
4. `БД PostgreSQL`
5. `ML-модель (CatBoostRegressor)`

**Последовательность шагов:**
1. `Покупатель` $\rightarrow$ `Frontend`: Клик по карточке автомобиля (`/car/{id}`).
2. `Frontend` $\rightarrow$ `Backend API`: `GET /api/cars/{id}`.
3. `Backend API` $\rightarrow$ `БД PostgreSQL`: Запрос данных `cars` с `JOIN` таблиц `brands`, `car_models`, `generations`, `cities`, `sources`, `engine_types`, `engine_volumes`, `transmissions`, `drives`, `colors`, `steering_wheels`, `car_photos`.
4. `БД PostgreSQL` $\dashrightarrow$ `Backend API`: Полный объект автомобиля и список URL фотографий.
5. `Backend API` $\rightarrow$ `ML-модель`: Если `car.predicted_price` отсутствует — вызов `predict_car_price(car)` по 13 признакам (8 категориальных + 5 числовых).
6. `ML-модель` $\dashrightarrow$ `Backend API`: Прогноз `predicted_price` (округление до тысяч ₽) + метрики `ml_metrics` (`R²`, `MAPE`, `samples_count`).
7. `Backend API` *(самовызов)*: Вычисление отклонения `diff_percent` и статуса (`below_market` $< -8\%$, `above_market` $> +8\%$, иначе `market`).
8. `Backend API` $\dashrightarrow$ `Frontend`: `200 OK` (JSON с характеристиками, фото, описанием, `is_sold`, `predicted_price`, `ml_metrics`).
9. `Frontend` $\dashrightarrow$ `Покупатель`: Отображение карточки, характеристик, галереи (стрелки) и блока «Оценка стоимости (ML-модель)».
10. `Покупатель` $\rightarrow$ `Frontend`: Клик по фото $\rightarrow$ открытие полноэкранного `Lightbox` $\rightarrow$ клик на деталь $\rightarrow$ включение зума `2.3x` с отслеживанием курсора.

---

### Сценарий 4. Фоновый сбор объявлений и обновление базы из Админ-панели

**Участники (слева направо):**
1. `Администратор`
2. `Frontend (React — AdminPage)`
3. `Backend API (FastAPI — /api/admin/scraper)`
4. `Парсер (scraper_service)`
5. `Внешний сайт (Drom.ru / Auto.ru)`
6. `БД PostgreSQL`

**Последовательность шагов (Режим 1 — сбор новых объявлений):**
1. `Администратор` $\rightarrow$ `Frontend`: Выбор площадки (`Drom.ru` или `Auto.ru`), марок, региона, лимита `N` новых авто, минимального года; клик «Собрать N новых авто».
2. `Frontend` $\rightarrow$ `Backend API`: `POST /api/admin/scraper/run` `{ source, brands, region, target_count, min_year }`.
3. `Backend API` $\rightarrow$ `Парсер`: `asyncio.create_task(run_admin_scraper(...))`.
4. `Backend API` $\dashrightarrow$ `Frontend`: `200 OK` «Сбор данных запущен в фоновом режиме».
5. `Парсер` $\rightarrow$ `БД PostgreSQL`: Выгрузка существующих `Car.url` для отсечения дубликатов.
6. **Цикл по страницам каталога** *(пока `saved < target_count`)*:
   - `Парсер` $\rightarrow$ `Внешний сайт`: `GET` страницы каталога (`curl_cffi`, `impersonate="chrome120"`).
   - `Внешний сайт` $\dashrightarrow$ `Парсер`: HTML со списком ссылок на объявления.
   - `Парсер` *(самовызов)*: Отсев уже имеющихся в БД URL (дубликаты пропускаются и не засчитываются в лимит).
   - **Цикл по новым ссылкам:**
     - `Парсер` $\rightarrow$ `Внешний сайт`: `GET` детальной страницы объявления.
     - `Внешний сайт` $\dashrightarrow$ `Парсер`: HTML карточки (характеристики, описание, фото `gen1200` / `1200x900n`).
     - `Парсер` *(самовызов)*: Нормализация поколения (`normalize_generation`), города (`MetroListPlace__regionName` / URL), цвета, руля, цены.
     - `Парсер` $\rightarrow$ `БД PostgreSQL`: `get_or_create` по справочникам 3НФ + `INSERT INTO cars` и `car_photos`.
7. **Параллельно (polling каждые 2.5 сек):**
   - `Frontend` $\rightarrow$ `Backend API`: `GET /api/admin/scraper/status`.
   - `Backend API` $\dashrightarrow$ `Frontend`: `{ is_running, progress, saved_total, logs }`.
   - `Frontend` $\dashrightarrow$ `Администратор`: Обновление прогресс-бара и живого терминала логов.

**Альтернативная ветка (Режим 2 — кнопка «Обновить цены и статусы»):**
1. `Администратор` $\rightarrow$ `Frontend` $\rightarrow$ `Backend API`: `POST /api/admin/scraper/update`.
2. `Парсер` $\rightarrow$ `БД PostgreSQL`: Получение всех текущих записей `cars`.
3. Для каждого авто `Парсер` $\rightarrow$ `Внешний сайт`: `GET car.url`:
   - Если `404` $\rightarrow$ `DELETE FROM cars WHERE id = ...`.
   - Если найдено «автомобиль продан / уже продан» $\rightarrow$ `UPDATE cars SET is_sold = true`.
   - Если авто активно и `new_price >= 30000` отличается $\rightarrow$ `UPDATE cars SET price = new_price`.

---

### Сценарий 5. CRUD-управление объявлениями и переобучение ML-модели

**Участники (слева направо):**
1. `Администратор`
2. `Frontend (React — AdminPage)`
3. `Backend API (FastAPI)`
4. `БД PostgreSQL`
5. `ML-модель (CatBoostRegressor)`

**Последовательность шагов:**
1. `Администратор` $\rightarrow$ `Frontend`: Поиск авто в админ-таблице и нажатие «Редактировать» (или «+ Добавить авто» / «Удалить»).
2. `Frontend` $\rightarrow$ `Backend API`: `PUT /api/admin/cars/{id}` (или `POST /api/admin/cars` / `DELETE /api/admin/cars/{id}`).
3. `Backend API` $\rightarrow$ `БД PostgreSQL`: Обновление/создание связанных сущностей 3НФ (`brands`, `car_models`, `generations`, `cities`, `colors` и др.) и изменение записи в `cars` / `car_photos`.
4. `БД PostgreSQL` $\dashrightarrow$ `Backend API`: Подтверждение транзакции (`commit`).
5. `Backend API` $\dashrightarrow$ `Frontend`: `200 OK` `{ status: "success" }`.
6. *(При переобучении ML)* `Backend API`: `POST /api/admin/ml/retrain` $\rightarrow$ `ML-модель` загружает все `cars` из БД, обучает `CatBoostRegressor` (80/20 split, логарифм цены), сохраняет `ml_model.cbm` и `ml_metrics.json`, обновляет `predicted_price` и `price_deviation` в `cars`.
