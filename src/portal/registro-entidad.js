import Handlebars from 'handlebars';
import { api } from './shared/api.js';
import { extractGoogleEmail, renderGoogleButton } from './shared/google.js';
import { saveSession } from './shared/session.js';
import templateSource from './templates/registro-entidad.hbs?raw';
import './styles.css';

document.querySelector('#app').innerHTML = Handlebars.compile(templateSource)({});

const form = document.querySelector('#entity-form');
const step1 = document.querySelector('#entity-step-1');
const step2 = document.querySelector('#entity-step-2');
const step1Error = document.querySelector('#step-1-error');
const step2Error = document.querySelector('#registration-error');
const continueButton = document.querySelector('#continue-registration');
const backButton = document.querySelector('#edit-registration');
const submitButton = document.querySelector('#password-registration');

function setStep(step) {
  const isStep2 = step === 2;
  step1.hidden = isStep2;
  step2.hidden = !isStep2;
  step1Error.hidden = true;
  step2Error.hidden = true;

  document.querySelectorAll('[data-step-indicator]').forEach((item) => {
    const num = Number(item.dataset.stepIndicator);
    if (num === step) item.setAttribute('aria-current', 'step');
    else item.removeAttribute('aria-current');
    item.classList.toggle('is-complete', num < step);
  });

  if (isStep2) {
    renderGoogleButton(document.querySelector('#google-registration'), {
      buttonText: 'continue_with',
      onCredential: registerWithGoogle,
      onError: (error) => showError(step2Error, error.message),
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

function validateStep1() {
  const fields = [...step1.querySelectorAll('input, select')].filter((el) => !el.closest('[hidden]'));
  for (const field of fields) {
    if (!field.checkValidity()) {
      field.reportValidity();
      return false;
    }
  }
  const latitude = parseCoordinate(form.elements.latitud.value, 90);
  const longitude = parseCoordinate(form.elements.longitud.value, 180);
  if (latitude === false || longitude === false || ((latitude === null) !== (longitude === null))) {
    showError(step1Error, 'Ingresá latitud y longitud válidas. La latitud va de -90 a 90 y la longitud de -180 a 180.');
    return false;
  }
  return true;
}

continueButton.addEventListener('click', () => {
  step1Error.hidden = true;
  if (!validateStep1()) return;
  setStep(2);
});

backButton.addEventListener('click', () => setStep(1));

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (step2.hidden) {
    continueButton.click();
    return;
  }
  await registerWithPassword();
});

function payload(emailOverride = '') {
  const values = new FormData(form);
  const email = (emailOverride || String(values.get('email') || '')).trim();
  const phone = String(values.get('telefono') || '').trim();
  const latitude = parseCoordinate(String(values.get('latitud') || ''), 90);
  const longitude = parseCoordinate(String(values.get('longitud') || ''), 180);
  return {
    razonSocial: String(values.get('razonSocial') || '').trim(),
    cuit: String(values.get('cuit') || '').trim(),
    tipo: values.get('tipo'),
    rubro: String(values.get('rubro') || '').trim(),
    direccion: {
      calle1: String(values.get('calle') || '').trim(),
      altura: Number(values.get('altura')),
      ciudadNombre: String(values.get('ciudad') || '').trim(),
      provinciaNombre: String(values.get('provincia') || '').trim(),
      paisNombre: String(values.get('pais') || '').trim(),
      latitud: latitude,
      longitud: longitude,
    },
    medioPredeterminado: { medio: 'EMAIL', valor: email },
    mediosDeContacto: [
      ...(email ? [{ medio: 'EMAIL', valor: email }] : []),
      ...(phone ? [{ medio: 'SMS', valor: phone }] : []),
    ],
  };
}

async function registerWithPassword() {
  step2Error.hidden = true;
  const emailInput = form.elements.email;
  const password = form.elements.password.value;
  const confirmation = form.elements.confirmacion.value;

  if (!emailInput.value.trim() || !emailInput.checkValidity()) {
    showError(step2Error, 'Ingresá un correo institucional válido.');
    emailInput.focus();
    return;
  }
  if (!password || password.length < 8 || password !== confirmation) {
    showError(step2Error, 'La contraseña debe tener al menos 8 caracteres y coincidir con la confirmación.');
    form.elements.password.focus();
    return;
  }

  setBusy(submitButton, true);
  try {
    await api.post('/api/auth/registro/entidad', { datos: payload(), password });
    location.assign(`/portal/login.html?email=${encodeURIComponent(emailInput.value.trim())}`);
  } catch (error) {
    showError(step2Error, error?.response?.data?.message || error?.response?.data || 'No se pudo crear la cuenta. Revisá los datos.');
    setBusy(submitButton, false);
  }
}

async function registerWithGoogle(token) {
  step2Error.hidden = true;
  try {
    const googleEmail = extractGoogleEmail(token);
    const { data } = await api.post('/api/auth/social/google/registro-entidad', {
      token,
      datos: payload(googleEmail),
    });
    saveSession(data.token, { ...data.user, id: String(data.user.id) });
    location.assign('/portal/entidad-necesidades.html');
  } catch (error) {
    showError(step2Error, error?.response?.data?.message || error?.response?.data || 'No se pudo crear la cuenta con Google. Revisá los datos.');
  }
}

function parseCoordinate(value, max) {
  if (!value.trim()) return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= -max && number <= max ? number : false;
}

function showError(target, message) {
  target.textContent = typeof message === 'string' ? message : 'No se pudo crear la cuenta. Revisá los datos.';
  target.hidden = false;
}

function setBusy(button, busy) {
  button.disabled = busy;
  button.textContent = busy ? 'Creando cuenta…' : 'Crear cuenta';
}
