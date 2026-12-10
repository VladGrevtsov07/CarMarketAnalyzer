import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  User, Mail, MapPin, Shield, Calendar, Heart, History,
  Lock, CheckCircle2, AlertCircle, Save, LogOut, ArrowRight
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { profileAPI } from '../api/client';

const DEFAULT_REGIONS = [
  'Новосибирская область',
  'Новосибирск',
  'Москва',
  'Московская область',
  'Санкт-Петербург',
  'Красноярск',
  'Омск',
  'Томск',
  'Барнаул',
  'Кемерово',
  'Все регионы'
];

export default function ProfilePage() {
  const { user, loading: authLoading, updateUser, logout } = useAuth();
  const navigate = useNavigate();

  const [profileData, setProfileData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Форма редактирования профиля
  const [fullName, setFullName] = useState('');
  const [defaultRegion, setDefaultRegion] = useState('Новосибирская область');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState({ type: '', text: '' });

  // Форма смены пароля
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState({ type: '', text: '' });

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      navigate('/auth');
      return;
    }

    const fetchProfile = async () => {
      try {
        setLoading(true);
        const data = await profileAPI.getProfile();
        setProfileData(data);
        setFullName(data.user?.full_name || '');
        setDefaultRegion(data.user?.default_region || 'Новосибирская область');
      } catch (err) {
        setError(err.message || 'Не удалось загрузить профиль');
      } finally {
        setLoading(false);
      }
    };

    fetchProfile();
  }, [user, authLoading, navigate]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setProfileMsg({ type: '', text: '' });
    setSavingProfile(true);
    try {
      const updatedUser = await profileAPI.updateProfile({
        full_name: fullName.trim() || null,
        default_region: defaultRegion
      });
      updateUser(updatedUser);
      setProfileData((prev) => (prev ? { ...prev, user: updatedUser } : prev));
      setProfileMsg({ type: 'success', text: 'Настройки профиля успешно сохранены' });
    } catch (err) {
      setProfileMsg({ type: 'error', text: err.message || 'Ошибка сохранения профиля' });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPasswordMsg({ type: '', text: '' });

    if (newPassword.length < 4) {
      setPasswordMsg({ type: 'error', text: 'Новый пароль должен содержать не менее 4 символов' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordMsg({ type: 'error', text: 'Новый пароль и подтверждение не совпадают' });
      return;
    }

    setSavingPassword(true);
    try {
      const res = await profileAPI.changePassword(oldPassword, newPassword);
      setPasswordMsg({ type: 'success', text: res.message || 'Пароль успешно изменён' });
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setPasswordMsg({ type: 'error', text: err.message || 'Ошибка при смене пароля' });
    } finally {
      setSavingPassword(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  if (authLoading || loading) {
    return (
      <div className="max-w-4xl mx-auto py-12 text-center text-slate-500">
        Загрузка профиля...
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-4xl mx-auto py-8">
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl flex items-center gap-2">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      </div>
    );
  }

  const u = profileData?.user || user || {};
  const isAdmin = u.role === 'admin' || u.is_admin;
  const createdDate = u.created_at
    ? (/^\d{2}\.\d{2}\.\d{4}$/.test(u.created_at)
        ? u.created_at
        : new Date(u.created_at).toLocaleDateString('ru-RU', {
            day: '2-digit',
            month: 'long',
            year: 'numeric'
          }))
    : '—';

  const regionOptions = DEFAULT_REGIONS.includes(defaultRegion)
    ? DEFAULT_REGIONS
    : [defaultRegion, ...DEFAULT_REGIONS];

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Шапка профиля */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-slate-900 text-amber-400 flex items-center justify-center shadow-inner flex-shrink-0">
              <User className="w-8 h-8" />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-2xl font-bold text-slate-900">
                  {u.full_name || 'Личный кабинет'}
                </h1>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase ${
                    isAdmin
                      ? 'bg-red-100 text-red-700 border border-red-200'
                      : 'bg-amber-100 text-amber-800 border border-amber-200'
                  }`}
                >
                  {isAdmin ? 'Администратор' : 'Покупатель'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1.5 text-sm text-slate-500">
                <span className="flex items-center gap-1.5">
                  <Mail className="w-4 h-4 text-slate-400" />
                  {u.email}
                </span>
                <span className="flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-slate-400" />
                  На сайте с {createdDate}
                </span>
              </div>
            </div>
          </div>

          <button
            onClick={handleLogout}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-red-50 hover:text-red-600 hover:border-red-200 text-sm font-medium transition self-start sm:self-center"
          >
            <LogOut className="w-4 h-4" />
            Выйти
          </button>
        </div>

        {/* Статистика пользователя */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-6 pt-6 border-t border-slate-100">
          <Link
            to="/favorites"
            className="flex items-center justify-between p-4 rounded-xl bg-slate-50 hover:bg-amber-50/60 border border-slate-200/80 transition group"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-red-100 text-red-600 flex items-center justify-center">
                <Heart className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs text-slate-500 font-medium">В избранном</div>
                <div className="text-xl font-bold text-slate-900">
                  {profileData?.favorites_count ?? 0}
                </div>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-amber-600 transition" />
          </Link>

          <Link
            to="/"
            className="flex items-center justify-between p-4 rounded-xl bg-slate-50 hover:bg-amber-50/60 border border-slate-200/80 transition group"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center">
                <History className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs text-slate-500 font-medium">Истории поисков</div>
                <div className="text-xl font-bold text-slate-900">
                  {profileData?.search_history_count ?? 0}
                </div>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-amber-600 transition" />
          </Link>

          <div className="flex items-center gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200/80">
            <div className="w-10 h-10 rounded-lg bg-emerald-100 text-emerald-600 flex items-center justify-center">
              <MapPin className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs text-slate-500 font-medium">Регион по умолчанию</div>
              <div className="text-sm font-bold text-slate-900 truncate">
                {u.default_region || 'Новосибирская область'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Формы настроек */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Личные данные */}
        <form
          onSubmit={handleSaveProfile}
          className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 flex flex-col justify-between"
        >
          <div className="space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <User className="w-5 h-5 text-amber-500" />
              <h2 className="text-lg font-bold text-slate-900">Личные данные</h2>
            </div>

            {profileMsg.text && (
              <div
                className={`p-3 rounded-xl text-sm flex items-center gap-2 ${
                  profileMsg.type === 'success'
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-red-50 text-red-700 border border-red-200'
                }`}
              >
                {profileMsg.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                )}
                <span>{profileMsg.text}</span>
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Email (логин)
              </label>
              <input
                type="email"
                value={u.email || ''}
                disabled
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-500 text-sm cursor-not-allowed"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Имя или отображаемый ник
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Например: Владислав"
                maxLength={100}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-amber-400 focus:border-amber-400 outline-none text-sm transition"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Предпочитаемый регион поиска
              </label>
              <select
                value={defaultRegion}
                onChange={(e) => setDefaultRegion(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-amber-400 focus:border-amber-400 outline-none text-sm bg-white transition"
              >
                {regionOptions.map((reg) => (
                  <option key={reg} value={reg}>
                    {reg}
                  </option>
                ))}
              </select>
              <p className="text-xs text-slate-400 mt-1">
                Этот регион будет автоматически выбираться при открытии и сбросе фильтров каталога.
              </p>
            </div>
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="mt-6 w-full inline-flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-semibold py-2.5 px-4 rounded-xl transition text-sm"
          >
            <Save className="w-4 h-4 text-amber-400" />
            {savingProfile ? 'Сохранение...' : 'Сохранить настройки'}
          </button>
        </form>

        {/* Смена пароля */}
        <form
          onSubmit={handleChangePassword}
          className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 flex flex-col justify-between"
        >
          <div className="space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <Shield className="w-5 h-5 text-amber-500" />
              <h2 className="text-lg font-bold text-slate-900">Безопасность</h2>
            </div>

            {passwordMsg.text && (
              <div
                className={`p-3 rounded-xl text-sm flex items-center gap-2 ${
                  passwordMsg.type === 'success'
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-red-50 text-red-700 border border-red-200'
                }`}
              >
                {passwordMsg.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                )}
                <span>{passwordMsg.text}</span>
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Текущий пароль
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="password"
                  value={oldPassword}
                  onChange={(e) => setOldPassword(e.target.value)}
                  required
                  placeholder="Введите текущий пароль"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-amber-400 focus:border-amber-400 outline-none text-sm transition"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Новый пароль
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  minLength={4}
                  placeholder="Минимум 4 символа"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-amber-400 focus:border-amber-400 outline-none text-sm transition"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Повторите новый пароль
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  minLength={4}
                  placeholder="Повторите пароль"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-amber-400 focus:border-amber-400 outline-none text-sm transition"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={savingPassword}
            className="mt-6 w-full inline-flex items-center justify-center gap-2 bg-amber-400 hover:bg-amber-500 disabled:opacity-50 text-slate-900 font-bold py-2.5 px-4 rounded-xl transition text-sm"
          >
            <Lock className="w-4 h-4" />
            {savingPassword ? 'Обновление...' : 'Сменить пароль'}
          </button>
        </form>
      </div>
    </div>
  );
}
