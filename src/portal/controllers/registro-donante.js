import Handlebars from 'handlebars';
import { api } from '../models/api.js';
import { extractGoogleEmail } from '../models/google.js';
import { saveSession } from '../models/session.js';
import { bindDonanteFormControls, buildDonantePayload, validateDonanteExtraFields } from '../models/donante-form.js';
import { bindTwoStepWizard } from './ui.js';
import donanteCamposSource from '../views/templates/donante-campos.hbs?raw';
import accountStepSource from '../views/templates/account-step.hbs?raw';
import templateSource from '../views/templates/registro-donante.hbs?raw';
import '../views/styles/index.css';

Handlebars.registerPartial('donanteCampos', donanteCamposSource);
Handlebars.registerPartial('accountStep', accountStepSource);
document.querySelector('#app').innerHTML = Handlebars.compile(templateSource)({});

const form = document.querySelector('#donante-form');
const step1Error = document.querySelector('#step-1-error');

const controls = bindDonanteFormControls(form, {
  onTypeChange: () => {
    step1Error.hidden = true;
  },
});

bindTwoStepWizard({
  form,
  step1: document.querySelector('#donante-step-1'),
  step2: document.querySelector('#donante-step-2'),
  step1Error,
  step2Error: document.querySelector('#registration-error'),
  continueButton: document.querySelector('#continue-registration'),
  backButton: document.querySelector('#edit-registration'),
  submitButton: document.querySelector('#password-registration'),
  googleTarget: document.querySelector('#google-registration'),
  validateStep1Extra: () => validateDonanteExtraFields(form, controls.getType()),
  onSubmitPassword: async ({ email, password }) => {
    const tipo = controls.getType();
    await api.post('/api/auth/registro/donante', {
      tipo,
      datos: buildDonantePayload(form, tipo),
      password,
    });
    location.assign(`/portal/login.html?email=${encodeURIComponent(email)}`);
  },
  onSubmitGoogle: async (token) => {
    const tipo = controls.getType();
    const { data } = await api.post('/api/auth/social/google/registro-donante', {
      token,
      tipo,
      datos: buildDonantePayload(form, tipo, extractGoogleEmail(token)),
    });
    saveSession(data.token, { ...data.user, id: String(data.user.id) });
    location.assign('/portal/donante-actividad.html');
  },
});
