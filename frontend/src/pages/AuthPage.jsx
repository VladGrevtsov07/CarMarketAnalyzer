import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Mail, Lock, ArrowRight, AlertCircle, ArrowLeft } from 'lucide-react';

export default function AuthPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { login, register, user } = useAuth();

  const [mode, setMode] = useState(searchParams.get('mode') === 'register' ? 'register' : 'login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user) {
      navigate('/');
    }
  }, [user, navigate]);

  useEffect(() => {
    const urlMode = searchParams.get('mode');
    if (urlMode === 'register' || urlMode === 'login') {
      setMode(urlMode);
    }
  }, [searchParams]);

  const switchMode = (newMode) => {
    setMode(newMode);
    setError(null);
    setSearchParams({ mode: newMode });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (mode === 'login') {
        const loggedUser = await login(email.trim(), password);
        if (loggedUser?.is_admin || loggedUser?.role === 'admin') {
          navigate('/admin');
          return;
        }
      } else {
        await register(email.trim(), password);
      }
      navigate('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex-grow flex items-center justify-center py-10 px-4">
      <div className="bg-white w-full max-w-md p-8 rounded-2xl shadow-sm border border-slate-200">
        
        {/* Заголовок */}
        <div className="text-center mb-6">
          <h1 className="text-2xl font-black text-slate-900 uppercase tracking-tight mb-1">
            {mode === 'login' ? 'Вход в систему' : 'Регистрация'}
          </h1>
          <p className="text-xs text-slate-500">
            {mode === 'login'
              ? 'Авторизуйтесь для работы с избранными авто'
              : 'Создайте аккаунт покупателя в системе'}
          </p>
        </div>

        {/* Переключатель Вход / Регистрация */}
        <div className="flex bg-slate-100 p-1 rounded-lg mb-6 text-xs">
          <button
            type="button"
            onClick={() => switchMode('login')}
            className={`flex-1 py-2 rounded-md font-bold transition ${
              mode === 'login'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            Вход
          </button>
          <button
            type="button"
            onClick={() => switchMode('register')}
            className={`flex-1 py-2 rounded-md font-bold transition ${
              mode === 'register'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            Регистрация
          </button>
        </div>

        {/* Блок ошибки */}
        {error && (
          <div className="mb-4 bg-rose-50 border border-rose-200 text-rose-600 text-xs p-3 rounded-lg flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Форма */}
        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div>
            <label className="block font-bold text-slate-600 uppercase mb-1">Email</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="user@example.com"
                className="w-full bg-slate-50 border border-slate-300 rounded-lg pl-9 pr-3 py-2 text-xs outline-none focus:border-slate-800 transition"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-600 uppercase mb-1">Пароль</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Минимум 4 символа"
                className="w-full bg-slate-50 border border-slate-300 rounded-lg pl-9 pr-3 py-2 text-xs outline-none focus:border-slate-800 transition"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold py-2.5 rounded-lg text-xs transition shadow-sm mt-4 flex items-center justify-center space-x-1.5"
          >
            <span>{mode === 'login' ? 'Войти в аккаунт' : 'Зарегистрироваться'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </form>

        <div className="mt-6 pt-4 border-t border-slate-100 text-center">
          <Link to="/" className="text-xs text-slate-400 hover:text-slate-600 inline-flex items-center space-x-1">
            <ArrowLeft className="w-3 h-3" />
            <span>Вернуться на главную</span>
          </Link>
        </div>

      </div>
    </div>
  );
}
