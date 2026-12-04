import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { carsAPI } from '../api/client';
import { useAuth } from '../context/AuthContext';
import {
  ArrowLeft,
  MapPin,
  Heart,
  ExternalLink,
  BarChart3,
  AlignLeft,
  Info,
  Loader2,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  X,
  Maximize2,
  ZoomIn,
  ZoomOut
} from 'lucide-react';

export default function CarDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { favoriteIds, toggleFavorite } = useAuth();

  const [car, setCar] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedPhotoIndex, setSelectedPhotoIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [isZoomed, setIsZoomed] = useState(false);
  const [zoomOrigin, setZoomOrigin] = useState({ x: 50, y: 50 });

  const isFav = favoriteIds.has(Number(id));

  useEffect(() => {
    setLoading(true);
    carsAPI.getCar(id)
      .then(data => {
        setCar(data);
        setSelectedPhotoIndex(0);
      })
      .catch(err => {
        setError(err.message);
      })
      .finally(() => setLoading(false));
  }, [id]);

  const totalPhotos = car?.photos?.length || 1;

  const prevPhoto = (e) => {
    if (e) e.stopPropagation();
    setIsZoomed(false);
    setSelectedPhotoIndex(prev => (prev - 1 + totalPhotos) % totalPhotos);
  };

  const nextPhoto = (e) => {
    if (e) e.stopPropagation();
    setIsZoomed(false);
    setSelectedPhotoIndex(prev => (prev + 1) % totalPhotos);
  };

  const closeLightbox = () => {
    setIsZoomed(false);
    setLightboxOpen(false);
  };

  const handleZoomClick = (e) => {
    e.stopPropagation();
    if (!isZoomed) {
      const rect = e.currentTarget.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 100;
      const y = ((e.clientY - rect.top) / rect.height) * 100;
      setZoomOrigin({ x: Math.max(0, Math.min(100, x)), y: Math.max(0, Math.min(100, y)) });
      setIsZoomed(true);
    } else {
      setIsZoomed(false);
    }
  };

  const handleZoomMouseMove = (e) => {
    if (!isZoomed) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setZoomOrigin({ x: Math.max(0, Math.min(100, x)), y: Math.max(0, Math.min(100, y)) });
  };

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'ArrowLeft') {
        setIsZoomed(false);
        setSelectedPhotoIndex(prev => (prev - 1 + totalPhotos) % totalPhotos);
      } else if (e.key === 'ArrowRight') {
        setIsZoomed(false);
        setSelectedPhotoIndex(prev => (prev + 1) % totalPhotos);
      } else if (e.key === 'Escape') {
        closeLightbox();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [totalPhotos]);

  const handleToggleFav = async () => {
    const ok = await toggleFavorite(Number(id));
    if (!ok) {
      navigate('/auth?mode=login');
    }
  };

  if (loading) {
    return (
      <div className="py-24 text-center text-slate-400">
        <Loader2 className="w-8 h-8 animate-spin mx-auto mb-2 text-slate-500" />
        <p className="text-sm font-semibold">Загрузка информации об автомобиле...</p>
      </div>
    );
  }

  if (error || !car) {
    return (
      <div className="py-20 text-center">
        <div className="bg-white p-8 rounded-xl border border-rose-200 max-w-md mx-auto">
          <AlertCircle className="w-10 h-10 text-rose-500 mx-auto mb-3" />
          <h2 className="text-lg font-bold text-slate-900 mb-1">Ошибка загрузки</h2>
          <p className="text-xs text-slate-500 mb-4">{error || 'Автомобиль не найден'}</p>
          <Link
            to="/"
            className="inline-flex items-center space-x-1.5 bg-slate-900 text-white text-xs font-bold px-4 py-2 rounded-lg hover:bg-slate-800 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Вернуться в каталог</span>
          </Link>
        </div>
      </div>
    );
  }

  const photos = car.photos && car.photos.length > 0
    ? car.photos
    : ['https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=1200&q=80'];

  // Бейдж оценки
  let badgeEl = null;
  if (car.market_status === 'below_market') {
    badgeEl = (
      <span className="bg-emerald-600 text-white text-xs font-bold px-3 py-1 rounded shadow-sm inline-flex items-center">
        ↓ Цена ниже рынка на {Math.abs(car.diff_percent)}%
      </span>
    );
  } else if (car.market_status === 'above_market') {
    badgeEl = (
      <span className="bg-rose-600 text-white text-xs font-bold px-3 py-1 rounded shadow-sm inline-flex items-center">
        ↑ Цена выше рынка на {car.diff_percent}%
      </span>
    );
  } else {
    badgeEl = (
      <span className="bg-slate-700 text-white text-xs font-bold px-3 py-1 rounded shadow-sm inline-flex items-center">
        В пределах средней рыночной цены
      </span>
    );
  }

  return (
    <div className="space-y-6">
      
      {/* Навигация назад */}
      <div className="flex items-center justify-between">
        <Link
          to="/"
          className="text-slate-500 hover:text-slate-900 text-xs font-bold inline-flex items-center space-x-1.5 transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Назад к каталогу</span>
        </Link>
      </div>

      {/* Верхняя плашка с названием и ценой */}
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2.5 mb-1.5">
            <span className="bg-slate-900 text-white text-[10px] font-black uppercase px-2 py-0.5 rounded tracking-wider">
              {car.source}
            </span>
            {car.is_sold && (
              <span className="bg-rose-600 text-white text-[10px] font-black uppercase px-2 py-0.5 rounded tracking-wider">
                ПРОДАН
              </span>
            )}
            <span className="text-xs text-slate-400">Обновлено: {car.created_at}</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-black text-slate-900">
            {car.brand} {car.model}, {car.year}
          </h1>
          <p className="text-xs text-slate-500 mt-1 flex items-center space-x-1">
            <MapPin className="w-3.5 h-3.5 text-slate-400" />
            <span>{car.region}</span>
          </p>
        </div>

        <div className="text-left md:text-right">
          <div className="text-3xl font-black text-slate-950 mb-1.5">
            {car.price.toLocaleString('ru-RU')} ₽
          </div>
          <div>{badgeEl}</div>
        </div>
      </div>

      {/* Основная сетка карточки */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Левая колонка: Галерея и Описание */}
        <div className="lg:col-span-2 space-y-6">
          
          {/* Галерея */}
          <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm">
            <div
              onClick={() => setLightboxOpen(true)}
              className="relative group bg-slate-900 rounded-lg overflow-hidden h-[340px] sm:h-[460px] lg:h-[500px] flex items-center justify-center cursor-zoom-in"
            >
              <img
                src={photos[selectedPhotoIndex]}
                alt={`${car.brand} ${car.model}`}
                className="w-full h-full object-cover transition-transform duration-300"
              />

              {/* Счётчик и кнопка увеличения */}
              <div className="absolute top-3 right-3 flex items-center space-x-2">
                {photos.length > 1 && (
                  <span className="bg-slate-900/75 text-white text-[11px] font-bold px-2.5 py-1 rounded-lg backdrop-blur-sm">
                    {selectedPhotoIndex + 1} / {photos.length}
                  </span>
                )}
                <span className="bg-slate-900/75 text-white p-1.5 rounded-lg backdrop-blur-sm opacity-80 group-hover:opacity-100 transition">
                  <Maximize2 className="w-4 h-4" />
                </span>
              </div>

              {/* Стрелочки перелистывания без модального окна */}
              {photos.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={prevPhoto}
                    className="absolute left-3 top-1/2 -translate-y-1/2 bg-slate-900/65 hover:bg-slate-900/90 text-white p-2.5 rounded-full backdrop-blur-sm transition opacity-80 sm:opacity-0 group-hover:opacity-100 shadow-lg"
                    title="Предыдущее фото"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={nextPhoto}
                    className="absolute right-3 top-1/2 -translate-y-1/2 bg-slate-900/65 hover:bg-slate-900/90 text-white p-2.5 rounded-full backdrop-blur-sm transition opacity-80 sm:opacity-0 group-hover:opacity-100 shadow-lg"
                    title="Следующее фото"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>

            {/* Миниатюры */}
            {photos.length > 1 && (
              <div className="flex space-x-2 overflow-x-auto pb-2 mt-3 scrollbar-thin">
                {photos.map((url, idx) => (
                  <img
                    key={idx}
                    src={url}
                    alt={`Фото ${idx + 1}`}
                    onClick={() => setSelectedPhotoIndex(idx)}
                    className={`h-16 w-24 object-cover rounded-lg cursor-pointer transition border border-slate-200 flex-shrink-0 ${
                      idx === selectedPhotoIndex
                        ? 'ring-2 ring-amber-500 opacity-100'
                        : 'opacity-60 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Описание продавца */}
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
            <h3 className="text-base font-bold text-slate-900 mb-3 uppercase tracking-tight flex items-center space-x-2">
              <AlignLeft className="w-4 h-4 text-slate-400" />
              <span>Описание от продавца</span>
            </h3>
            <p className="text-slate-600 whitespace-pre-line leading-relaxed text-sm bg-slate-50 p-4 rounded-lg border border-slate-100">
              {car.description || 'Описание от продавца не указано.'}
            </p>
          </div>

        </div>

        {/* Правая колонка: Характеристики и аналитика */}
        <div className="space-y-6">
          
          {/* Характеристики */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <h3 className="text-sm font-bold text-slate-900 mb-3 pb-2 border-b border-slate-100 uppercase tracking-tight">
              Характеристики
            </h3>

            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between py-1 border-b border-slate-50">
                <span className="text-slate-400">Год выпуска</span>
                <span className="font-bold text-slate-800">{car.year}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-50">
                <span className="text-slate-400">Двигатель</span>
                <span className="font-bold text-slate-800">
                  {car.engine_type || 'бензин'}{car.engine_volume ? `, ${car.engine_volume} л` : ''}
                </span>
              </div>
              {car.power_hp && (
                <div className="flex justify-between py-1 border-b border-slate-50">
                  <span className="text-slate-400">Мощность</span>
                  <span className="font-bold text-slate-800">{car.power_hp} л.с.</span>
                </div>
              )}
              <div className="flex justify-between py-1 border-b border-slate-50">
                <span className="text-slate-400">Коробка передач</span>
                <span className="font-bold text-slate-800">{car.transmission || 'автомат'}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-50">
                <span className="text-slate-400">Привод</span>
                <span className="font-bold text-slate-800">{car.drive || 'передний'}</span>
              </div>
              {car.color && (
                <div className="flex justify-between py-1 border-b border-slate-50">
                  <span className="text-slate-400">Цвет</span>
                  <span className="font-bold text-slate-800">{car.color}</span>
                </div>
              )}
              <div className="flex justify-between py-1 border-b border-slate-50">
                <span className="text-slate-400">Пробег</span>
                <span className="font-bold text-slate-800">
                  {car.mileage ? `${car.mileage.toLocaleString('ru-RU')} км` : 'Новый / Без пробега'}
                </span>
              </div>
              {car.owners_count && (
                <div className="flex justify-between py-1 border-b border-slate-50">
                  <span className="text-slate-400">Владельцы</span>
                  <span className="font-bold text-slate-800">{car.owners_count}</span>
                </div>
              )}
              {car.steering_wheel && (
                <div className="flex justify-between py-1 border-b border-slate-50">
                  <span className="text-slate-400">Руль</span>
                  <span className="font-bold text-slate-800">{car.steering_wheel}</span>
                </div>
              )}
              {car.generation && (
                <div className="flex justify-between py-1 border-b border-slate-50">
                  <span className="text-slate-400">Поколение</span>
                  <span className="font-bold text-slate-800 text-right">{car.generation}</span>
                </div>
              )}
              {car.trim && (
                <div className="flex justify-between py-1 border-b border-slate-50 gap-2">
                  <span className="text-slate-400 flex-shrink-0">Комплектация</span>
                  <span className="font-bold text-slate-800 text-right">{car.trim}</span>
                </div>
              )}
            </div>

            {/* Действия */}
            <div className="mt-6 pt-4 border-t border-slate-100 space-y-2.5">
              <a
                href={car.url}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold py-3 rounded-lg text-xs flex items-center justify-center space-x-2 transition shadow-sm"
              >
                <span>Смотреть объявление на {car.source}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>

              <button
                onClick={handleToggleFav}
                className={`w-full py-3 rounded-lg text-xs font-bold flex items-center justify-center space-x-2 transition border ${
                  isFav
                    ? 'bg-red-50 hover:bg-red-100 text-red-600 border-red-200'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-transparent'
                }`}
              >
                <Heart className={`w-4 h-4 ${isFav ? 'fill-red-500 text-red-500' : 'text-slate-600'}`} />
                <span>{isFav ? 'В избранном' : 'Добавить в избранное'}</span>
              </button>
            </div>

          </div>

          {/* Блок аналитики рыночной стоимости (ML) */}
          <div className="bg-amber-500/10 p-5 rounded-xl border border-amber-500/30">
            <h4 className="font-bold text-slate-900 text-xs mb-2 flex items-center space-x-1.5 uppercase tracking-tight">
              <BarChart3 className="w-4 h-4 text-amber-600" />
              <span>Оценка стоимости (ML-модель)</span>
            </h4>
            <p className="text-xs text-slate-600 leading-relaxed mb-3">
              Справедливая рыночная цена данного {car.brand} {car.model} ({car.year} г.{car.generation ? `, ${car.generation}` : ''}) с учётом пробега и характеристик:{' '}
              <strong className="text-slate-900 font-extrabold">
                {(car.predicted_price || car.avg_model_price || 0).toLocaleString('ru-RU')} ₽
              </strong>.
            </p>
            <div className="text-[11px] text-slate-500 bg-white p-2.5 rounded-lg border border-amber-500/20 flex items-start space-x-1.5">
              <Info className="w-3.5 h-3.5 text-amber-500 flex-shrink-0 mt-0.5" />
              <span>
                {car.ml_metrics?.samples_count > 0
                  ? `Рассчитано моделью ${car.ml_metrics.model_name} на базе ${car.ml_metrics.samples_count} объявлений (R² = ${car.ml_metrics.r2}, средняя погрешность ${car.ml_metrics.mape}%).`
                  : 'Оценка сформирована автоматически на основе характеристик автомобиля.'}
              </span>
            </div>
          </div>

        </div>

      </div>

      {/* Полноэкранное модальное окно просмотра фото (Lightbox) */}
      {lightboxOpen && (
        <div
          onClick={closeLightbox}
          className="fixed inset-0 z-50 bg-slate-950/95 backdrop-blur-sm flex flex-col justify-between p-4 md:p-6 animate-fade-in"
        >
          {/* Верхняя панель */}
          <div className="flex items-center justify-between text-white">
            <div className="text-sm font-bold flex items-center space-x-3">
              <span>{car.brand} {car.model}, {car.year}</span>
              <span className="bg-slate-800 text-amber-400 text-xs px-2.5 py-0.5 rounded-full">
                {selectedPhotoIndex + 1} / {photos.length}
              </span>
              <span className="hidden sm:inline text-xs font-normal text-slate-400">
                {isZoomed ? 'Наведите для просмотра деталей • Клик чтобы отдалить' : 'Кликните по фото для увеличения'}
              </span>
            </div>
            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setZoomOrigin({ x: 50, y: 50 });
                  setIsZoomed(prev => !prev);
                }}
                className="p-2 rounded-full bg-slate-800/80 hover:bg-slate-700 text-white transition"
                title={isZoomed ? 'Отдалить' : 'Приблизить'}
              >
                {isZoomed ? <ZoomOut className="w-5 h-5" /> : <ZoomIn className="w-5 h-5" />}
              </button>
              <button
                type="button"
                onClick={closeLightbox}
                className="p-2 rounded-full bg-slate-800/80 hover:bg-slate-700 text-white transition"
                title="Закрыть (Esc)"
              >
                <X className="w-6 h-6" />
              </button>
            </div>
          </div>

          {/* Основная фотография со стрелками и зумом */}
          <div className="relative flex-1 flex items-center justify-center my-2 min-h-0 overflow-hidden rounded-xl">
            {/* Размытый фон для вертикальных/нестандартных фото (как на Auto.ru) */}
            <img
              src={photos[selectedPhotoIndex]}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover blur-2xl opacity-30 scale-110 pointer-events-none select-none"
            />
            <img
              src={photos[selectedPhotoIndex]}
              alt={`${car.brand} ${car.model} — фото ${selectedPhotoIndex + 1}`}
              onClick={handleZoomClick}
              onMouseMove={handleZoomMouseMove}
              style={{
                transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%`,
                transform: isZoomed ? 'scale(2.3)' : 'scale(1)',
              }}
              className={`relative z-10 h-full max-h-[82vh] max-w-[94vw] w-auto object-contain rounded-lg shadow-2xl select-none transition-transform duration-200 ease-out ${
                isZoomed ? 'cursor-zoom-out' : 'cursor-zoom-in'
              }`}
            />

            {photos.length > 1 && !isZoomed && (
              <>
                <button
                  type="button"
                  onClick={prevPhoto}
                  className="z-20 absolute left-2 md:left-6 top-1/2 -translate-y-1/2 bg-slate-800/80 hover:bg-amber-500 hover:text-slate-950 text-white p-3.5 rounded-full transition shadow-xl"
                  title="Предыдущее фото (←)"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>
                <button
                  type="button"
                  onClick={nextPhoto}
                  className="z-20 absolute right-2 md:right-6 top-1/2 -translate-y-1/2 bg-slate-800/80 hover:bg-amber-500 hover:text-slate-950 text-white p-3.5 rounded-full transition shadow-xl"
                  title="Следующее фото (→)"
                >
                  <ChevronRight className="w-6 h-6" />
                </button>
              </>
            )}
          </div>

          {/* Полоса миниатюр внизу */}
          {photos.length > 1 && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex justify-center space-x-2 overflow-x-auto pb-1 max-w-full mx-auto"
            >
              {photos.map((url, idx) => (
                <img
                  key={idx}
                  src={url}
                  alt={`Миниатюра ${idx + 1}`}
                  onClick={() => {
                    setIsZoomed(false);
                    setSelectedPhotoIndex(idx);
                  }}
                  className={`h-14 w-20 object-cover rounded-lg cursor-pointer transition flex-shrink-0 ${
                    idx === selectedPhotoIndex
                      ? 'ring-2 ring-amber-400 opacity-100 scale-105'
                      : 'opacity-50 hover:opacity-90'
                  }`}
                />
              ))}
            </div>
          )}
        </div>
      )}

    </div>
  );
}
