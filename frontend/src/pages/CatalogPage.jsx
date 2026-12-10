import React, { useState, useEffect, useMemo, useRef } from 'react';
import { carsAPI, searchHistoryAPI } from '../api/client';
import { useAuth } from '../context/AuthContext';
import CarCard from '../components/CarCard';
import { Search, RotateCcw, Loader2, MapPin, ChevronDown, Check } from 'lucide-react';

// Заготовки годов от 2026 до 1950
const YEARS_PRESETS = [];
for (let y = 2026; y >= 1950; y--) {
  YEARS_PRESETS.push(y);
}

// Заготовки пробега
const MILEAGE_PRESETS = [10000, 25000, 50000, 100000, 150000, 200000, 300000];

// Опции сортировки в точности по стилю Дрома (без бейджей цен)
const SORT_OPTIONS = [
  { id: 'newest', label: 'по актуальности', buttonLabel: 'Сначала по актуальности' },
  { id: 'price_asc', label: 'с низкой ценой', buttonLabel: 'С низкой ценой' },
  { id: 'price_desc', label: 'с высокой ценой', buttonLabel: 'С высокой ценой' },
  { id: 'year_desc', label: 'свежий год выпуска', buttonLabel: 'Свежий год выпуска' },
  { id: 'year_asc', label: 'старый год выпуска', buttonLabel: 'Старый год выпуска' },
  { id: 'mileage_asc', label: 'с маленьким пробегом', buttonLabel: 'С маленьким пробегом' },
  { id: 'engine_vol_desc', label: 'с большим объемом двигателя', buttonLabel: 'С большим объемом двигателя' },
];

// Регионы в шапке фильтра (как на Дроме)
const REGION_CHIPS = [
  { id: 'all', label: 'Все регионы', value: 'Все регионы' },
  { id: 'nso', label: 'Новосибирская область', value: 'Новосибирская область' },
  { id: 'nsk', label: 'Новосибирск', value: 'Новосибирск' },
  { id: '100km', label: '+100 км', value: 'Новосибирская область' },
  { id: '200km', label: '+200 км', value: 'Новосибирская область' },
  { id: '500km', label: '+500 км', value: 'Все регионы' },
  { id: '1000km', label: '+1000 км', value: 'Все регионы' },
  { id: 'other', label: 'Другой город', value: 'other' },
];

export default function CatalogPage() {
  const { user } = useAuth();

  const [cars, setCars] = useState([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);
  const [randomSeed, setRandomSeed] = useState(() => String(Math.floor(Math.random() * 10000000)));
  const loadMoreRef = useRef(null);

  // История поиска пользователя (кэш + бэкенд)
  const [searchHistory, setSearchHistory] = useState([]);

  // Выпадающий список сортировки (как на скрине)
  const [sortOpen, setSortOpen] = useState(false);
  const sortRef = useRef(null);

  // Динамические опции из базы данных
  const [filterOptions, setFilterOptions] = useState({
    brands: [],
    models_by_brand: {},
    all_models: [],
    generations_by_model: {},
    engine_types: ['бензин', 'дизель', 'гибрид', 'электро'],
    transmissions: ['автомат', 'механика', 'вариатор', 'робот'],
    drives: ['передний', 'полный', 'задний'],
    cities: ['Новосибирск'],
    regions: ['Новосибирская область'],
    stats: {}
  });

  // Верхние табы: 'all' | 'used' | 'new'
  const [conditionTab, setConditionTab] = useState('all');

  // Выбранный регион
  const [activeRegion, setActiveRegion] = useState(() => user?.default_region || 'Новосибирская область');
  const [customCityModal, setCustomCityModal] = useState(false);
  const [customCityInput, setCustomCityInput] = useState('');

  // Состояние фильтров
  const [filters, setFilters] = useState({
    brand: '',
    model: '',
    generation: '',
    price_from: '',
    price_to: '',
    year_from: '',
    year_to: '',
    mileage_from: '',
    mileage_to: '',
    engine_type: '',
    transmission: '',
    drive: '',
    only_unsold: false,
    sort: 'newest'
  });

  // Ключ кэша для истории запросов
  const cacheKey = user ? `search_history_${user.id}` : 'search_history_guest';

  // Загрузка истории поисковых запросов
  useEffect(() => {
    // 1. Читаем из локального кэша для мгновенного отображения
    const cached = localStorage.getItem(cacheKey);
    if (cached) {
      try {
        setSearchHistory(JSON.parse(cached));
      } catch (e) {}
    }

    // 2. Если авторизован, синхронизируем с базой
    if (user) {
      searchHistoryAPI.getHistory()
        .then(items => {
          if (items && items.length > 0) {
            setSearchHistory(items);
            localStorage.setItem(cacheKey, JSON.stringify(items));
          }
        })
        .catch(err => console.error('Ошибка загрузки истории с сервера:', err));
    }
  }, [user, cacheKey]);

  // Закрытие выпадающего списка сортировки при клике вне его
  useEffect(() => {
    function handleClickOutside(event) {
      if (sortRef.current && !sortRef.current.contains(event.target)) {
        setSortOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Загружаем фильтры из базы
  useEffect(() => {
    async function loadFilterOptions() {
      try {
        const data = await carsAPI.getFilters();
        setFilterOptions(data);
      } catch (e) {
        console.error('Ошибка загрузки фильтров:', e);
      }
    }
    loadFilterOptions();
  }, []);

  // Доступные модели: если выбрана марка, берем ТОЛЬКО модели этой марки
  const availableModels = useMemo(() => {
    if (!filters.brand || filters.brand === 'Все марки') {
      return filterOptions.all_models || [];
    }
    const brandKey = Object.keys(filterOptions.models_by_brand || {}).find(
      b => b.toLowerCase() === filters.brand.toLowerCase()
    );
    return brandKey ? filterOptions.models_by_brand[brandKey] : [];
  }, [filters.brand, filterOptions]);

  // Доступные поколения: если выбрана модель, берем поколения этой модели
  const availableGenerations = useMemo(() => {
    if (!filters.model || filters.model === 'Все модели') {
      return [];
    }
    const gensMap = filterOptions.generations_by_model || {};
    const matched = [];
    Object.entries(gensMap).forEach(([key, list]) => {
      const [bName, mName] = key.split('::');
      const brandMatch = !filters.brand || bName.toLowerCase() === filters.brand.toLowerCase();
      const modelMatch = mName.toLowerCase() === filters.model.toLowerCase();
      if (brandMatch && modelMatch) {
        list.forEach(item => matched.push(item));
      }
    });
    return matched;
  }, [filters.brand, filters.model, filterOptions]);

  const hasActiveFilters = (f, cond) => {
    return Boolean(
      f.brand || f.model || f.generation ||
      f.price_from || f.price_to ||
      f.year_from || f.year_to ||
      f.mileage_from || f.mileage_to ||
      f.engine_type || f.transmission || f.drive ||
      f.only_unsold || cond !== 'all'
    );
  };

  // Загрузка объявлений (с поддержкой бесконечной прокрутки append=true)
  const fetchCars = async (
    currentPage = 1,
    currentFilters = filters,
    currentRegion = activeRegion,
    currentCondition = conditionTab,
    append = false,
    seedOverride = randomSeed
  ) => {
    if (append) {
      setLoadingMore(true);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const useRandomSeed = (!currentFilters.sort || currentFilters.sort === 'newest') && !hasActiveFilters(currentFilters, currentCondition);
      const queryParams = {
        page: currentPage,
        limit: 12,
        ...currentFilters,
        only_unsold: currentFilters.only_unsold ? 'true' : undefined,
        region: currentRegion !== 'Все регионы' ? currentRegion : undefined,
        condition: currentCondition !== 'all' ? currentCondition : undefined,
        seed: useRandomSeed ? seedOverride : undefined
      };

      const data = await carsAPI.getCars(queryParams);
      const incoming = data.items || [];
      if (append) {
        setCars(prev => {
          const existingIds = new Set(prev.map(x => x.id));
          return [...prev, ...incoming.filter(x => !existingIds.has(x.id))];
        });
      } else {
        setCars(incoming);
      }
      setTotal(data.total || 0);
      setPages(data.pages || 1);
      setPage(data.page || 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    fetchCars(1, filters, activeRegion, conditionTab, false);
  }, [conditionTab, activeRegion, filters.sort]);

  // Бесконечная подгрузка при прокрутке вниз
  useEffect(() => {
    const el = loadMoreRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !loading && !loadingMore && page < pages) {
          fetchCars(page + 1, filters, activeRegion, conditionTab, true);
        }
      },
      { rootMargin: '250px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [loading, loadingMore, page, pages, filters, activeRegion, conditionTab, randomSeed]);

  const handleInputChange = (field, value) => {
    setFilters(prev => {
      const updated = { ...prev, [field]: value };
      if (field === 'brand' && prev.brand !== value) {
        updated.model = '';
        updated.generation = '';
      }
      if (field === 'model' && prev.model !== value) {
        updated.generation = '';
      }
      return updated;
    });
  };

  // Сохранение поискового запроса в историю (кэш + бэкенд)
  const saveSearchToHistory = (currentFilters, region, condition) => {
    const hasMeaningfulFilter =
      Boolean(currentFilters.brand) ||
      Boolean(currentFilters.model) ||
      Boolean(currentFilters.price_from) ||
      Boolean(currentFilters.price_to) ||
      Boolean(currentFilters.year_from) ||
      Boolean(currentFilters.year_to) ||
      Boolean(currentFilters.mileage_to) ||
      Boolean(currentFilters.engine_type) ||
      Boolean(currentFilters.transmission) ||
      Boolean(currentFilters.drive) ||
      condition !== 'all';

    if (!hasMeaningfulFilter) return;

    // Генерируем краткое красивое название плашки (как на скрине Drom)
    const parts = [];
    if (currentFilters.brand && currentFilters.brand !== 'Все марки') parts.push(currentFilters.brand);
    if (currentFilters.model && currentFilters.model !== 'Все модели') parts.push(currentFilters.model);
    if (condition === 'used') parts.push('с пробегом');
    if (condition === 'new') parts.push('новые');
    if (currentFilters.year_from && currentFilters.year_to) parts.push(`${currentFilters.year_from}-${currentFilters.year_to}`);
    else if (currentFilters.year_from) parts.push(`от ${currentFilters.year_from}`);
    else if (currentFilters.year_to) parts.push(`до ${currentFilters.year_to}`);
    if (currentFilters.price_to) parts.push(`до ${Number(currentFilters.price_to).toLocaleString('ru-RU')} ₽`);
    if (currentFilters.engine_type && currentFilters.engine_type !== 'Все типы') parts.push(currentFilters.engine_type);

    const queryText = parts.length > 0 ? parts.join(', ') : 'Все авто';
    const filterSnapshot = {
      ...currentFilters,
      region,
      condition
    };

    const newEntry = {
      id: Date.now(),
      query_text: queryText,
      filters: filterSnapshot
    };

    setSearchHistory(prev => {
      const filtered = prev.filter(p => p.query_text !== queryText);
      const updated = [newEntry, ...filtered].slice(0, 8);
      localStorage.setItem(cacheKey, JSON.stringify(updated));
      return updated;
    });

    if (user) {
      searchHistoryAPI.saveHistory(filterSnapshot, queryText).catch(e => {
        console.error('Ошибка сохранения запроса на сервере:', e);
      });
    }
  };

  const handleSearch = (e) => {
    if (e) e.preventDefault();
    fetchCars(1, filters, activeRegion, conditionTab);
    saveSearchToHistory(filters, activeRegion, conditionTab);
  };

  // Применение сохраненного запроса из истории по клику на кнопку
  const applyHistoryItem = (item) => {
    const saved = item.filters || {};
    const newFilters = {
      brand: saved.brand || '',
      model: saved.model || '',
      generation: saved.generation || '',
      price_from: saved.price_from || '',
      price_to: saved.price_to || '',
      year_from: saved.year_from || '',
      year_to: saved.year_to || '',
      mileage_from: saved.mileage_from || '',
      mileage_to: saved.mileage_to || '',
      engine_type: saved.engine_type || '',
      transmission: saved.transmission || '',
      drive: saved.drive || '',
      only_unsold: Boolean(saved.only_unsold),
      sort: saved.sort || filters.sort || 'newest'
    };
    const newRegion = saved.region || 'Новосибирская область';
    const newCondition = saved.condition || 'all';

    setFilters(newFilters);
    setActiveRegion(newRegion);
    setConditionTab(newCondition);

    fetchCars(1, newFilters, newRegion, newCondition);
  };

  // Очистка истории
  const handleClearHistory = () => {
    setSearchHistory([]);
    localStorage.removeItem(cacheKey);
    if (user) {
      searchHistoryAPI.clearHistory().catch(() => {});
    }
  };

  const handleReset = () => {
    const emptyFilters = {
      brand: '',
      model: '',
      generation: '',
      price_from: '',
      price_to: '',
      year_from: '',
      year_to: '',
      mileage_from: '',
      mileage_to: '',
      engine_type: '',
      transmission: '',
      drive: '',
      only_unsold: false,
      sort: 'newest'
    };
    const nextSeed = String(Math.floor(Math.random() * 10000000));
    const defRegion = user?.default_region || 'Новосибирская область';
    setRandomSeed(nextSeed);
    setFilters(emptyFilters);
    setActiveRegion(defRegion);
    setConditionTab('all');
    fetchCars(1, emptyFilters, defRegion, 'all', false, nextSeed);
  };

  const handleRegionClick = (chip) => {
    if (chip.id === 'other') {
      setCustomCityModal(true);
      return;
    }
    setActiveRegion(chip.value);
  };

  const applyCustomCity = (e) => {
    e.preventDefault();
    if (customCityInput.trim()) {
      setActiveRegion(customCityInput.trim());
      setCustomCityModal(false);
      setCustomCityInput('');
    }
  };

  const currentSortObj = SORT_OPTIONS.find(o => o.id === filters.sort) || SORT_OPTIONS[0];

  return (
    <div className="space-y-5">
      
      {/* 1. Блок регионов в стиле Drom.ru */}
      <div className="flex flex-wrap items-center gap-1.5 pt-1">
        {REGION_CHIPS.map(chip => {
          const isActive = activeRegion === chip.value;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => handleRegionClick(chip)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all duration-150 ${
                isActive
                  ? 'bg-amber-400 text-slate-950 shadow-sm font-bold ring-2 ring-amber-300'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
              }`}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      {/* Модалка ввода другого города */}
      {customCityModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="bg-slate-900 border border-slate-700 p-6 rounded-2xl w-full max-w-sm shadow-2xl">
            <h3 className="text-white font-bold text-base mb-2">Укажите город или регион</h3>
            <p className="text-slate-400 text-xs mb-4">Например: Бердск, Искитим, Омск или Новосибирск</p>
            <form onSubmit={applyCustomCity} className="space-y-4">
              <input
                type="text"
                autoFocus
                placeholder="Название города..."
                value={customCityInput}
                onChange={(e) => setCustomCityInput(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-amber-400"
              />
              <div className="flex gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setCustomCityModal(false)}
                  className="px-3 py-1.5 rounded-lg text-slate-300 hover:bg-slate-800 text-xs font-medium"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-amber-400 text-slate-950 rounded-lg text-xs font-bold hover:bg-amber-300"
                >
                  Применить
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 2. Основная карточка поискового фильтра */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 md:p-6 shadow-xl text-white space-y-4">
        
        {/* Табы состояния: Все / С пробегом / Новые */}
        <div className="flex items-center gap-6 border-b border-slate-800 pb-3 text-sm font-bold">
          <button
            type="button"
            onClick={() => setConditionTab('all')}
            className={`relative pb-3 transition-colors ${
              conditionTab === 'all'
                ? 'text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Все
            {conditionTab === 'all' && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-white rounded-full" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setConditionTab('used')}
            className={`relative pb-3 transition-colors ${
              conditionTab === 'used'
                ? 'text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            С пробегом
            {conditionTab === 'used' && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-white rounded-full" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setConditionTab('new')}
            className={`relative pb-3 transition-colors ${
              conditionTab === 'new'
                ? 'text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Новые
            {conditionTab === 'new' && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-white rounded-full" />
            )}
          </button>

          {/* Индикатор выбранного региона */}
          <div className="ml-auto hidden md:flex items-center text-xs text-slate-400 gap-1.5 font-normal">
            <MapPin className="w-3.5 h-3.5 text-amber-400" />
            <span>Регион:</span>
            <span className="text-amber-400 font-semibold">{activeRegion}</span>
          </div>
        </div>

        {/* Форма фильтров */}
        <form onSubmit={handleSearch} className="space-y-3.5 text-xs">
          
          {/* СТРОКА 1: Марка, Модель, Поколение, Топливо */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            
            {/* Марка */}
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Марка</label>
              <div className="relative">
                <select
                  value={filters.brand}
                  onChange={(e) => handleInputChange('brand', e.target.value)}
                  className="w-full bg-slate-800/90 border border-slate-700/80 rounded-xl px-3.5 py-2.5 text-white appearance-none focus:outline-none focus:ring-2 focus:ring-amber-400 cursor-pointer font-medium text-sm pr-9"
                >
                  <option value="">Все марки</option>
                  {(filterOptions.brands || []).map(b => (
                    <option key={b.id} value={b.name} className="bg-slate-900 text-white">
                      {b.name} ({b.count})
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-3 pointer-events-none" />
              </div>
            </div>

            {/* Модель (Динамическая: фильтруется по выбранной марке) */}
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Модель</label>
              <div className="relative">
                <select
                  value={filters.model}
                  onChange={(e) => handleInputChange('model', e.target.value)}
                  disabled={filters.brand && availableModels.length === 0}
                  className="w-full bg-slate-800/90 border border-slate-700/80 rounded-xl px-3.5 py-2.5 text-white appearance-none focus:outline-none focus:ring-2 focus:ring-amber-400 cursor-pointer font-medium text-sm pr-9 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <option value="">
                    {filters.brand ? 'Все модели' : 'Все модели (или выберите марку)'}
                  </option>
                  {availableModels.map(m => (
                    <option key={m.id} value={m.name} className="bg-slate-900 text-white">
                      {m.name} {m.count ? `(${m.count})` : ''}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-3 pointer-events-none" />
              </div>
            </div>

            {/* Поколение (Динамическое: фильтруется по выбранной модели) */}
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Поколение</label>
              <div className="relative">
                <select
                  value={filters.generation}
                  onChange={(e) => handleInputChange('generation', e.target.value)}
                  disabled={!filters.model || availableGenerations.length === 0}
                  className="w-full bg-slate-800/90 border border-slate-700/80 rounded-xl px-3.5 py-2.5 text-white appearance-none focus:outline-none focus:ring-2 focus:ring-amber-400 cursor-pointer font-medium text-sm pr-9 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <option value="">
                    {filters.model ? 'Все поколения' : 'Выберите модель'}
                  </option>
                  {availableGenerations.map(g => (
                    <option key={g.id} value={g.name} className="bg-slate-900 text-white">
                      {g.name} {g.count ? `(${g.count})` : ''}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-3 pointer-events-none" />
              </div>
            </div>

            {/* Топливо (Тип двигателя) */}
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Двигатель / Топливо</label>
              <div className="relative">
                <select
                  value={filters.engine_type}
                  onChange={(e) => handleInputChange('engine_type', e.target.value)}
                  className="w-full bg-slate-800/90 border border-slate-700/80 rounded-xl px-3.5 py-2.5 text-white appearance-none focus:outline-none focus:ring-2 focus:ring-amber-400 cursor-pointer font-medium text-sm pr-9"
                >
                  <option value="">Все типы</option>
                  {(filterOptions.engine_types || []).map(et => (
                    <option key={et} value={et} className="bg-slate-900 text-white">
                      {et.charAt(0).toUpperCase() + et.slice(1)}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-3 pointer-events-none" />
              </div>
            </div>

          </div>

          {/* СТРОКА 2: Цена, Год выпуска, Пробег */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
            
            {/* Цена: от и до (ручной ввод) */}
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Цена, ₽</label>
              <div className="grid grid-cols-2 bg-slate-800/90 border border-slate-700/80 rounded-xl overflow-hidden divide-x divide-slate-700/80">
                <input
                  type="number"
                  placeholder="от"
                  value={filters.price_from}
                  onChange={(e) => handleInputChange('price_from', e.target.value)}
                  className="w-full bg-transparent px-3 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:bg-slate-800 text-sm"
                />
                <input
                  type="number"
                  placeholder="до"
                  value={filters.price_to}
                  onChange={(e) => handleInputChange('price_to', e.target.value)}
                  className="w-full bg-transparent px-3 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:bg-slate-800 text-sm"
                />
              </div>
            </div>

            {/* Год выпуска: от и до (заготовки с 1950 по 2026 + ручной ввод с datalist) */}
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Год выпуска</label>
              <div className="grid grid-cols-2 bg-slate-800/90 border border-slate-700/80 rounded-xl overflow-hidden divide-x divide-slate-700/80">
                <input
                  list="years-from-list"
                  type="number"
                  placeholder="Год от"
                  value={filters.year_from}
                  onChange={(e) => handleInputChange('year_from', e.target.value)}
                  className="w-full bg-transparent px-3 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:bg-slate-800 text-sm"
                />
                <datalist id="years-from-list">
                  {YEARS_PRESETS.map(y => (
                    <option key={`yf-${y}`} value={y} />
                  ))}
                </datalist>

                <input
                  list="years-to-list"
                  type="number"
                  placeholder="до"
                  value={filters.year_to}
                  onChange={(e) => handleInputChange('year_to', e.target.value)}
                  className="w-full bg-transparent px-3 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:bg-slate-800 text-sm"
                />
                <datalist id="years-to-list">
                  {YEARS_PRESETS.map(y => (
                    <option key={`yt-${y}`} value={y} />
                  ))}
                </datalist>
              </div>
            </div>

            {/* Пробег: до, км (заготовки 10k, 25k, 50k, 100k, 150k, 200k + ручной ввод с datalist) */}
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Пробег до, км</label>
              <div className="relative">
                <input
                  list="mileage-presets-list"
                  type="number"
                  placeholder="Например, 100000"
                  value={filters.mileage_to}
                  onChange={(e) => handleInputChange('mileage_to', e.target.value)}
                  className="w-full bg-slate-800/90 border border-slate-700/80 rounded-xl px-3.5 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400 text-sm"
                />
                <datalist id="mileage-presets-list">
                  {MILEAGE_PRESETS.map(m => (
                    <option key={m} value={m} label={`${m.toLocaleString('ru-RU')} км`} />
                  ))}
                </datalist>
              </div>
            </div>

          </div>

          {/* СТРОКА 3: КПП и Привод */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            
            {/* КПП */}
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Коробка передач (КПП)</label>
              <div className="relative">
                <select
                  value={filters.transmission}
                  onChange={(e) => handleInputChange('transmission', e.target.value)}
                  className="w-full bg-slate-800/90 border border-slate-700/80 rounded-xl px-3.5 py-2.5 text-white appearance-none focus:outline-none focus:ring-2 focus:ring-amber-400 cursor-pointer font-medium text-sm pr-9"
                >
                  <option value="">Любая КПП</option>
                  {(filterOptions.transmissions || []).map(tr => (
                    <option key={tr} value={tr} className="bg-slate-900 text-white">
                      {tr.charAt(0).toUpperCase() + tr.slice(1)}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-3 pointer-events-none" />
              </div>
            </div>

            {/* Привод */}
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Привод</label>
              <div className="relative">
                <select
                  value={filters.drive}
                  onChange={(e) => handleInputChange('drive', e.target.value)}
                  className="w-full bg-slate-800/90 border border-slate-700/80 rounded-xl px-3.5 py-2.5 text-white appearance-none focus:outline-none focus:ring-2 focus:ring-amber-400 cursor-pointer font-medium text-sm pr-9"
                >
                  <option value="">Любой привод</option>
                  {(filterOptions.drives || []).map(dr => (
                    <option key={dr} value={dr} className="bg-slate-900 text-white">
                      {dr.charAt(0).toUpperCase() + dr.slice(1)}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-3 pointer-events-none" />
              </div>
            </div>

          </div>

          {/* НИЖНЯЯ ПАНЕЛЬ ДЕЙСТВИЙ */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-slate-800/80">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 text-slate-400 hover:text-white transition-colors text-xs font-semibold px-2 py-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>✕ Сбросить все</span>
              </button>

              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={filters.only_unsold}
                  onChange={(e) => handleInputChange('only_unsold', e.target.checked)}
                  className="w-4 h-4 rounded bg-slate-800 border-slate-600 text-amber-400 focus:ring-amber-400 cursor-pointer"
                />
                <span>Непроданные</span>
              </label>
            </div>

            <button
              type="submit"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black px-7 py-3 rounded-xl transition-all shadow-lg shadow-amber-400/10 active:scale-[0.98] text-sm"
            >
              <Search className="w-4 h-4 stroke-[2.5]" />
              <span>Показать {total > 0 ? `(${total.toLocaleString('ru-RU')} объявлений)` : ''}</span>
            </button>
          </div>

        </form>
      </div>

      {/* 3. БЛОК ИСТОРИИ ЗАПРОСОВ ПОЛЬЗОВАТЕЛЯ (В ТОЧНОСТИ КАК НА СКРИНЕ DROM) */}
      {searchHistory.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 pt-0.5 no-scrollbar">
          {searchHistory.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => applyHistoryItem(item)}
              className="inline-flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800/90 hover:border-slate-700 px-4 py-2 rounded-full text-xs font-medium transition cursor-pointer shadow-sm whitespace-nowrap active:scale-[0.98] group"
              title="Применить этот сохранённый поиск"
            >
              <Search className="w-3.5 h-3.5 text-slate-400 group-hover:text-amber-400 transition-colors" />
              <span>{item.query_text}</span>
            </button>
          ))}
          <button
            type="button"
            onClick={handleClearHistory}
            className="text-slate-400 hover:text-slate-600 text-xs px-2 py-1 transition whitespace-nowrap font-medium"
            title="Очистить историю поиска"
          >
            Очистить
          </button>
        </div>
      )}

      {/* 4. Заголовок секции результатов и ВЫПАДАЮЩИЙ СПИСОК СОРТИРОВКИ */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
        <div>
          <h2 className="text-xl font-black text-slate-900 tracking-tight">
            Найдено объявлений: <span className="text-amber-600">{total}</span>
          </h2>
          {filters.brand && (
            <p className="text-xs text-slate-500 mt-0.5">
              Фильтр по марке: <span className="font-semibold text-slate-700">{filters.brand}</span>
              {filters.model && <> / модель: <span className="font-semibold text-slate-700">{filters.model}</span></>}
            </p>
          )}
        </div>

        {/* Интерактивный выпадающий список сортировки со скриншота */}
        <div className="relative" ref={sortRef}>
          <button
            type="button"
            onClick={() => setSortOpen(!sortOpen)}
            className="bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 rounded-full text-xs font-medium inline-flex items-center gap-2 border border-slate-700/80 transition shadow-sm"
          >
            <span>{currentSortObj.buttonLabel}</span>
            <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${sortOpen ? 'rotate-180' : ''}`} />
          </button>

          {sortOpen && (
            <div className="absolute right-0 top-full mt-2 w-64 bg-slate-900 border border-slate-800 text-white rounded-2xl p-2 shadow-2xl z-40 space-y-0.5">
              {SORT_OPTIONS.map(opt => {
                const isSelected = filters.sort === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      handleInputChange('sort', opt.id);
                      setSortOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-center gap-2 transition ${
                      isSelected
                        ? 'bg-slate-800 text-white font-bold'
                        : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
                    }`}
                  >
                    <span className="w-4 flex items-center justify-center">
                      {isSelected && <Check className="w-3.5 h-3.5 text-white stroke-[2.5]" />}
                    </span>
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 5. Вывод объявлений или состояния загрузки */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 text-slate-400 space-y-3">
          <Loader2 className="w-9 h-9 animate-spin text-amber-500" />
          <p className="text-sm font-semibold text-slate-600">Загрузка актуальных предложений...</p>
        </div>
      ) : error ? (
        <div className="bg-red-50 border border-red-200 p-5 rounded-xl text-red-700 text-sm">
          Ошибка при загрузке: {error}
        </div>
      ) : cars.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center max-w-md mx-auto space-y-3 shadow-sm">
          <div className="w-12 h-12 bg-amber-50 text-amber-600 rounded-full flex items-center justify-center mx-auto">
            <Search className="w-6 h-6" />
          </div>
          <h3 className="text-slate-900 font-bold text-base">По вашему запросу ничего не найдено</h3>
          <p className="text-slate-500 text-xs">
            Попробуйте смягчить параметры поиска, изменить марку, регион или сбросить фильтры.
          </p>
          <button
            type="button"
            onClick={handleReset}
            className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold transition-colors"
          >
            Сбросить фильтры
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {cars.map(car => (
            <CarCard key={car.id} car={car} />
          ))}
        </div>
      )}

      {/* 6. Триггер бесконечной подгрузки (Infinite Scroll) */}
      {!loading && cars.length > 0 && (
        <div ref={loadMoreRef} className="py-8 flex flex-col items-center justify-center text-xs text-slate-400">
          {loadingMore ? (
            <div className="flex items-center space-x-2 text-slate-600 font-semibold">
              <Loader2 className="w-5 h-5 animate-spin text-amber-500" />
              <span>Подгружаем ещё объявления...</span>
            </div>
          ) : page < pages ? (
            <button
              type="button"
              onClick={() => fetchCars(page + 1, filters, activeRegion, conditionTab, true)}
              className="px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold shadow-sm transition"
            >
              Загрузить ещё ({cars.length} из {total.toLocaleString('ru-RU')})
            </button>
          ) : (
            <span className="text-slate-400 font-medium">
              Показаны все {total.toLocaleString('ru-RU')} объявлений
            </span>
          )}
        </div>
      )}

    </div>
  );
}
