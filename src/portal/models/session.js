import { clearCache } from './cache.js';

const SESSION_KEY = 'donatrack_auth_session';

export function readSession() {
  try {
    const value = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    const state = value?.state;
    if (!state?.isAuthenticated || !state?.token || !state?.user) return null;
    return { token: state.token, user: state.user, isAuthenticated: true };
  } catch {
    return null;
  }
}

export function saveSession(token, user) {
  const state = { token, user, isAuthenticated: true };
  localStorage.setItem(SESSION_KEY, JSON.stringify({ state, version: 0 }));
  return state;
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY);
  clearCache();
}

export function hasRole(session, roles) {
  return Boolean(session?.user?.role && roles.includes(session.user.role));
}
