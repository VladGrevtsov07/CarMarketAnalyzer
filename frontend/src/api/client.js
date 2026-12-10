const BASE_URL = '/api';

export async function apiRequest(endpoint, options = {}) {
  const token = localStorage.getItem('access_token');
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
    ...(options.headers || {})
  };

  const response = await fetch(`${BASE_URL}${endpoint}`, {
    ...options,
    headers
  });

  if (response.status === 401) {
    // Неавторизован или токен истек
    localStorage.removeItem('access_token');
    localStorage.removeItem('user_info');
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.detail || `Ошибка сервера: ${response.status}`);
  }

  return data;
}

export const authAPI = {
  login: (email, password) => apiRequest('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password })
  }),
  register: (email, password) => apiRequest('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, password })
  }),
  getMe: () => apiRequest('/auth/me')
};

export const carsAPI = {
  getCars: (params = {}) => {
    const searchParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        searchParams.append(key, value);
      }
    });
    return apiRequest(`/cars?${searchParams.toString()}`);
  },
  getCar: (id) => apiRequest(`/cars/${id}`),
  getFilters: () => apiRequest('/filters')
};

export const favoritesAPI = {
  getFavoriteIds: () => apiRequest('/favorites/ids'),
  getFavorites: () => apiRequest('/favorites'),
  addFavorite: (carId) => apiRequest(`/favorites/${carId}`, { method: 'POST' }),
  removeFavorite: (carId) => apiRequest(`/favorites/${carId}`, { method: 'DELETE' })
};

export const searchHistoryAPI = {
  getHistory: () => apiRequest('/search-history'),
  saveHistory: (filters, queryText) => apiRequest('/search-history', {
    method: 'POST',
    body: JSON.stringify({ filters, query_text: queryText })
  }),
  clearHistory: () => apiRequest('/search-history', { method: 'DELETE' })
};

export const adminAPI = {
  getStats: () => apiRequest('/admin/stats'),
  getUsers: () => apiRequest('/admin/users'),
  toggleUserRole: (userId) => apiRequest(`/admin/users/${userId}/role`, { method: 'POST' }),
  getLogs: () => apiRequest('/admin/logs'),
  // CRUD для автомобилей
  getCars: (params = {}) => {
    const searchParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        searchParams.append(key, value);
      }
    });
    return apiRequest(`/admin/cars?${searchParams.toString()}`);
  },
  createCar: (carData) => apiRequest('/admin/cars', {
    method: 'POST',
    body: JSON.stringify(carData)
  }),
  updateCar: (carId, carData) => apiRequest(`/admin/cars/${carId}`, {
    method: 'PUT',
    body: JSON.stringify(carData)
  }),
  deleteCar: (carId) => apiRequest(`/admin/cars/${carId}`, {
    method: 'DELETE'
  }),
  // Фоновый парсер
  runScraper: (source) => apiRequest('/admin/scraper/run', {
    method: 'POST',
    body: JSON.stringify({ source })
  }),
  runCustomScraper: (params) => apiRequest('/admin/scraper/run', {
    method: 'POST',
    body: JSON.stringify(params)
  }),
  runUpdateScraper: (brands = null) => apiRequest('/admin/scraper/update', {
    method: 'POST',
    body: JSON.stringify({ brands })
  }),
  getScraperStatus: () => apiRequest('/admin/scraper/status'),
  stopScraper: () => apiRequest('/admin/scraper/stop', {
    method: 'POST'
  })
};

export const profileAPI = {
  getProfile: () => apiRequest('/profile'),
  updateProfile: (data) => apiRequest('/profile', {
    method: 'PUT',
    body: JSON.stringify(data)
  }),
  changePassword: (oldPassword, newPassword) => apiRequest('/profile/password', {
    method: 'POST',
    body: JSON.stringify({ old_password: oldPassword, new_password: newPassword })
  })
};
