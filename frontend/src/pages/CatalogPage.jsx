import React, { useState, useEffect } from 'react';
import { carsAPI } from '../api/client';
import CarCard from '../components/CarCard';
import { Search, RotateCcw, Loader2 } from 'lucide-react';

export default function CatalogPage() {
  const [cars, setCars] = useState([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [avgPrice, setAvgPrice] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Состояние фильтров
  const [filters, setFilters] = useState({
    brand: '',
    model: '',
    year_from: '',
    year_to: '',
    price_to: '',
    mileage_to: '',
    region: ''
  });

  const fetchCars = async (currentPage = 1, currentFilters = filters) => {
    setLoading(true);
    setError(null);
    try {
      const data = await carsAPI.getCars({
        page: currentPage,
        limit: 9,
        ...currentFilters
      });
      setCars(data.items || []);
      setTotal(data.total || 0);
      setPages(data.pages || 1);
      setPage(data.page || 1);
      setAvgPrice(data.avg_price || 0);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCars(1);
  }, []);

  const handleFilterChange = (e) => {
    const { id, value } = e.target;
    setFilters(prev => ({ ...prev, [id]: value }));
  };

  const handleSearch = (e) => {
    e.preventDefault();
    fetchCars(1, filters);
  };

  const handleReset = () => {
    const emptyFilters = {
      brand: '',
      model: '',
      year_from: '',
      year_to: '',
      price_to: '',
      mileage_to: '',
      region: ''
    };
    setFilters(emptyFilters);
    fetchCars(1, emptyFilters);
  };

  return (
    <div className="space-y-6">
      
      {/* Верхний инфо-блок */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900 uppercase tracking-tight">
            Поиск и аналитика цен
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Единая база объявлений с площадок Drom.ru, Авито и Auto.ru
          </p>
        </div>
        {avgPrice > 0 && (
          <div className="bg-white px-4 py-2 rounded-lg border border-slate-200 text-xs text-slate-600 shadow-sm inline-flex items-center">
            <span>Средняя рыночная цена:</span>
            <strong className="text-slate-900 font-extrabold text-sm ml-1.5">
              {avgPrice.toLocaleString('ru-RU')} ₽
            </strong>
          </div>
        )}
      </div>

      {/* Панель фильтров */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <form onSubmit={handleSearch} className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3 text-xs">
          
          <div>
            <label className="block font-bold text-slate-600 mb-1">Марка</label>
            <input
              type="text"
              id="brand"
              value={filters.brand}
              onChange={handleFilterChange}
              placeholder="Toyota"
              className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 focus:border-slate-800 outline-none"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-600 mb-1">Модель</label>
            <input
              type="text"
              id="model"
              value={filters.model}
              onChange={handleFilterChange}
              placeholder="Camry"
              className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 focus:border-slate-800 outline-none"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-600 mb-1">Год от / до</label>
            <div className="flex space-x-1">
              <input
                type="number"
                id="year_from"
                value={filters.year_from}
                onChange={handleFilterChange}
                placeholder="2005"
                className="w-1/2 bg-slate-50 border border-slate-300 rounded-lg px-2 py-1.5 outline-none"
              />
              <input
                type="number"
                id="year_to"
                value={filters.year_to}
                onChange={handleFilterChange}
                placeholder="2024"
                className="w-1/2 bg-slate-50 border border-slate-300 rounded-lg px-2 py-1.5 outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-600 mb-1">Цена до, ₽</label>
            <input
              type="number"
              id="price_to"
              value={filters.price_to}
              onChange={handleFilterChange}
              placeholder="2 500 000"
              className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 outline-none"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-600 mb-1">Пробег до, км</label>
            <input
              type="number"
              id="mileage_to"
              value={filters.mileage_to}
              onChange={handleFilterChange}
              placeholder="150 000"
              className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 outline-none"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-600 mb-1">Город</label>
            <input
              type="text"
              id="region"
              value={filters.region}
              onChange={handleFilterChange}
              placeholder="Новосибирск"
              className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 outline-none"
            />
          </div>

          {/* Кнопки управления поиском */}
          <div className="col-span-2 md:col-span-4 lg:col-span-6 flex items-center justify-end space-x-2 pt-2 border-t border-slate-100 mt-1">
            <button
              type="button"
              onClick={handleReset}
              className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold px-4 py-2 rounded-lg transition text-xs flex items-center space-x-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Сбросить</span>
            </button>
            <button
              type="submit"
              className="bg-slate-900 hover:bg-slate-800 text-white font-bold px-6 py-2 rounded-lg transition text-xs flex items-center space-x-1.5 shadow-sm"
            >
              <Search className="w-3.5 h-3.5 text-amber-400" />
              <span>Показать объявления</span>
            </button>
          </div>

        </form>
      </div>

      {/* Индикатор результатов */}
      <div className="flex items-center justify-between text-sm font-bold text-slate-800">
        <div>
          Найдено предложений: <span className="text-amber-600 font-black">{total}</span>
        </div>
      </div>

      {/* Ошибки или Загрузка */}
      {loading ? (
        <div className="py-20 text-center text-slate-400">
          <Loader2 className="w-8 h-8 animate-spin mx-auto mb-2 text-slate-500" />
          <p className="text-sm font-medium">Загрузка автомобилей...</p>
        </div>
      ) : error ? (
        <div className="p-8 text-center text-rose-500 bg-white rounded-xl border border-rose-200">
          <p className="font-bold">Ошибка загрузки: {error}</p>
        </div>
      ) : cars.length === 0 ? (
        <div className="py-16 text-center bg-white rounded-xl border border-slate-200 text-slate-500 font-medium">
          Объявлений по заданным фильтрам не найдено
        </div>
      ) : (
        <>
          {/* Сетка автомобилей */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {cars.map(car => (
              <CarCard key={car.id} car={car} />
            ))}
          </div>

          {/* Пагинация */}
          {pages > 1 && (
            <div className="flex justify-center items-center space-x-2 pt-6">
              <button
                disabled={page <= 1}
                onClick={() => fetchCars(page - 1)}
                className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold hover:bg-slate-50 disabled:opacity-50 transition"
              >
                Назад
              </button>
              <span className="text-xs text-slate-600 font-bold px-3">
                Страница {page} из {pages}
              </span>
              <button
                disabled={page >= pages}
                onClick={() => fetchCars(page + 1)}
                className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold hover:bg-slate-50 disabled:opacity-50 transition"
              >
                Вперед
              </button>
            </div>
          )}
        </>
      )}

    </div>
  );
}
