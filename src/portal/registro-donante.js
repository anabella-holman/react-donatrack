import Handlebars from 'handlebars';
import { api } from './shared/api.js';
import { extractGoogleEmail, renderGoogleButton } from './shared/google.js';
import { saveSession } from './shared/session.js';
import { bindDonorFormControls, buildDonorPayload, validateDonorExtraFields } from './shared/donor-form.js';
import donorFieldsSource from './templates/donor-fields.hbs?raw';
import templateSource from './templates/registro-donante.hbs?raw';
import './styles.css';

Handlebars.registerPartial('donorFields', donorFieldsSource);
const render = Handlebars.compile(templateSource);
document.querySelector('#app').innerHTML = render({});

const form = document.querySelector('#donor-form');
const step1 = document.querySelector('#donor-step-1');
const step2 = document.querySelector('#donor-step-2');
const step1Error = document.querySelector('#step-1-error');
const step2Error = document.querySelector('#registration-error');
const continueButton = document.querySelector('#continue-registration');
const backButton = document.querySelector('#edit-registration');
const submitButton = document.querySelector('#password-registration');

const controls = bindDonorFormControls(form, {
  onTypeChange: () => {
    step1Error.hidden = true;
  },
});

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
  const extraError = validateDonorExtraFields(form, controls.getType());
  if (extraError) {
    showError(step1Error, extraError);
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

async function registerWithPassword() {
  step2Error.hidden = true;
  const emailInput = form.elements.email;
  const password = form.elements.password.value;
  const confirmation = form.elements.confirmacion.value;

  if (!emailInput.value.trim() || !emailInput.checkValidity()) {
    showError(step2Error, 'Ingresá un correo electrónico válido.');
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
    const tipo = controls.getType();
    await api.post('/api/auth/registro/donante', {
      tipo,
      datos: buildDonorPayload(form, tipo),
      password,
    });
    location.assign(`/portal/login.html?email=${encodeURIComponent(emailInput.value.trim())}`);
  } catch (error) {
    showError(step2Error, error?.response?.data?.message || error?.response?.data || 'No se pudo crear la cuenta. Revisá los datos.');
    setBusy(submitButton, false);
  }
}

async function registerWithGoogle(token) {
  step2Error.hidden = true;
  try {
    const tipo = controls.getType();
    const googleEmail = extractGoogleEmail(token);
    const { data } = await api.post('/api/auth/social/google/registro-donante', {
      token,
      tipo,
      datos: buildDonorPayload(form, tipo, googleEmail),
    });
    saveSession(data.token, { ...data.user, id: String(data.user.id) });
    location.assign('/portal/donante-actividad.html');
  } catch (error) {
    showError(step2Error, error?.response?.data?.message || error?.response?.data || 'No se pudo crear la cuenta con Google. Revisá los datos.');
  }
}

function showError(target, message) {
  target.textContent = typeof message === 'string' ? message : 'No se pudo completar el registro. Revisá los datos.';
  target.hidden = false;
}

function setBusy(button, busy) {
  button.disabled = busy;
  button.textContent = busy ? 'Creando cuenta…' : 'Crear cuenta';
}
