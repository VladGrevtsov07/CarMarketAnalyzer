# Словарь данных

Таблица Б.1 – сущность roles

| Атрибут | Тип данных | Примечание |
| :--- | :--- | :--- |
| id | serial primary key | Уникальный идентификатор роли |
| name | varchar(50) unique not null | Системное название роли: `buyer` или `admin` |

Таблица Б.2 – сущность users

| Атрибут | Тип данных | Примечание |
| :--- | :--- | :--- |
| id | serial primary key | Уникальный идентификатор пользователя |
| email | varchar(255) unique not null | Электронная почта (логин) |
| hashed_password | varchar(255) not null | Хеш пароля через bcrypt |
| role_id | integer not null references roles(id) | Внешний ключ на роль пользователя (по умолчанию `1`) |
| is_active | boolean | Статус активности учётной записи (по умолчанию `true`) |
| created_at | timestamp | Дата и время регистрации |

Таблица Б.3 – сущность brands

| Атрибут | Тип данных | Примечание |
| :--- | :--- | :--- |
| id | serial primary key | Уникальный идентификатор марки |
| name | varchar(100) unique not null | Название марки автомобиля (например, `Toyota`, `Lada`, `Kia`) |

Таблица Б.4 – сущность car_models

| Атрибут | Тип данных | Примечание |
| :--- | :--- | :--- |
| id | serial primary key | Уникальный идентификатор модели |
| brand_id | integer not null references brands(id) | Внешний ключ на марку автомобиля |
| name | varchar(100) not null | Название модели (например, `Camry`, `Rio`, `Vesta`); уникальна в паре с `brand_id` |

Таблица Б.5 – сущность generations

| Атрибут | Тип данных | Примечание |
| :--- | :--- | :--- |
| id | serial primary key | Уникальный идентификатор поколения |
| model_id | integer not null references car_models(id) | Внешний ключ на модель автомобиля |
| name | varchar(150) not null | Унифицированное название поколения (например, `3 поколение`, `4 поколение, рестайлинг`); уникально в паре с `model_id` |

Таблица Б.6 – сущность cities

| Атрибут | Тип данных | Примечание |
| :--- | :--- | :--- |
| id | serial primary key | Уникальный идентификатор города |
| name | varchar(100) unique not null | Название города (например, `Новосибирск`, `Москва`) |
| region | varchar(100) | Название субъекта / региона (например, `Новосибирская область`) |

Таблица Б.7 – сущность sources

| Атрибут | Тип данных | Примечание |
| :--- | :--- | :--- |
| id | serial primary key | Уникальный идентификатор классифайда |
| name | varchar(50) unique not null | Код источника объявлений (`drom`, `autoru`, `avito`) |

Таблица Б.8 – сущность engine_types

| Атрибут | Тип данных | Примечание |
| :--- | :--- | :--- |
| id | serial primary key | Уникальный идентификатор типа двигателя |
| name | varchar(50) unique not null | Тип топлива (`бензин`, `дизель`, `гибрид`, `электро`) |

Таблица Б.9 – сущность engine_volumes

| Атрибут | Тип данных | Примечание |
| :--- | :--- | :--- |
| id | serial primary key | Уникальный идентификатор объёма двигателя |
| volume | double precision unique not null | Рабочий объём двигателя в литрах (например, `1.6`, `2.0`, `2.5`) |

Таблица Б.10 – сущность transmissions

| Атрибут | Тип данных | Примечание |
| :--- | :--- | :--- |
| id | serial primary key | Уникальный идентификатор типа КПП |
| name | varchar(50) unique not null | Тип коробки передач (`автомат`, `механика`, `вариатор`, `робот`) |

Таблица Б.11 – сущность drives

| Атрибут | Тип данных | Примечание |
| :--- | :--- | :--- |
| id | serial primary key | Уникальный идентификатор типа привода |
| name | varchar(50) unique not null | Тип привода (`передний`, `полный`, `задний`) |

Таблица Б.12 – сущность colors

| Атрибут | Тип данных | Примечание |
| :--- | :--- | :--- |
| id | serial primary key | Уникальный идентификатор цвета |
| name | varchar(50) unique not null | Цвет кузова автомобиля (например, `белый`, `черный`, `красный`) |

Таблица Б.13 – сущность steering_wheels

| Атрибут | Тип данных | Примечание |
| :--- | :--- | :--- |
| id | serial primary key | Уникальный идентификатор расположения руля |
| name | varchar(50) unique not null | Расположение руля (`левый`, `правый`) |

Таблица Б.14 – сущность cars

| Атрибут | Тип данных | Примечание |
| :--- | :--- | :--- |
| id | serial primary key | Уникальный идентификатор объявления автомобиля |
| url | varchar(1000) unique not null | Прямая ссылка на исходное объявление на классифайде |
| model_id | integer not null references car_models(id) | Внешний ключ на модель автомобиля |
| generation_id | integer references generations(id) | Внешний ключ на поколение модели |
| city_id | integer references cities(id) | Внешний ключ на город продажи |
| source_id | integer not null references sources(id) | Внешний ключ на источник объявления |
| engine_type_id | integer references engine_types(id) | Внешний ключ на тип двигателя |
| engine_volume_id | integer references engine_volumes(id) | Внешний ключ на объём двигателя |
| transmission_id | integer references transmissions(id) | Внешний ключ на тип коробки передач |
| drive_id | integer references drives(id) | Внешний ключ на тип привода |
| color_id | integer references colors(id) | Внешний ключ на цвет кузова |
| steering_wheel_id | integer references steering_wheels(id) | Внешний ключ на расположение руля |
| year | integer not null | Год выпуска автомобиля |
| price | integer not null | Актуальная цена автомобиля в рублях |
| mileage | integer | Пробег автомобиля в километрах |
| power_hp | integer | Мощность двигателя в лошадиных силах (л.с.) |
| owners_count | integer | Количество владельцев по ПТС |
| trim | varchar(255) | Название комплектации / модификации |
| is_sold | boolean not null | Признак продажи автомобиля (по умолчанию `false`) |
| description | text | Текстовое описание объявления от продавца |
| predicted_price | integer | Справедливая рыночная цена, рассчитанная ML-моделью (₽) |
| price_deviation | varchar(50) | Статус отклонения цены от рынка (`below_market`, `market`, `above_market`) |
| wear_score | double precision | Расчётный индекс износа автомобиля |
| created_at | timestamp | Дата и время добавления объявления в базу |
| updated_at | timestamp | Дата и время последнего обновления записи |

Таблица Б.15 – сущность car_photos

| Атрибут | Тип данных | Примечание |
| :--- | :--- | :--- |
| id | serial primary key | Уникальный идентификатор фотографии |
| car_id | integer not null references cars(id) | Внешний ключ на автомобиль |
| photo_url | varchar(1000) not null | URL-адрес изображения высокого разрешения |
| is_main | boolean | Признак заглавного фото карточки (по умолчанию `false`) |

Таблица Б.16 – сущность favorites

| Атрибут | Тип данных | Примечание |
| :--- | :--- | :--- |
| id | serial primary key | Уникальный идентификатор записи избранного |
| user_id | integer not null references users(id) | Внешний ключ на пользователя |
| car_id | integer not null references cars(id) | Внешний ключ на автомобиль; уникально в паре с `user_id` |
| created_at | timestamp | Дата и время добавления в избранное |

Таблица Б.17 – сущность search_history

| Атрибут | Тип данных | Примечание |
| :--- | :--- | :--- |
| id | serial primary key | Уникальный идентификатор поискового запроса |
| user_id | integer not null references users(id) | Внешний ключ на пользователя |
| query_text | varchar(255) | Читаемое текстовое представление запроса для быстрых кнопок |
| brand_name | varchar(100) | Выбранная в запросе марка |
| model_name | varchar(100) | Выбранная в запросе модель |
| year_from | integer | Нижняя граница года выпуска |
| year_to | integer | Верхняя граница года выпуска |
| price_from | integer | Минимальная цена в рублях |
| price_to | integer | Максимальная цена в рублях |
| filters_json | text | Полный слепок всех применённых фильтров в формате JSON |
| created_at | timestamp | Дата и время выполнения поискового запроса |
