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
  runScraper: (source) => apiRequest('/admin/scraper/run', {
    method: 'POST',
    body: JSON.stringify({ source })
  })
};
