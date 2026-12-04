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
    const role = readSession()?.user?.role;
    clearSession();
    if (!location.pathname.endsWith('/login.html') && !redirectingToLogin) {
      redirectingToLogin = true;
      const isStaffRoute = location.pathname.startsWith('/portal/admin-') || location.pathname.startsWith('/portal/logistica-');
      const staff = isStaffRoute || ['ADMIN', 'SUPERVISOR', 'ADMIN_LOGISTICA'].includes(role);
      location.replace(`/portal/login.html${staff ? '?staff=true' : ''}`);
    }
  }
  return Promise.reject(error);
});
