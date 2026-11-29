import Handlebars from 'handlebars';
import { api } from './shared/api.js';
import template from './templates/logistica-activacion.hbs?raw';
import './styles.css';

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
    location.assign(`/sin-react/login.html?staff=true&email=${encodeURIComponent(email)}`);
  } catch (error) {
    const body = error?.response?.data;
    message.textContent = (typeof body === 'string' && body.trim() ? body : body?.detail || body?.message)
      || error?.message
      || 'No se pudo activar la cuenta. Verificá que administración haya autorizado tu correo.';
    message.hidden = false;
    message.setAttribute('role', 'alert');
    submit.disabled = false;
    submit.textContent = 'Activar cuenta';
  }
});
