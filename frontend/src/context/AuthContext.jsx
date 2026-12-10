import React, { createContext, useContext, useState, useEffect } from 'react';
import { authAPI, favoritesAPI } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('user_info');
    return saved ? JSON.parse(saved) : null;
  });
  const [favoriteIds, setFavoriteIds] = useState(new Set());
  const [loading, setLoading] = useState(true);

  const refreshFavoriteIds = async () => {
    const token = localStorage.getItem('access_token');
    if (!token) {
      setFavoriteIds(new Set());
      return;
    }
    try {
      const ids = await favoritesAPI.getFavoriteIds();
      setFavoriteIds(new Set(ids));
    } catch (e) {
      setFavoriteIds(new Set());
    }
  };

  useEffect(() => {
    const token = localStorage.getItem('access_token');
    if (token) {
      authAPI.getMe()
        .then(userData => {
          setUser(userData);
          localStorage.setItem('user_info', JSON.stringify(userData));
          return refreshFavoriteIds();
        })
        .catch(() => {
          setUser(null);
          localStorage.removeItem('access_token');
          localStorage.removeItem('user_info');
        })
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, []);

  const login = async (email, password) => {
    const res = await authAPI.login(email, password);
    localStorage.setItem('access_token', res.access_token);
    localStorage.setItem('user_info', JSON.stringify(res.user));
    setUser(res.user);
    await refreshFavoriteIds();
    return res.user;
  };

  const register = async (email, password) => {
    const res = await authAPI.register(email, password);
    localStorage.setItem('access_token', res.access_token);
    localStorage.setItem('user_info', JSON.stringify(res.user));
    setUser(res.user);
    await refreshFavoriteIds();
    return res.user;
  };

  const logout = () => {
    localStorage.removeItem('access_token');
    localStorage.removeItem('user_info');
    setUser(null);
    setFavoriteIds(new Set());
  };

  const updateUser = (userData) => {
    setUser(userData);
    localStorage.setItem('user_info', JSON.stringify(userData));
  };

  const toggleFavorite = async (carId) => {
    if (!user) {
      return false; // Требуется логин
    }
    const isFav = favoriteIds.has(carId);
    if (isFav) {
      await favoritesAPI.removeFavorite(carId);
      setFavoriteIds(prev => {
        const next = new Set(prev);
        next.delete(carId);
        return next;
      });
    } else {
      await favoritesAPI.addFavorite(carId);
      setFavoriteIds(prev => new Set(prev).add(carId));
    }
    return true;
  };

  return (
    <AuthContext.Provider value={{
      user,
      loading,
      login,
      register,
      logout,
      updateUser,
      favoriteIds,
      toggleFavorite,
      refreshFavoriteIds
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
