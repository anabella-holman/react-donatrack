import Handlebars from 'handlebars';
import { api } from '../models/api.js';
import { extractGoogleEmail } from '../models/google.js';
import { saveSession } from '../models/session.js';
import { bindTwoStepWizard } from './ui.js';
import accountStepSource from '../views/templates/account-step.hbs?raw';
import templateSource from '../views/templates/registro-entidad.hbs?raw';
import '../views/styles/index.css';

Handlebars.registerPartial('accountStep', accountStepSource);
document.querySelector('#app').innerHTML = Handlebars.compile(templateSource)({});

const form = document.querySelector('#entidad-beneficiaria-form');

bindTwoStepWizard({
  form,
  step1: document.querySelector('#entidad-beneficiaria-step-1'),
  step2: document.querySelector('#entidad-beneficiaria-step-2'),
  step1Error: document.querySelector('#step-1-error'),
  step2Error: document.querySelector('#registration-error'),
  continueButton: document.querySelector('#continue-registration'),
  backButton: document.querySelector('#edit-registration'),
  submitButton: document.querySelector('#password-registration'),
  googleTarget: document.querySelector('#google-registration'),
  invalidEmailMessage: 'Ingresá un correo institucional válido.',
  validateStep1Extra: () => {
    const latitude = parseCoordinate(form.elements.latitud.value, 90);
    const longitude = parseCoordinate(form.elements.longitud.value, 180);
    if (latitude === false || longitude === false || ((latitude === null) !== (longitude === null))) {
      return 'Ingresá latitud y longitud válidas. La latitud va de -90 a 90 y la longitud de -180 a 180.';
    }
    return '';
  },
  onSubmitPassword: async ({ email, password }) => {
    await api.post('/api/auth/registro/entidad', { datos: payload(), password });
    location.assign(`/portal/login.html?email=${encodeURIComponent(email)}`);
  },
  onSubmitGoogle: async (token) => {
    const { data } = await api.post('/api/auth/social/google/registro-entidad', {
      token,
      datos: payload(extractGoogleEmail(token)),
    });
    saveSession(data.token, { ...data.user, id: String(data.user.id) });
    location.assign('/portal/entidad-necesidades.html');
  },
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

function parseCoordinate(value, max) {
  if (!value.trim()) return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= -max && number <= max ? number : false;
}
