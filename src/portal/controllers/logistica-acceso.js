import Handlebars from 'handlebars';
import { api } from '../models/api.js';
import { errorMessage } from './ui.js';
import template from '../views/templates/logistica-activacion.hbs?raw';
import '../views/styles/index.css';

document.querySelector('#app').innerHTML = Handlebars.compile(template)();

const form = document.querySelector('#logistics-activation-form');
const message = document.querySelector('#activation-message');
const submit = form.querySelector('[type="submit"]');

form.addEventListener('submit', async event => {
  event.preventDefault();
  message.hidden = true;
  submit.disabled = true;
  submit.textContent = 'Activando cuenta…';
  const data = new FormData(form);
  const email = String(data.get('email') || '').trim();
  try {
    await api.post('/api/auth/registro/logistica', {
      email,
      password: data.get('password'),
    });
    location.assign(`/portal/login.html?staff=true&email=${encodeURIComponent(email)}`);
  } catch (error) {
    message.textContent = errorMessage(error, 'No se pudo activar la cuenta. Verificá que administración haya autorizado tu correo.');
    message.hidden = false;
    message.setAttribute('role', 'alert');
    submit.disabled = false;
    submit.textContent = 'Activar cuenta';
  }
});
