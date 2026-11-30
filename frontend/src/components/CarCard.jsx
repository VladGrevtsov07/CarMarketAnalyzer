import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Heart, Gauge, Fuel, Cog, MapPin, ExternalLink, ArrowRight } from 'lucide-react';

export default function CarCard({ car }) {
  const { favoriteIds, toggleFavorite } = useAuth();
  const navigate = useNavigate();
  const isFav = favoriteIds.has(car.id);

  const photoUrl = car.photo || 'https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=600&q=80';

  const handleHeartClick = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    const ok = await toggleFavorite(car.id);
    if (!ok) {
      navigate('/auth?mode=login');
    }
  };

  // Бейджи выгоды
  let badgeEl = null;
  if (car.market_status === 'below_market') {
    badgeEl = (
      <span className="bg-emerald-600 text-white text-[11px] font-bold px-2 py-0.5 rounded shadow-sm">
        Хорошая цена
      </span>
    );
  } else if (car.market_status === 'above_market') {
    badgeEl = (
      <span className="bg-rose-600 text-white text-[11px] font-bold px-2 py-0.5 rounded shadow-sm">
        Выше рынка
      </span>
    );
  } else {
    badgeEl = (
      <span className="bg-slate-700 text-white text-[11px] font-bold px-2 py-0.5 rounded shadow-sm">
        Рыночная цена
      </span>
    );
  }

  return (
    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm hover:shadow-md transition flex flex-col group">
      
      {/* Изображение и верхние бейджи */}
      <div className="relative h-48 bg-slate-100 overflow-hidden">
        <Link to={`/car/${car.id}`} className="block w-full h-full">
          <img
            src={photoUrl}
            alt={`${car.brand} ${car.model}`}
            className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
            loading="lazy"
          />
        </Link>

        {/* Статус цены */}
        <div className="absolute top-2.5 left-2.5">
          {badgeEl}
        </div>

        {/* Источник */}
        <span className="absolute top-2.5 right-11 bg-slate-900/80 text-white text-[10px] font-extrabold px-1.5 py-0.5 rounded uppercase">
          {car.source}
        </span>

        {/* Кнопка Избранное */}
        <button
          onClick={handleHeartClick}
          className="absolute top-2.5 right-2.5 w-7 h-7 bg-white/90 hover:bg-white rounded-full flex items-center justify-center shadow transition"
          title={isFav ? "Удалить из избранного" : "Добавить в избранное"}
        >
          <Heart className={`w-4 h-4 ${isFav ? 'text-red-500 fill-red-500' : 'text-slate-400'}`} />
        </button>
      </div>

      {/* Информация об автомобиле */}
      <div className="p-4 flex flex-col flex-grow">
        <Link to={`/car/${car.id}`} className="hover:text-amber-600 transition">
          <h3 className="font-bold text-base text-slate-900 leading-tight">
            {car.brand} {car.model}, {car.year}
          </h3>
        </Link>

        <p className="text-xl font-black text-slate-900 my-1.5">
          {car.price.toLocaleString('ru-RU')} ₽
        </p>

        {/* Характеристики карточки */}
        <div className="grid grid-cols-2 gap-y-1.5 text-xs text-slate-600 my-2 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
          <div className="flex items-center space-x-1.5">
            <Gauge className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
            <span className="truncate">{car.mileage ? `${car.mileage.toLocaleString('ru-RU')} км` : 'Без пробега'}</span>
          </div>
          <div className="flex items-center space-x-1.5">
            <Fuel className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
            <span className="truncate">{car.engine_volume ? `${car.engine_volume} л` : '-'}</span>
          </div>
          <div className="flex items-center space-x-1.5">
            <Cog className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
            <span className="truncate">{car.transmission || 'автомат'}</span>
          </div>
          <div className="flex items-center space-x-1.5">
            <MapPin className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
            <span className="truncate">{car.region || '-'}</span>
          </div>
        </div>

        {/* Футер карточки */}
        <div className="mt-auto pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
          <Link
            to={`/car/${car.id}`}
            className="font-bold text-slate-900 hover:text-amber-600 flex items-center space-x-1 transition"
          >
            <span>Характеристики и фото</span>
            <ArrowRight className="w-3 h-3" />
          </Link>
          <a
            href={car.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-slate-400 hover:text-slate-600 flex items-center space-x-1"
          >
            <span className="uppercase">{car.source}</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>

      </div>
    </div>
  );
}
