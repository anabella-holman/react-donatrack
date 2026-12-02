import Handlebars from 'handlebars';
import { api } from '../models/api.js';
import { renderGoogleButton } from '../models/google.js';
import { hasRole, readSession, saveSession } from '../models/session.js';
import { errorMessage } from './ui.js';
import loginTemplate from '../views/templates/login.hbs?raw';
import '../views/styles/index.css';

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
  bindGoogleLogin();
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

function bindGoogleLogin() {
  const target = document.querySelector('#google-login');
  const errorBox = document.querySelector('#google-error');
  renderGoogleButton(target, {
    buttonText: 'signin_with',
    onCredential: async (credential) => {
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
    onError: (error) => showError(errorBox, error.message),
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

function showError(element, message) {
  element.textContent = message;
  element.hidden = false;
}
