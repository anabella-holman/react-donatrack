import axios from 'axios';
import { clearSession, readSession } from './session.js';

const PUBLIC_PATHS = new Set([
  '/api/auth/login',
  '/api/auth/registro/donante',
  '/api/auth/registro/entidad',
  '/api/auth/registro/logistica',
  '/api/auth/social/google',
  '/api/auth/social/google/registro-donante',
  '/api/auth/social/google/registro-entidad',
  '/api/publico/donaciones/destacadas',
  '/api/publico/entregas',
  '/api/publico/top-donante-mes',
  '/incentivos/publico/ranking-mensual-top3',
]);

export const api = axios.create({
  baseURL: import.meta.env?.VITE_API_GATEWAY_URL || 'http://localhost:8084',
  headers: { 'Content-Type': 'application/json' },
  timeout: 120000,
});

api.interceptors.request.use((config) => {
  const session = readSession();
  if (session?.token && !PUBLIC_PATHS.has(config.url || '')) {
    config.headers.Authorization = `Bearer ${session.token}`;
  }
  return config;
});

let redirectingToLogin = false;

api.interceptors.response.use((response) => response, (error) => {
  const requestPath = error.config?.url || '';
  if (error.response?.status === 401 && !PUBLIC_PATHS.has(requestPath)) {
    clearSession();
    if (!location.pathname.endsWith('/login.html')) {
      location.replace('/portal/login.html');
    }
  }
  return Promise.reject(error);
});
