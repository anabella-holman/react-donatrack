import Handlebars from 'handlebars';
import { api } from './shared/api.js';
import { renderGoogleButton } from './shared/google.js';
import { saveSession } from './shared/session.js';
import templateSource from './templates/registro-entidad.hbs?raw';
import './styles.css';

document.querySelector('#app').innerHTML = Handlebars.compile(templateSource)({});
const form = document.querySelector('#entity-form');
const errorBox = document.querySelector('#registration-error');
const continueButton = document.querySelector('#continue-registration');
const options = document.querySelector('#registration-options');

continueButton.addEventListener('click', () => {
  errorBox.hidden = true;
  if (!form.reportValidity()) return;
  const password = form.elements.password.value;
  const confirmation = form.elements.confirmacion.value;
  if (password && (password.length < 8 || password !== confirmation)) {
    showError('La contraseña debe tener al menos 8 caracteres y coincidir con la confirmación.');
    return;
  }
  const latitude = parseCoordinate(form.elements.latitud.value, 90);
  const longitude = parseCoordinate(form.elements.longitud.value, 180);
  if (latitude === false || longitude === false || ((latitude === null) !== (longitude === null))) {
    showError('Ingresá latitud y longitud válidas. La latitud va de -90 a 90 y la longitud de -180 a 180.');
    return;
  }
  options.hidden = false;
  continueButton.hidden = true;
  document.querySelector('#password-registration').hidden = !password;
  renderGoogleButton(document.querySelector('#google-registration'), {
    buttonText: 'signup_with',
    onCredential: registerWithGoogle,
    onError: (error) => showError(error.message),
  });
});

document.querySelector('#edit-registration').addEventListener('click', () => {
  options.hidden = true;
  continueButton.hidden = false;
});
document.querySelector('#password-registration').addEventListener('click', registerWithPassword);

function payload() {
  const values = new FormData(form);
  const email = values.get('email').trim();
  const phone = values.get('telefono').trim();
  const latitude = parseCoordinate(values.get('latitud'), 90);
  const longitude = parseCoordinate(values.get('longitud'), 180);
  return {
    razonSocial: values.get('razonSocial').trim(),
    cuit: values.get('cuit').trim(),
    tipo: values.get('tipo'),
    rubro: values.get('rubro').trim(),
    direccion: {
      calle1: values.get('calle').trim(),
      altura: Number(values.get('altura')),
      ciudadNombre: values.get('ciudad').trim(),
      provinciaNombre: values.get('provincia').trim(),
      paisNombre: values.get('pais').trim(),
      latitud: latitude,
      longitud: longitude,
    },
    medioPredeterminado: { medio: 'EMAIL', valor: email },
    mediosDeContacto: [
      { medio: 'EMAIL', valor: email },
      ...(phone ? [{ medio: 'SMS', valor: phone }] : []),
    ],
  };
}

async function registerWithPassword() {
  const button = document.querySelector('#password-registration');
  setBusy(button, true);
  try {
    await api.post('/api/auth/registro/entidad', { datos: payload(), password: form.elements.password.value });
    location.assign(`/sin-react/login.html?email=${encodeURIComponent(form.elements.email.value)}`);
  } catch (error) {
    showError(error?.response?.data?.message || error?.response?.data || 'No se pudo crear la cuenta. Revisá los datos.');
    setBusy(button, false);
  }
}

async function registerWithGoogle(token) {
  try {
    const { data } = await api.post('/api/auth/social/google/registro-entidad', { token, datos: payload() });
    saveSession(data.token, { ...data.user, id: String(data.user.id) });
    location.assign('/sin-react/entidad-necesidades.html');
  } catch (error) {
    showError(error?.response?.data?.message || error?.response?.data || 'No se pudo crear la cuenta con Google. Revisá los datos.');
  }
}

function parseCoordinate(value, max) {
  if (!value.trim()) return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= -max && number <= max ? number : false;
}

function showError(message) {
  errorBox.textContent = typeof message === 'string' ? message : 'No se pudo crear la cuenta. Revisá los datos.';
  errorBox.hidden = false;
}

function setBusy(button, busy) {
  button.disabled = busy;
  if (busy) button.textContent = 'Creando cuenta…';
}
