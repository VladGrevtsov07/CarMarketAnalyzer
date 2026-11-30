import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { favoritesAPI } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Heart, Trash2, Gauge, MapPin, Loader2, ArrowRight } from 'lucide-react';

export default function FavoritesPage() {
  const { user, refreshFavoriteIds } = useAuth();
  const navigate = useNavigate();

  const [favorites, setFavorites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchFavorites = async () => {
    setLoading(true);
    try {
      const data = await favoritesAPI.getFavorites();
      setFavorites(data.items || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const token = localStorage.getItem('access_token');
    if (!token) {
      navigate('/auth?mode=login');
      return;
    }
    fetchFavorites();
  }, [navigate]);

  const handleRemove = async (carId) => {
    try {
      await favoritesAPI.removeFavorite(carId);
      setFavorites(prev => prev.filter(c => c.id !== carId));
      await refreshFavoriteIds();
    } catch (err) {
      alert('Ошибка при удалении из избранного');
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Заголовок страницы */}
      <div className="flex items-center justify-between pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-black text-slate-900 flex items-center space-x-2.5">
            <Heart className="w-6 h-6 text-red-500 fill-red-500" />
            <span>Избранные автомобили</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Сохраненные объявления для отслеживания динамики цен
          </p>
        </div>
        <span className="bg-slate-200 text-slate-800 px-3 py-1 rounded-md text-xs font-bold">
          {favorites.length} авто
        </span>
      </div>

      {loading ? (
        <div className="py-20 text-center text-slate-400">
          <Loader2 className="w-8 h-8 animate-spin mx-auto mb-2 text-slate-500" />
          <p className="text-sm font-semibold">Загрузка избранного...</p>
        </div>
      ) : error ? (
        <div className="p-8 text-center text-rose-500 bg-white rounded-xl border border-rose-200">
          <p className="font-bold">Ошибка: {error}</p>
        </div>
      ) : favorites.length === 0 ? (
        <div className="text-center py-24 bg-white rounded-xl border border-slate-200 p-8">
          <Heart className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-lg font-bold text-slate-700 mb-1">Список избранного пуст</h3>
          <p className="text-xs text-slate-400 mb-5">
            Нажимайте на сердечко в каталоге, чтобы сохранить заинтересовавшие автомобили
          </p>
          <Link
            to="/"
            className="inline-flex items-center space-x-1.5 bg-slate-900 hover:bg-slate-800 text-white px-5 py-2.5 rounded-lg text-xs font-bold transition"
          >
            <span>Перейти в каталог</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {favorites.map(car => {
            const photoUrl = car.photo || 'https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=600&q=80';

            return (
              <div
                key={car.id}
                className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm hover:shadow-md transition flex flex-col"
              >
                <div className="relative h-48 bg-slate-200">
                  <Link to={`/car/${car.id}`} className="block w-full h-full">
                    <img
                      src={photoUrl}
                      alt={`${car.brand} ${car.model}`}
                      className="w-full h-full object-cover"
                    />
                  </Link>
                  <button
                    onClick={() => handleRemove(car.id)}
                    className="absolute top-3 right-3 bg-white/90 hover:bg-white text-red-500 p-2 rounded-lg shadow-sm transition"
                    title="Удалить из избранного"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-4 flex flex-col flex-grow">
                  <Link to={`/car/${car.id}`} className="hover:text-amber-600 transition">
                    <h3 className="font-bold text-base text-slate-900 leading-tight">
                      {car.brand} {car.model}, {car.year}
                    </h3>
                  </Link>

                  <p className="text-xl font-extrabold text-slate-900 my-2">
                    {car.price.toLocaleString('ru-RU')} ₽
                  </p>

                  <div className="text-xs text-slate-500 space-y-1 mb-4">
                    <div className="flex items-center space-x-1.5">
                      <Gauge className="w-3.5 h-3.5 text-slate-400" />
                      <span>{car.mileage ? `${car.mileage.toLocaleString('ru-RU')} км` : 'Без пробега'}</span>
                    </div>
                    <div className="flex items-center space-x-1.5">
                      <MapPin className="w-3.5 h-3.5 text-slate-400" />
                      <span>{car.region || '-'}</span>
                    </div>
                  </div>

                  <div className="mt-auto pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                    <Link
                      to={`/car/${car.id}`}
                      className="font-bold text-slate-900 hover:text-amber-600 flex items-center space-x-1 transition"
                    >
                      <span>Подробнее об авто</span>
                      <ArrowRight className="w-3 h-3" />
                    </Link>
                    <span className="text-slate-400 uppercase font-medium">{car.source}</span>
                  </div>

                </div>
              </div>
            );
          })}
        </div>
      )}

    </div>
  );
}
