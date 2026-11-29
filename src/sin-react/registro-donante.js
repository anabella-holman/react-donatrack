import Handlebars from 'handlebars';
import { api } from './shared/api.js';
import { renderGoogleButton } from './shared/google.js';
import { saveSession } from './shared/session.js';
import templateSource from './templates/registro-donante.hbs?raw';
import './styles.css';

const render = Handlebars.compile(templateSource);
document.querySelector('#app').innerHTML = render({});

const form = document.querySelector('#donor-form');
const errorBox = document.querySelector('#registration-error');
const continueButton = document.querySelector('#continue-registration');
const options = document.querySelector('#registration-options');
let tipo = 'humano';

form.elements.tipo.forEach((radio) => radio.addEventListener('change', () => {
  tipo = radio.value;
  form.querySelectorAll('[data-kind]').forEach((group) => {
    const active = group.dataset.kind === tipo;
    group.hidden = !active;
    group.querySelectorAll('input').forEach((input) => {
      input.required = active && ['nombre', 'apellido', 'documento', 'edad', 'razonSocial', 'cuit', 'rubro'].includes(input.name);
    });
  });
  options.hidden = true;
  continueButton.hidden = false;
}));

continueButton.addEventListener('click', () => {
  errorBox.hidden = true;
  const password = form.elements.password.value;
  const confirmation = form.elements.confirmacion.value;
  if (!form.reportValidity()) return;
  if (password && (password.length < 8 || password !== confirmation)) {
    showError('La contraseña debe tener al menos 8 caracteres y coincidir con la confirmación.');
    return;
  }
  const values = new FormData(form);
  const phone = values.get('telefono').trim();
  if (values.get('canal') !== 'EMAIL' && !phone) {
    showError('Ingresá un teléfono para usar WhatsApp o mensajes de texto como canal preferido.');
    return;
  }
  const representative = ['representanteNombre', 'representanteApellido', 'representanteDocumento'].map((name) => values.get(name)?.trim() || '');
  if (tipo === 'juridico' && representative.some(Boolean) && (representative.some((part) => !part) || !/^\d+$/.test(representative[2]))) {
    showError('Completá el nombre, apellido y documento de la persona representante.');
    return;
  }
  options.hidden = false;
  continueButton.hidden = true;
  if (!password) document.querySelector('#password-registration').hidden = true;
  else document.querySelector('#password-registration').hidden = false;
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

function createPayload() {
  const values = new FormData(form);
  const email = values.get('email').trim();
  const phone = values.get('telefono').trim();
  const preferred = values.get('canal');
  const contacts = [{ medio: 'EMAIL', valor: email }];
  if (phone) contacts.push({ medio: preferred === 'WHATSAPP' ? 'WHATSAPP' : 'SMS', valor: phone });

  const datos = {
    mediosDeContacto: contacts,
    medioPredeterminado: { medio: preferred, valor: preferred === 'EMAIL' ? email : phone },
  };
  if (tipo === 'humano') {
    Object.assign(datos, {
      nombre: values.get('nombre').trim(),
      apellido: values.get('apellido').trim(),
      nroDocumento: values.get('documento').trim(),
      edad: Number(values.get('edad')),
      genero: values.get('genero').trim(),
    });
  } else {
    Object.assign(datos, {
      razonSocial: values.get('razonSocial').trim(),
      cuit: values.get('cuit').trim(),
      rubro: values.get('rubro').trim(),
      tipo: values.get('organizacion'),
      representantes: values.get('representanteNombre').trim() ? [{
        nombre: values.get('representanteNombre').trim(),
        apellido: values.get('representanteApellido').trim(),
        nroDocumento: Number(values.get('representanteDocumento')),
      }] : [],
    });
  }
  const street = values.get('calle').trim();
  if (street) {
    datos.direccion = {
      calle1: street,
      altura: Number(values.get('altura')) || 0,
      sinAltura: !values.get('altura'),
      ciudadNombre: values.get('ciudad').trim(),
      provinciaNombre: values.get('provincia').trim(),
      paisNombre: values.get('pais').trim(),
    };
  }
  return datos;
}

async function registerWithPassword() {
  const button = document.querySelector('#password-registration');
  setBusy(button, true);
  try {
    const values = new FormData(form);
    await api.post('/api/auth/registro/donante', { tipo, datos: createPayload(), password: values.get('password') });
    location.assign(`/sin-react/login.html?email=${encodeURIComponent(values.get('email'))}`);
  } catch (error) {
    showError(error?.response?.data?.message || error?.response?.data || 'No se pudo crear la cuenta. Revisá los datos.');
    setBusy(button, false);
  }
}

async function registerWithGoogle(token) {
  try {
    const { data } = await api.post('/api/auth/social/google/registro-donante', { token, tipo, datos: createPayload() });
    saveSession(data.token, { ...data.user, id: String(data.user.id) });
    location.assign('/sin-react/donante-actividad.html');
  } catch (error) {
    showError(error?.response?.data?.message || error?.response?.data || 'No se pudo crear la cuenta con Google. Revisá los datos.');
  }
}

function showError(message) {
  errorBox.textContent = typeof message === 'string' ? message : 'No se pudo crear la cuenta. Revisá los datos.';
  errorBox.hidden = false;
}

function setBusy(button, busy) {
  button.disabled = busy;
  if (busy) button.textContent = 'Creando cuenta…';
}
