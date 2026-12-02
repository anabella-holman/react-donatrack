import Handlebars from 'handlebars';
import { api } from './shared/api.js';
import { hasRole, readSession, saveSession } from './shared/session.js';
import loginTemplate from './templates/login.hbs?raw';
import './styles.css';

const staff = new URLSearchParams(location.search).get('staff') === 'true';
const allowedRoles = staff
  ? ['ADMIN', 'SUPERVISOR', 'ADMIN_LOGISTICA']
  : ['DONANTE', 'ENTIDAD_BENEFICIARIA'];
const session = readSession();

if (session && hasRole(session, allowedRoles)) {
  location.replace(destinationFor(session.user.role));
} else {
  const render = Handlebars.compile(loginTemplate);
  document.querySelector('#app').innerHTML = render({
    heading: staff ? 'Acceso para el equipo' : 'Bienvenido a DonaTrack',
    description: staff ? 'Ingresá con tu cuenta del equipo de DonaTrack.' : 'Ingresá para seguir tus donaciones y entregas.',
    staff,
  });
  bindLogin();
  loadGoogleIdentity();
}

function bindLogin() {
  const form = document.querySelector('#login-form');
  const errorBox = document.querySelector('#login-error');
  const submit = form.querySelector('[type="submit"]');
  form.elements.email.value = new URLSearchParams(location.search).get('email') || '';
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorBox.hidden = true;
    submit.disabled = true;
    submit.textContent = 'Iniciando sesión…';
    try {
      const formData = new FormData(form);
      const { data } = await api.post('/api/auth/login', {
        email: formData.get('email'),
        password: formData.get('password'),
      });
      acceptSession(data.token, data.user);
    } catch (error) {
      showError(errorBox, errorMessage(error, 'Error al iniciar sesión con credenciales.'));
      submit.disabled = false;
      submit.textContent = 'Iniciar sesión';
    }
  });
}

function acceptSession(token, user) {
  if (!user?.role || !allowedRoles.includes(user.role)) {
    throw new Error('Esta cuenta corresponde a otro tipo de ingreso.');
  }
  saveSession(token, user);
  location.assign(destinationFor(user.role));
}

function destinationFor(role) {
  if (role === 'DONANTE') return '/portal/donante-actividad.html';
  if (role === 'ENTIDAD_BENEFICIARIA') return '/portal/entidad-necesidades.html';
  if (role === 'ADMIN_LOGISTICA') return '/portal/logistica-panel.html';
  if (['ADMIN', 'SUPERVISOR'].includes(role)) return '/portal/admin-donaciones.html';
  return '/';
}

function loadGoogleIdentity() {
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  const target = document.querySelector('#google-login');
  if (!clientId) {
    showError(document.querySelector('#google-error'), 'El acceso con Google no está configurado.');
    return;
  }

  const renderButton = () => {
    if (!window.google?.accounts?.id || !target) return;
    window.google.accounts.id.initialize({
      client_id: clientId,
      callback: async ({ credential }) => {
        const errorBox = document.querySelector('#google-error');
        errorBox.hidden = true;
        try {
          const { data } = await api.post('/api/auth/social/google', { token: credential });
          if (data.user?.role === 'ADMIN_LOGISTICA') {
            throw new Error('Las cuentas de logística ingresan con correo y contraseña.');
          }
          acceptSession(data.token, data.user);
        } catch (error) {
          const fallback = error?.response?.status === 404
            ? 'No encontramos una cuenta con ese correo de Google. Registrate primero como donante o entidad beneficiaria.'
            : 'No se pudo iniciar sesión con Google.';
          showError(errorBox, errorMessage(error, fallback));
        }
      },
    });
    window.google.accounts.id.renderButton(target, { theme: 'outline', size: 'large', shape: 'pill', text: 'signin_with', width: 320 });
  };

  if (window.google?.accounts?.id) {
    renderButton();
    return;
  }
  const script = document.createElement('script');
  script.src = 'https://accounts.google.com/gsi/client';
  script.async = true;
  script.defer = true;
  script.onload = renderButton;
  script.onerror = () => showError(document.querySelector('#google-error'), 'No se pudo cargar el acceso con Google.');
  document.head.append(script);
}

function errorMessage(error, fallback) {
  return error?.response?.data?.message || error?.message || fallback;
}

function showError(element, message) {
  element.textContent = message;
  element.hidden = false;
}
