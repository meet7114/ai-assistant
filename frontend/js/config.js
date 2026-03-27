// API Configuration
// Development: 'http://localhost:5000/api'
// Production: 'https://your-render-backend-url.onrender.com/api'
const API_BASE_URL = 'http://localhost:5000/api';

// Helper function to get API URL
const getApiUrl = (endpoint) => {
  return `${API_BASE_URL}${endpoint}`;
};

// Get token from localStorage
const getToken = () => {
  return localStorage.getItem('token');
};

// Set token in localStorage
const setToken = (token) => {
  localStorage.setItem('token', token);
};

// Remove token from localStorage
const removeToken = () => {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
};

// Get user data from localStorage
const getUser = () => {
  const user = localStorage.getItem('user');
  return user ? JSON.parse(user) : null;
};

// Set user data in localStorage
const setUser = (user) => {
  localStorage.setItem('user', JSON.stringify(user));
};

// API request helper with authentication
const apiRequest = async (endpoint, method = 'GET', data = null) => {
  const token = getToken();
  
  const options = {
    method,
    headers: {
      'Content-Type': 'application/json',
    },
  };

  if (token) {
    options.headers['Authorization'] = `Bearer ${token}`;
  }

  if (data && method !== 'GET') {
    options.body = JSON.stringify(data);
  }

  try {
    const response = await fetch(getApiUrl(endpoint), options);
    
    const result = await response.json();
    
    if (!response.ok) {
      throw new Error(result.message || 'Request failed');
    }
    
    return result;
  } catch (error) {
    console.error('API Error:', error);
    throw error;
  }
};
