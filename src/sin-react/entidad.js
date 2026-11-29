import Handlebars from 'handlebars';
import { api } from './shared/api.js';
import { clearSession, readSession } from './shared/session.js';
import shellSource from './templates/entity-shell.hbs?raw';
import needsSource from './templates/entity-needs.hbs?raw';
import './styles.css';

const session = readSession();
if (!session || session.user.role !== 'ENTIDAD_BENEFICIARIA') {
  const returnTo = `${location.pathname}${location.search}${location.hash}`;
  location.replace(`/sin-react/login.html?returnTo=${encodeURIComponent(returnTo)}`);
} else {
  render();
}

function render() {
  document.querySelector('#app').innerHTML = Handlebars.compile(shellSource)({
    user: { name: session.user.name || 'Usuario', email: session.user.email || '' },
    active: { needs: true },
    content: Handlebars.compile(needsSource)({}),
  });
  bindShell();
  bindForm();
  loadNeeds();
}

function bindShell() {
  const toggle = document.querySelector('.menu-toggle');
  const sidebar = document.querySelector('#dashboard-nav');
  toggle.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') !== 'true';
    toggle.setAttribute('aria-expanded', String(open));
    sidebar.classList.toggle('is-open', open);
  });
  document.querySelector('[data-logout]').addEventListener('click', async () => {
    try { await api.post('/api/auth/logout'); } catch { /* Se limpia la sesión local incluso si el servidor no responde. */ }
    clearSession();
    location.assign('/sin-react/login.html');
  });
  document.querySelector('[data-refresh]').addEventListener('click', loadNeeds);
}

function bindForm() {
  const form = document.querySelector('#need-form');
  const type = form.elements.tipoNecesidad;
  const dateLabel = document.querySelector('#deadline-label');
  const recurrence = document.querySelector('[data-extra="recurrence"]');
  const cause = document.querySelector('[data-extra="cause"]');
  type.addEventListener('change', () => {
    const recurring = type.value === 'RECURRENTE';
    recurrence.hidden = !recurring;
    recurrence.querySelector('input').required = recurring;
    cause.hidden = recurring;
    cause.querySelector('input').required = !recurring;
    dateLabel.textContent = recurring ? 'Fecha del próximo período' : 'Fecha límite';
  });
  form.elements.fechaLimite.min = new Date().toISOString().slice(0, 10);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const submit = form.querySelector('[type="submit"]');
    submit.disabled = true;
    clearError();
    const values = new FormData(form);
    const payload = {
      entidadBeneficiariaId: 0,
      subCategoriaNombre: values.get('subCategoriaNombre').trim(),
      cantidad: Number(values.get('cantidad')),
      fechaLimite: values.get('fechaLimite'),
      tipoNecesidad: values.get('tipoNecesidad'),
    };
    if (payload.tipoNecesidad === 'RECURRENTE') payload.diasRecurrencia = Number(values.get('diasRecurrencia'));
    else payload.causa = values.get('causa').trim();
    try {
      await api.post('/api/necesidades/me', payload);
      form.reset();
      type.dispatchEvent(new Event('change'));
      await loadNeeds();
    } catch {
      showError('No se pudo guardar la necesidad. Revisá los datos e intentá de nuevo.');
    } finally { submit.disabled = false; }
  });
}

async function loadNeeds() {
  const container = document.querySelector('#needs-list');
  container.innerHTML = '<p role="status">Cargando necesidades…</p>';
  try {
    const { data } = await api.get('/api/necesidades/me');
    if (!data.length) {
      container.innerHTML = '<p class="empty-message">Todavía no cargaste necesidades.</p>';
      return;
    }
    const template = Handlebars.compile(`{{#each needs}}<article class="dashboard-panel"><div class="segment-heading"><div><h3>{{subCategoriaNombre}}</h3><p>{{cantidadCubierta}} de {{cantidadSolicitada}} cubiertas · {{frequency}}</p></div><span class="status-badge {{#unless activa}}status-muted{{/unless}}">{{status}}</span></div></article>{{/each}}`);
    container.innerHTML = template({ needs: data.map((need) => ({
      ...need,
      status: need.activa ? 'Activa' : need.estado,
      frequency: need.tipoNecesidad === 'RECURRENTE' ? `cada ${need.diasRecurrencia} días` : need.causa,
    })) });
  } catch {
    container.innerHTML = '<p class="form-error" role="alert">No se pudieron cargar tus necesidades. <button class="button button-quiet" data-retry>Reintentar</button></p>';
    container.querySelector('[data-retry]').addEventListener('click', loadNeeds);
  }
}

function showError(message) {
  const error = document.querySelector('#need-error');
  error.textContent = message;
  error.hidden = false;
}
function clearError() { document.querySelector('#need-error').hidden = true; }
