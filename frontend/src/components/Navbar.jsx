import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Gauge, Heart, LogOut, User, ShieldCheck } from 'lucide-react';

export default function Navbar() {
  const { user, logout, favoriteIds } = useAuth();
  const navigate = useNavigate();

  return (
    <header className="bg-slate-900 border-b border-slate-800 text-white sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
        
        {/* Логотип */}
        <Link to="/" className="flex items-center space-x-2.5 hover:opacity-90 transition">
          <div className="w-9 h-9 bg-amber-500 rounded-lg flex items-center justify-center text-slate-950 font-black">
            <Gauge className="w-5 h-5" />
          </div>
          <span className="text-xl font-black tracking-tight uppercase">
            Авто<span className="text-amber-400">Радар</span>
          </span>
        </Link>

        {/* Меню справа */}
        <div className="flex items-center space-x-3 text-xs font-semibold">
          
          {/* Ссылка на Избранное */}
          <Link
            to="/favorites"
            className="flex items-center space-x-1.5 text-slate-300 hover:text-white px-3 py-1.5 rounded-lg border border-slate-700 hover:border-slate-500 transition"
          >
            <Heart className="w-3.5 h-3.5 text-red-400 fill-red-400" />
            <span>Избранное</span>
            {favoriteIds.size > 0 && (
              <span className="ml-1 bg-red-500 text-white px-1.5 py-0.2 rounded-full text-[10px] font-bold">
                {favoriteIds.size}
              </span>
            )}
          </Link>

          {/* Если администратор */}
          {(user?.role === 'admin' || user?.is_admin) && (
            <Link
              to="/admin"
              className="bg-rose-600/90 hover:bg-rose-600 text-white px-3 py-1.5 rounded-lg transition flex items-center space-x-1.5 font-bold"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Админка</span>
            </Link>
          )}

          {/* Блок пользователя или Гостя */}
          {user ? (
            <div className="flex items-center space-x-2.5">
              <Link
                to="/profile"
                title="Личный кабинет"
                className="flex items-center space-x-2 bg-slate-800 hover:bg-slate-700 py-1.5 px-3 rounded-lg border border-slate-700 transition"
              >
                <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                <span className="font-medium text-slate-200 max-w-[180px] truncate">{user.full_name || user.email}</span>
                <span className="bg-slate-700 text-amber-300 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase">
                  {(user.role === 'admin' || user.is_admin) ? 'Админ' : 'Покупатель'}
                </span>
              </Link>
              <button
                onClick={() => {
                  logout();
                  navigate('/');
                }}
                className="text-slate-400 hover:text-red-400 p-1.5 transition"
                title="Выйти"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center space-x-2">
              <Link
                to="/auth?mode=login"
                className="text-slate-300 hover:text-white px-3 py-1.5 rounded-lg hover:bg-slate-800 transition"
              >
                Вход
              </Link>
              <Link
                to="/auth?mode=register"
                className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-3.5 py-1.5 rounded-lg transition shadow-sm"
              >
                Регистрация
              </Link>
            </div>
          )}

        </div>
      </div>
    </header>
  );
}
