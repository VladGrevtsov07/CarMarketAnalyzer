import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { adminAPI } from '../api/client';
import {
  Car,
  Network,
  Cpu,
  Users,
  Play,
  Square,
  RotateCw,
  FileText,
  ShieldCheck,
  CheckCircle2,
  Clock,
  Loader2,
  Plus,
  Edit,
  Trash2,
  Search,
  ExternalLink,
  X,
  AlertCircle,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Filter,
  Terminal,
  Layers,
  Fuel,
  Gauge,
  MapPin,
  Calendar
} from 'lucide-react';

const POPULAR_BRANDS = [
  'Lada', 'Toyota', 'Kia', 'Hyundai', 'Nissan',
  'Honda', 'BMW', 'Mercedes-Benz', 'Volkswagen', 'Mazda',
  'Geely', 'Haval', 'Chery'
];

const REGIONS = [
  'Новосибирская область',
  'Новосибирск',
  'Москва',
  'Санкт-Петербург',
  'Красноярский край',
  'Все регионы'
];

export default function AdminPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  // Вкладка: 'cars' (CRUD), 'scraper' (Парсер), 'users' (Пользователи), 'analytics' (ML и статистика)
  const [activeTab, setActiveTab] = useState('cars');

  // Уведомление
  const [message, setMessage] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);

  // --- 1. Стейт CRUD автомобилей ---
  const [carsList, setCarsList] = useState([]);
  const [carsTotal, setCarsTotal] = useState(0);
  const [carsPage, setCarsPage] = useState(1);
  const [carsSearch, setCarsSearch] = useState('');
  const [carsBrandFilter, setCarsBrandFilter] = useState('');
  const [carsLoading, setCarsLoading] = useState(false);

  // Модалка создания/редактирования
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState('create'); // 'create' | 'edit'
  const [editingCarId, setEditingCarId] = useState(null);
  const [savingCar, setSavingCar] = useState(false);
  const [carFormData, setCarFormData] = useState({
    brand: 'Toyota',
    model: 'Camry',
    generation: '',
    year: 2020,
    price: 2500000,
    mileage: 65000,
    city: 'Новосибирск',
    region: 'Новосибирская область',
    engine_type: 'бензин',
    engine_volume: 2.5,
    transmission: 'автомат',
    drive: 'передний',
    power_hp: 181,
    color: 'черный',
    steering_wheel: 'левый',
    owners_count: 1,
    trim: '',
    is_sold: false,
    description: 'В отличном техническом состоянии, один владелец.',
    photo_url: '',
    url: ''
  });

  // --- 2. Стейт Парсера ---
  const [scraperSource, setScraperSource] = useState('drom');
  const [scraperBrands, setScraperBrands] = useState(['Lada', 'Toyota', 'Kia', 'Hyundai', 'Nissan']);
  const [scraperRegion, setScraperRegion] = useState('Новосибирская область');
  const [scraperTarget, setScraperTarget] = useState(15);
  const [scraperMinYear, setScraperMinYear] = useState(2014);
  const [scraperModel, setScraperModel] = useState('');
  const [scraperStarting, setScraperStarting] = useState(false);
  const [scraperState, setScraperState] = useState({
    is_running: false,
    mode: 'idle',
    current_brand: '',
    progress: 'Готов к запуску',
    target_count: 0,
    saved_total: 0,
    updated_total: 0,
    sold_total: 0,
    deleted_total: 0,
    logs: []
  });

  // --- 3. Стейт Пользователей и Статистики ---
  const [stats, setStats] = useState({
    cars_count: 0,
    sources_count: 3,
    users_count: 0,
    model_name: 'CatBoostRegressor v1.2',
    model_r2: 0.912,
    model_mae: '± 48 500 ₽'
  });
  const [usersList, setUsersList] = useState([]);
  const [loadingInitial, setLoadingInitial] = useState(true);

  const pollIntervalRef = useRef(null);

  // Показ сообщения
  const notify = (msg, isError = false) => {
    if (isError) {
      setErrorMsg(msg);
      setTimeout(() => setErrorMsg(null), 5000);
    } else {
      setMessage(msg);
      setTimeout(() => setMessage(null), 4000);
    }
  };

  // Проверка прав администратора
  useEffect(() => {
    if (user && !user.is_admin && user.role !== 'admin') {
      notify('Предупреждение: у вас нет роли администратора!', true);
    }
  }, [user]);

  // Загрузка сводных данных и пользователей
  const loadGeneralData = async () => {
    try {
      const [statsData, usersData] = await Promise.all([
        adminAPI.getStats().catch(() => ({
          cars_count: 0,
          sources_count: 3,
          users_count: 1,
          model_name: 'CatBoostRegressor v1.2',
          model_r2: 0.912,
          model_mae: '± 48 500 ₽'
        })),
        adminAPI.getUsers().catch(() => [])
      ]);
      setStats(statsData);
      setUsersList(usersData);
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingInitial(false);
    }
  };

  useEffect(() => {
    loadGeneralData();
  }, []);

  // --- Загрузка списка авто для CRUD ---
  const loadCars = async (page = 1) => {
    setCarsLoading(true);
    try {
      const res = await adminAPI.getCars({
        page,
        limit: 12,
        search: carsSearch.trim() || undefined,
        brand: carsBrandFilter || undefined
      });
      setCarsList(res.items || []);
      setCarsTotal(res.total || 0);
      setCarsPage(res.page || 1);
    } catch (err) {
      notify(`Ошибка загрузки объявлений: ${err.message}`, true);
    } finally {
      setCarsLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'cars') {
      loadCars(carsPage);
    }
  }, [activeTab, carsPage, carsBrandFilter]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setCarsPage(1);
    loadCars(1);
  };

  // Открытие модалки создания
  const handleOpenCreateModal = () => {
    setModalMode('create');
    setEditingCarId(null);
    setCarFormData({
      brand: 'Toyota',
      model: 'Camry',
      generation: '',
      year: 2021,
      price: 2600000,
      mileage: 45000,
      city: 'Новосибирск',
      region: 'Новосибирская область',
      engine_type: 'бензин',
      engine_volume: 2.5,
      transmission: 'автомат',
      drive: 'передний',
      power_hp: 181,
      color: 'черный',
      steering_wheel: 'левый',
      owners_count: 1,
      trim: '',
      is_sold: false,
      description: 'Отличное состояние, своевременное обслуживание, один владелец.',
      photo_url: 'https://avatars.mds.yandex.net/get-verba/1030388/2a000001712a2c748c9735d468be5fc4be0e/cpm920',
      url: ''
    });
    setIsModalOpen(true);
  };

  // Открытие модалки редактирования
  const handleOpenEditModal = (car) => {
    setModalMode('edit');
    setEditingCarId(car.id);
    setCarFormData({
      brand: car.brand || 'Toyota',
      model: car.model || 'Camry',
      generation: car.generation || '',
      year: car.year || 2020,
      price: car.price || 1000000,
      mileage: car.mileage || 50000,
      city: car.city || 'Новосибирск',
      region: 'Новосибирская область',
      engine_type: car.engine_type || 'бензин',
      engine_volume: car.engine_volume || 2.0,
      transmission: car.transmission || 'автомат',
      drive: car.drive || 'передний',
      power_hp: car.power_hp || '',
      color: car.color || '',
      steering_wheel: car.steering_wheel || 'левый',
      owners_count: car.owners_count || '',
      trim: car.trim || '',
      is_sold: Boolean(car.is_sold),
      description: car.description || '',
      photo_url: car.photo || '',
      url: car.url || ''
    });
    setIsModalOpen(true);
  };

  // Сохранение авто (Create / Update)
  const handleSaveCar = async (e) => {
    e.preventDefault();
    setSavingCar(true);
    try {
      if (modalMode === 'create') {
        await adminAPI.createCar(carFormData);
        notify('Объявление успешно создано в базе данных!');
      } else {
        await adminAPI.updateCar(editingCarId, carFormData);
        notify('Объявление успешно обновлено!');
      }
      setIsModalOpen(false);
      loadCars(carsPage);
      loadGeneralData();
    } catch (err) {
      notify(`Ошибка сохранения: ${err.message}`, true);
    } finally {
      setSavingCar(false);
    }
  };

  // Удаление авто
  const handleDeleteCar = async (carId, carTitle) => {
    if (!window.confirm(`Вы уверены, что хотите удалить автомобиль #${carId} (${carTitle})?`)) {
      return;
    }
    try {
      await adminAPI.deleteCar(carId);
      notify(`Объявление #${carId} успешно удалено!`);
      loadCars(carsPage);
      loadGeneralData();
    } catch (err) {
      notify(`Ошибка при удалении: ${err.message}`, true);
    }
  };

  // --- Опрос состояния парсера ---
  const fetchScraperStatus = async () => {
    try {
      const st = await adminAPI.getScraperStatus();
      setScraperState(st);
      return st;
    } catch (e) {
      return null;
    }
  };

  useEffect(() => {
    fetchScraperStatus();
    // Опрашиваем статус каждые 2.5 сек, если парсер активен
    pollIntervalRef.current = setInterval(async () => {
      const st = await fetchScraperStatus();
      if (st && !st.is_running && scraperState.is_running) {
        loadGeneralData();
        loadCars(1);
      }
    }, 2500);

    return () => {
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    };
  }, []);

  // Переключение марки в настройках парсера
  const toggleScraperBrand = (brand) => {
    setScraperBrands(prev =>
      prev.includes(brand) ? prev.filter(b => b !== brand) : [...prev, brand]
    );
  };

  // Запуск парсера
  const handleRunScraper = async () => {
    if (scraperBrands.length === 0) {
      notify('Выберите хотя бы одну марку для сбора данных!', true);
      return;
    }
    setScraperStarting(true);
    try {
      await adminAPI.runCustomScraper({
        source: scraperSource,
        brands: scraperBrands,
        region: scraperRegion,
        target_count: Number(scraperTarget),
        min_year: Number(scraperMinYear),
        model: scraperModel.trim() || undefined
      });
      notify('Сбор данных успешно запущен в фоновом режиме!');
      await fetchScraperStatus();
    } catch (err) {
      notify(`Ошибка запуска скрапера: ${err.message}`, true);
    } finally {
      setScraperStarting(false);
    }
  };

  // Запуск проверки актуальности существующих объявлений (цены, продан, 404)
  const handleUpdateScraper = async () => {
    setScraperStarting(true);
    try {
      await adminAPI.runUpdateScraper();
      notify('Проверка актуальности объявлений (цены, продан, 404) запущена в фоне!');
      await fetchScraperStatus();
    } catch (err) {
      notify(`Ошибка запуска обновления: ${err.message}`, true);
    } finally {
      setScraperStarting(false);
    }
  };

  // Остановка парсера
  const handleStopScraper = async () => {
    try {
      await adminAPI.stopScraper();
      notify('Команда на остановку парсера отправлена...');
      await fetchScraperStatus();
    } catch (err) {
      notify(`Ошибка: ${err.message}`, true);
    }
  };

  // Переключение роли пользователя
  const handleToggleRole = async (userId) => {
    try {
      const res = await adminAPI.toggleUserRole(userId);
      setUsersList(prev => prev.map(u => u.id === userId ? { ...u, role: res.new_role } : u));
      notify('Роль пользователя успешно обновлена!');
    } catch (err) {
      notify(`Ошибка обновления роли: ${err.message}`, true);
    }
  };

  if (loadingInitial) {
    return (
      <div className="py-24 text-center text-slate-400">
        <Loader2 className="w-8 h-8 animate-spin mx-auto mb-2 text-slate-500" />
        <p className="text-sm font-semibold">Загрузка панели администратора...</p>
      </div>
    );
  }

  const totalPages = Math.ceil(carsTotal / 12) || 1;

  return (
    <div className="space-y-6">
      
      {/* 1. Верхний заголовок и уведомления */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center space-x-2.5 mb-1">
            <h1 className="text-2xl font-black text-slate-900 uppercase tracking-tight">
              Панель управления системой
            </h1>
            <span className="bg-rose-600 text-white text-[11px] font-black uppercase px-2 py-0.5 rounded tracking-wider shadow-sm">
              Администратор
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Редактирование базы объявлений, настройка и мониторинг парсера, управление аккаунтами
          </p>
        </div>

        {/* Уведомления */}
        {message && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-3.5 py-2 rounded-lg font-bold flex items-center space-x-2 animate-fade-in shadow-sm">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            <span>{message}</span>
          </div>
        )}
        {errorMsg && (
          <div className="bg-rose-50 border border-rose-200 text-rose-800 text-xs px-3.5 py-2 rounded-lg font-bold flex items-center space-x-2 animate-fade-in shadow-sm">
            <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* 2. Навигационные вкладки */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 text-xs font-bold">
        <button
          onClick={() => setActiveTab('cars')}
          className={`flex items-center space-x-2 px-4 py-2.5 rounded-xl transition ${
            activeTab === 'cars'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Car className="w-4 h-4" />
          <span>Управление объявлениями (CRUD)</span>
          <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${
            activeTab === 'cars' ? 'bg-slate-700 text-amber-300' : 'bg-slate-100 text-slate-600'
          }`}>
            {carsTotal || stats.cars_count}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('scraper')}
          className={`flex items-center space-x-2 px-4 py-2.5 rounded-xl transition ${
            activeTab === 'scraper'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Network className="w-4 h-4" />
          <span>Запуск и мониторинг парсера</span>
          {scraperState.is_running && (
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('users')}
          className={`flex items-center space-x-2 px-4 py-2.5 rounded-xl transition ${
            activeTab === 'users'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Пользователи и роли ({usersList.length})</span>
        </button>
      </div>

      {/* ========================================================
          ВКЛАДКА 1: УПРАВЛЕНИЕ ОБЪЯВЛЕНИЯМИ (CRUD)
          ======================================================== */}
      {activeTab === 'cars' && (
        <div className="space-y-4">
          
          {/* Панель инструментов: Поиск, Фильтр марки, Кнопка добавления */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
            <form onSubmit={handleSearchSubmit} className="flex-1 flex items-center space-x-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Поиск по марке, модели, городу или ID..."
                  value={carsSearch}
                  onChange={(e) => setCarsSearch(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-9 pr-3 py-1.5 text-xs outline-none focus:border-slate-800 transition"
                />
              </div>
              <button
                type="submit"
                className="bg-slate-800 hover:bg-slate-900 text-white px-3.5 py-1.5 rounded-lg text-xs font-bold transition flex items-center space-x-1"
              >
                <span>Найти</span>
              </button>
            </form>

            <div className="flex items-center space-x-2">
              <select
                value={carsBrandFilter}
                onChange={(e) => {
                  setCarsBrandFilter(e.target.value);
                  setCarsPage(1);
                }}
                className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none"
              >
                <option value="">Все марки</option>
                {POPULAR_BRANDS.map(b => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>

              <button
                onClick={() => loadCars(carsPage)}
                className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 transition"
                title="Обновить список"
              >
                <RefreshCw className={`w-4 h-4 ${carsLoading ? 'animate-spin' : ''}`} />
              </button>

              <button
                onClick={handleOpenCreateModal}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-3.5 py-1.5 rounded-lg text-xs transition flex items-center space-x-1.5 shadow-sm"
              >
                <Plus className="w-4 h-4" />
                <span>Добавить авто</span>
              </button>
            </div>
          </div>

          {/* Таблица объявлений */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-600">
                <thead className="bg-slate-50 text-[11px] uppercase font-bold text-slate-400 border-b border-slate-100">
                  <tr>
                    <th className="py-3 px-4">Автомобиль</th>
                    <th className="py-3 px-4">Год</th>
                    <th className="py-3 px-4">Цена</th>
                    <th className="py-3 px-4">Пробег</th>
                    <th className="py-3 px-4">Двигатель / КПП</th>
                    <th className="py-3 px-4">Город</th>
                    <th className="py-3 px-4">Источник</th>
                    <th className="py-3 px-4 text-right">Действия</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {carsLoading ? (
                    <tr>
                      <td colSpan="8" className="py-12 text-center text-slate-400">
                        <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-slate-500" />
                        <span>Загрузка объявлений...</span>
                      </td>
                    </tr>
                  ) : carsList.length === 0 ? (
                    <tr>
                      <td colSpan="8" className="py-12 text-center text-slate-400">
                        Объявления не найдены. Попробуйте сбросить фильтры или запустите парсер!
                      </td>
                    </tr>
                  ) : (
                    carsList.map(c => (
                      <tr key={c.id} className="hover:bg-slate-50/80 transition group">
                        
                        {/* Название + Превью */}
                        <td className="py-3 px-4 flex items-center space-x-3">
                          <div className="w-12 h-9 rounded bg-slate-100 overflow-hidden flex-shrink-0 border border-slate-200">
                            {c.photo ? (
                              <img src={c.photo} alt={c.title} className="w-full h-full object-cover" />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-[10px] text-slate-400 font-bold">
                                Нет фото
                              </div>
                            )}
                          </div>
                          <div>
                            <div className="font-bold text-slate-900 group-hover:text-amber-600 transition flex items-center space-x-1.5">
                              <span>{c.brand} {c.model}</span>
                              {c.is_sold && (
                                <span className="bg-rose-100 text-rose-700 text-[9px] font-black uppercase px-1.5 py-0.2 rounded">
                                  Продан
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-400 flex items-center space-x-1.5">
                              <span>ID: #{c.id}</span>
                              {c.generation && <span>• {c.generation}</span>}
                              {c.photos_count > 0 && <span>• {c.photos_count} фото</span>}
                            </div>
                          </div>
                        </td>

                        {/* Год */}
                        <td className="py-3 px-4 font-bold text-slate-800">{c.year}</td>

                        {/* Цена */}
                        <td className="py-3 px-4 font-bold text-emerald-700">
                          {c.price ? `${c.price.toLocaleString('ru-RU')} ₽` : 'Договорная'}
                        </td>

                        {/* Пробег */}
                        <td className="py-3 px-4 text-slate-600">
                          {c.mileage ? `${c.mileage.toLocaleString('ru-RU')} км` : 'Новый'}
                        </td>

                        {/* Двигатель и КПП */}
                        <td className="py-3 px-4">
                          <div className="text-slate-800 font-semibold">
                            {c.engine_volume ? `${c.engine_volume} л` : ''} {c.engine_type || ''}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {c.transmission || 'автомат'}, {c.drive || 'передний'}
                          </div>
                        </td>

                        {/* Город */}
                        <td className="py-3 px-4 text-slate-600">{c.city}</td>

                        {/* Источник */}
                        <td className="py-3 px-4">
                          <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded text-[10px] font-bold uppercase">
                            {c.source || 'drom'}
                          </span>
                        </td>

                        {/* Кнопки действий */}
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end space-x-1.5">
                            <Link
                              to={`/car/${c.id}`}
                              target="_blank"
                              className="p-1.5 text-slate-400 hover:text-slate-800 rounded hover:bg-slate-100 transition"
                              title="Открыть карточку на сайте"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </Link>
                            <button
                              onClick={() => handleOpenEditModal(c)}
                              className="p-1.5 text-amber-600 hover:text-amber-800 rounded hover:bg-amber-50 transition"
                              title="Редактировать объявление"
                            >
                              <Edit className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDeleteCar(c.id, `${c.brand} ${c.model}`)}
                              className="p-1.5 text-rose-500 hover:text-rose-700 rounded hover:bg-rose-50 transition"
                              title="Удалить карточку"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>

                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Пагинация */}
            <div className="p-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <div>
                Всего объявлений: <span className="font-bold text-slate-900">{carsTotal}</span>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  disabled={carsPage <= 1}
                  onClick={() => setCarsPage(prev => Math.max(1, prev - 1))}
                  className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-40 hover:bg-slate-50 transition"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="font-bold text-slate-800">
                  {carsPage} из {totalPages}
                </span>
                <button
                  disabled={carsPage >= totalPages}
                  onClick={() => setCarsPage(prev => prev + 1)}
                  className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-40 hover:bg-slate-50 transition"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

        </div>
      )}

      {/* ========================================================
          ВКЛАДКА 2: ЗАПУСК И МОНИТОРИНГ ПАРСЕРА
          ======================================================== */}
      {activeTab === 'scraper' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          
          {/* Левая колонка: Настройка параметров парсера */}
          <div className="lg:col-span-5 bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-5">
            <div>
              <h2 className="text-sm font-bold text-slate-900 uppercase tracking-tight flex items-center space-x-2">
                <Network className="w-4 h-4 text-amber-500" />
                <span>Параметры фонового сбора данных</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Выберите площадку, марки, регион и критерии поиска
              </p>
            </div>

            {/* Выбор источника (площадки) */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1.5">
                Источник (площадка):
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setScraperSource('drom')}
                  className={`py-2 px-3 rounded-lg text-xs font-bold border transition ${
                    scraperSource === 'drom'
                      ? 'bg-slate-900 text-amber-400 border-slate-900 shadow-sm'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  Drom.ru
                </button>
                <button
                  type="button"
                  onClick={() => setScraperSource('autoru')}
                  className={`py-2 px-3 rounded-lg text-xs font-bold border transition ${
                    scraperSource === 'autoru'
                      ? 'bg-slate-900 text-rose-400 border-slate-900 shadow-sm'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  Auto.ru
                </button>
              </div>
              <p className="text-[10px] text-slate-400 mt-1">
                * Авито Авто временно недоступен для автоматического сбора (защита от ботов 429).
              </p>
            </div>

            {/* Выбор марок */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-bold text-slate-700 uppercase">Марки для сбора:</label>
                <div className="space-x-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setScraperBrands([...POPULAR_BRANDS])}
                    className="text-amber-600 hover:underline font-bold"
                  >
                    Все
                  </button>
                  <button
                    type="button"
                    onClick={() => setScraperBrands([])}
                    className="text-slate-400 hover:underline"
                  >
                    Сбросить
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {POPULAR_BRANDS.map(b => {
                  const isChecked = scraperBrands.includes(b);
                  return (
                    <button
                      key={b}
                      type="button"
                      onClick={() => toggleScraperBrand(b)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                        isChecked
                          ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {b}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Модель (опционально) */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Модель (опционально):
              </label>
              <input
                type="text"
                value={scraperModel}
                onChange={(e) => setScraperModel(e.target.value)}
                placeholder="Например: Camry, Vesta, Rio (или оставьте пустым для всех)"
                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs outline-none focus:border-slate-800 transition"
              />
            </div>

            {/* Регион */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Регион сбора объявлений:
              </label>
              <select
                value={scraperRegion}
                onChange={(e) => setScraperRegion(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800 outline-none"
              >
                {REGIONS.map(r => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>

            {/* Количество авто на марку и Год выпуска */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Лимит на марку:
                </label>
                <select
                  value={scraperTarget}
                  onChange={(e) => setScraperTarget(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-bold text-slate-800 outline-none"
                >
                  <option value={5}>5 авто (тест)</option>
                  <option value={10}>10 авто</option>
                  <option value={15}>15 авто (рекомендуется)</option>
                  <option value={25}>25 авто</option>
                  <option value={45}>45 авто (максимум)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Не старше года:
                </label>
                <input
                  type="number"
                  value={scraperMinYear}
                  onChange={(e) => setScraperMinYear(Number(e.target.value))}
                  min={2000}
                  max={2026}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-bold text-slate-800 outline-none"
                />
              </div>
            </div>

            {/* Кнопки запуска / обновления / остановки */}
            <div className="pt-2 space-y-2.5">
              {scraperState.is_running ? (
                <button
                  type="button"
                  onClick={handleStopScraper}
                  className="w-full bg-rose-600 hover:bg-rose-700 text-white font-bold py-2.5 rounded-lg text-xs transition flex items-center justify-center space-x-2 shadow-sm"
                >
                  <Square className="w-4 h-4 fill-white" />
                  <span>Остановить парсер</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleRunScraper}
                    disabled={scraperStarting || scraperBrands.length === 0}
                    className="w-full bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold py-2.5 rounded-lg text-xs transition flex items-center justify-center space-x-2 shadow-sm"
                  >
                    {scraperStarting ? (
                      <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                    ) : (
                      <Play className="w-4 h-4 text-amber-400 fill-amber-400" />
                    )}
                    <span>Собрать {scraperBrands.length * scraperTarget} новых авто</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleUpdateScraper}
                    disabled={scraperStarting}
                    className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold py-2.5 rounded-lg text-xs transition flex items-center justify-center space-x-2 shadow-sm"
                  >
                    <RefreshCw className={`w-4 h-4 ${scraperStarting ? 'animate-spin' : ''}`} />
                    <span>Обновить цены и статусы (проверка БД)</span>
                  </button>
                  <p className="text-[10px] text-slate-400 text-center">
                    Проверяет все авто в БД: обновляет цены, помечает проданные и удаляет 404.
                  </p>
                </>
              )}
            </div>

          </div>

          {/* Правая колонка: Статус и Живой терминал логов */}
          <div className="lg:col-span-7 bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col space-y-4">
            
            {/* Статус-бар */}
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center space-x-2">
                  <span className={`w-3 h-3 rounded-full ${
                    scraperState.is_running ? 'bg-emerald-500 animate-ping' : 'bg-slate-400'
                  }`}></span>
                  <span className="text-xs font-bold uppercase text-slate-800">
                    {scraperState.is_running
                      ? (scraperState.mode === 'update' ? 'Проверка актуальности базы...' : 'Сбор новых объявлений...')
                      : 'Парсер в режиме ожидания'}
                  </span>
                </div>
                <div className="text-xs font-black text-amber-600 flex items-center space-x-3">
                  {scraperState.mode === 'update' || (scraperState.updated_total > 0 || scraperState.deleted_total > 0 || scraperState.sold_total > 0) ? (
                    <span className="text-indigo-600">
                      Цен: {scraperState.updated_total || 0} • Продано: {scraperState.sold_total || 0} • 404: {scraperState.deleted_total || 0}
                    </span>
                  ) : (
                    <span>Сохранено новых: {scraperState.saved_total || 0}</span>
                  )}
                </div>
              </div>

              <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden mb-2">
                <div
                  className="bg-amber-500 h-full transition-all duration-500"
                  style={{
                    width: scraperState.target_count > 0
                      ? `${Math.min(100, Math.round((scraperState.saved_total / scraperState.target_count) * 100))}%`
                      : '0%'
                  }}
                ></div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>Прогресс: {scraperState.progress || 'Готов'}</span>
                {scraperState.current_brand && (
                  <span className="font-bold text-slate-800">Марка: {scraperState.current_brand}</span>
                )}
              </div>
            </div>

            {/* Терминал логов */}
            <div className="flex-1 flex flex-col bg-slate-950 text-slate-300 rounded-xl p-4 font-mono text-xs overflow-hidden border border-slate-800 shadow-inner">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800 mb-2">
                <div className="flex items-center space-x-2 text-slate-400 text-[11px]">
                  <Terminal className="w-3.5 h-3.5 text-amber-400" />
                  <span className="font-bold uppercase tracking-wider">Журнал событий парсера</span>
                </div>
                <button
                  onClick={fetchScraperStatus}
                  className="text-slate-400 hover:text-white transition text-[10px]"
                >
                  Обновить
                </button>
              </div>

              <div className="flex-1 overflow-y-auto space-y-1.5 max-h-[360px] pr-2 scrollbar-thin">
                {scraperState.logs && scraperState.logs.length > 0 ? (
                  scraperState.logs.map((l, idx) => (
                    <div key={idx} className="flex items-start space-x-2 text-[11px] leading-relaxed">
                      <span className="text-slate-500 select-none">[{l.time}]</span>
                      <span className={`${
                        l.message.includes('✓')
                          ? 'text-emerald-400 font-semibold'
                          : l.message.includes('Ошибка')
                          ? 'text-rose-400'
                          : l.message.includes('---')
                          ? 'text-amber-400 font-bold'
                          : 'text-slate-300'
                      }`}>
                        {l.message}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="text-slate-500 text-center py-10">
                    Логи пока пусты. Запустите сбор данных для вывода событий.
                  </div>
                )}
              </div>
            </div>

          </div>

        </div>
      )}

      {/* ========================================================
          ВКЛАДКА 3: ПОЛЬЗОВАТЕЛИ И РОЛИ
          ======================================================== */}
      {activeTab === 'users' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900 uppercase tracking-tight flex items-center space-x-2">
                <Users className="w-4 h-4 text-slate-400" />
                <span>Пользователи и права доступа</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">Управление ролями покупателей и администраторов</p>
            </div>
            <span className="text-xs text-slate-500 font-bold">Всего: {usersList.length}</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 text-[11px] uppercase font-bold text-slate-400 border-b border-slate-100">
                <tr>
                  <th className="py-3 px-5">ID</th>
                  <th className="py-3 px-5">Email пользователя</th>
                  <th className="py-3 px-5">Текущая роль</th>
                  <th className="py-3 px-5">Дата регистрации</th>
                  <th className="py-3 px-5">Статус</th>
                  <th className="py-3 px-5 text-right">Действие</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {usersList.map(u => (
                  <tr key={u.id} className="hover:bg-slate-50/60 transition">
                    <td className="py-3.5 px-5 font-bold text-slate-400">#{u.id}</td>
                    <td className="py-3.5 px-5 font-bold text-slate-900">{u.email}</td>
                    <td className="py-3.5 px-5">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        u.role === 'admin'
                          ? 'bg-rose-100 text-rose-800 border border-rose-200'
                          : 'bg-slate-100 text-slate-800 border border-slate-200'
                      }`}>
                        {u.role === 'admin' ? 'Администратор' : 'Покупатель'}
                      </span>
                    </td>
                    <td className="py-3.5 px-5 text-slate-500">{u.created_at || 'Сегодня'}</td>
                    <td className="py-3.5 px-5">
                      <span className="text-emerald-600 font-bold flex items-center space-x-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                        <span>Активен</span>
                      </span>
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      {u.id === 1 ? (
                        <span className="text-slate-400 text-xs font-bold">Главный админ</span>
                      ) : (
                        <button
                          onClick={() => handleToggleRole(u.id)}
                          className="text-indigo-600 hover:text-indigo-900 font-bold text-xs"
                        >
                          {u.role === 'admin' ? 'Сделать покупателем' : 'Сделать админом'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================
          МОДАЛЬНОЕ ОКНО СОЗДАНИЯ И РЕДАКТИРОВАНИЯ (CRUD MODAL)
          ======================================================== */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-2xl rounded-2xl shadow-xl border border-slate-200 overflow-hidden my-8 animate-fade-in">
            
            {/* Заголовок модалки */}
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div className="flex items-center space-x-2">
                <Car className="w-5 h-5 text-amber-500" />
                <h3 className="text-base font-bold text-slate-900 uppercase">
                  {modalMode === 'create' ? 'Добавление нового автомобиля' : `Редактирование авто #${editingCarId}`}
                </h3>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Форма */}
            <form onSubmit={handleSaveCar} className="p-6 space-y-4 text-xs">
              
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-bold text-slate-600 uppercase mb-1">Марка *</label>
                  <input
                    type="text"
                    required
                    value={carFormData.brand}
                    onChange={(e) => setCarFormData({ ...carFormData, brand: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-slate-800 transition"
                    placeholder="Toyota, Lada, Kia..."
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-600 uppercase mb-1">Модель *</label>
                  <input
                    type="text"
                    required
                    value={carFormData.model}
                    onChange={(e) => setCarFormData({ ...carFormData, model: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-slate-800 transition"
                    placeholder="Camry, Vesta, Rio..."
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-600 uppercase mb-1">Поколение</label>
                  <input
                    type="text"
                    value={carFormData.generation}
                    onChange={(e) => setCarFormData({ ...carFormData, generation: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-slate-800 transition"
                    placeholder="2 поколение..."
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-bold text-slate-600 uppercase mb-1">Год выпуска *</label>
                  <input
                    type="number"
                    required
                    min={1950}
                    max={2026}
                    value={carFormData.year}
                    onChange={(e) => setCarFormData({ ...carFormData, year: Number(e.target.value) })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-slate-800 transition"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-600 uppercase mb-1">Цена, ₽ *</label>
                  <input
                    type="number"
                    required
                    min={10000}
                    value={carFormData.price}
                    onChange={(e) => setCarFormData({ ...carFormData, price: Number(e.target.value) })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-slate-800 transition"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-600 uppercase mb-1">Пробег, км *</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={carFormData.mileage}
                    onChange={(e) => setCarFormData({ ...carFormData, mileage: Number(e.target.value) })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-slate-800 transition"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-bold text-slate-600 uppercase mb-1">Город</label>
                  <input
                    type="text"
                    value={carFormData.city}
                    onChange={(e) => setCarFormData({ ...carFormData, city: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-slate-800 transition"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-600 uppercase mb-1">Тип двигателя</label>
                  <select
                    value={carFormData.engine_type}
                    onChange={(e) => setCarFormData({ ...carFormData, engine_type: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 outline-none"
                  >
                    <option value="бензин">бензин</option>
                    <option value="дизель">дизель</option>
                    <option value="гибрид">гибрид</option>
                    <option value="электро">электро</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-600 uppercase mb-1">Объём двигателя, л</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="10"
                    value={carFormData.engine_volume}
                    onChange={(e) => setCarFormData({ ...carFormData, engine_volume: Number(e.target.value) })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-slate-800 transition"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-bold text-slate-600 uppercase mb-1">Коробка передач</label>
                  <select
                    value={carFormData.transmission}
                    onChange={(e) => setCarFormData({ ...carFormData, transmission: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 outline-none"
                  >
                    <option value="автомат">автомат</option>
                    <option value="механика">механика</option>
                    <option value="вариатор">вариатор</option>
                    <option value="робот">робот</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-600 uppercase mb-1">Привод</label>
                  <select
                    value={carFormData.drive}
                    onChange={(e) => setCarFormData({ ...carFormData, drive: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 outline-none"
                  >
                    <option value="передний">передний</option>
                    <option value="полный">полный</option>
                    <option value="задний">задний</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-600 uppercase mb-1">Мощность, л.с.</label>
                  <input
                    type="number"
                    value={carFormData.power_hp}
                    onChange={(e) => setCarFormData({ ...carFormData, power_hp: e.target.value ? Number(e.target.value) : '' })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-slate-800 transition"
                    placeholder="150"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block font-bold text-slate-600 uppercase mb-1">Цвет</label>
                  <input
                    type="text"
                    value={carFormData.color}
                    onChange={(e) => setCarFormData({ ...carFormData, color: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-slate-800 transition"
                    placeholder="черный"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-600 uppercase mb-1">Руль</label>
                  <select
                    value={carFormData.steering_wheel}
                    onChange={(e) => setCarFormData({ ...carFormData, steering_wheel: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 outline-none"
                  >
                    <option value="левый">левый</option>
                    <option value="правый">правый</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-600 uppercase mb-1">Владельцев</label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={carFormData.owners_count}
                    onChange={(e) => setCarFormData({ ...carFormData, owners_count: e.target.value ? Number(e.target.value) : '' })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-slate-800 transition"
                    placeholder="1"
                  />
                </div>

                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center space-x-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={carFormData.is_sold}
                      onChange={(e) => setCarFormData({ ...carFormData, is_sold: e.target.checked })}
                      className="w-4 h-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                    />
                    <span className="font-bold text-rose-600 uppercase text-[11px]">Продан</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-600 uppercase mb-1">Комплектация</label>
                <input
                  type="text"
                  value={carFormData.trim}
                  onChange={(e) => setCarFormData({ ...carFormData, trim: e.target.value })}
                  placeholder="Например: 2.0 TSI DSG 4Motion Sportline"
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-slate-800 transition"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-600 uppercase mb-1">Ссылка на фото (URL)</label>
                <input
                  type="text"
                  value={carFormData.photo_url}
                  onChange={(e) => setCarFormData({ ...carFormData, photo_url: e.target.value })}
                  placeholder="https://.../photo.jpg"
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 outline-none focus:border-slate-800 transition"
                />
                {carFormData.photo_url && (
                  <div className="mt-2 w-24 h-16 rounded overflow-hidden border border-slate-200">
                    <img src={carFormData.photo_url} alt="Превью" className="w-full h-full object-cover" />
                  </div>
                )}
              </div>

              <div>
                <label className="block font-bold text-slate-600 uppercase mb-1">Описание автомобиля</label>
                <textarea
                  rows={3}
                  value={carFormData.description}
                  onChange={(e) => setCarFormData({ ...carFormData, description: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-3 outline-none focus:border-slate-800 transition"
                  placeholder="Техническое состояние, комплектация, история обслуживания..."
                ></textarea>
              </div>

              {/* Кнопки */}
              <div className="pt-3 border-t border-slate-100 flex items-center justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-bold hover:bg-slate-50 transition"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  disabled={savingCar}
                  className="bg-slate-900 hover:bg-slate-800 text-white font-bold px-5 py-2 rounded-lg transition shadow-sm flex items-center space-x-1.5"
                >
                  {savingCar ? (
                    <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  )}
                  <span>{modalMode === 'create' ? 'Создать карточку' : 'Сохранить изменения'}</span>
                </button>
              </div>

            </form>

          </div>
        </div>
      )}

    </div>
  );
}
