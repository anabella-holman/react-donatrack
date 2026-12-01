import Handlebars from 'handlebars';
import { api } from './shared/api.js';
import { clearSession, readSession } from './shared/session.js';
import shellSource from './templates/entity-shell.hbs?raw';
import needsSource from './templates/entity-needs.hbs?raw';
import needTypeFieldsSource from './templates/entity-need-type-fields.hbs?raw';
import numberStepperSource from './templates/number-stepper.hbs?raw';
import alertsSource from './templates/entity-alerts.hbs?raw';
import alertItemsSource from './templates/entity-alert-items.hbs?raw';
import './styles.css';

Handlebars.registerPartial('numberStepper', numberStepperSource);
Handlebars.registerPartial('needTypeFields', needTypeFieldsSource);
const renderNeedTypeFields = Handlebars.compile(needTypeFieldsSource);

const DEFAULT_QUANTITY = 1;
const DEFAULT_RECURRENCE_DAYS = 7;

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

const session = readSession();
if (!session || session.user.role !== 'ENTIDAD_BENEFICIARIA') {
  const returnTo = `${location.pathname}${location.search}${location.hash}`;
  location.replace(`/portal/login.html?returnTo=${encodeURIComponent(returnTo)}`);
} else {
  render();
}

function render() {
  const alertsPage = location.pathname.endsWith('/entidad-avisos.html');
  const templateData = alertsPage ? {} : {
    cantidad: DEFAULT_QUANTITY,
    tipoNecesidad: 'RECURRENTE',
    isRecurring: true,
    minDate: todayIso(),
    fechaLimite: '',
    diasRecurrencia: DEFAULT_RECURRENCE_DAYS,
    causa: '',
  };
  document.querySelector('#app').innerHTML = Handlebars.compile(shellSource)({
    user: { name: session.user.name || 'Usuario', email: session.user.email || '' },
    active: { needs: !alertsPage, alerts: alertsPage },
    content: Handlebars.compile(alertsPage ? alertsSource : needsSource)(templateData),
  });
  bindShell(alertsPage ? loadAlerts : loadNeeds);
  if (alertsPage) loadAlerts();
  else { bindForm(); loadNeeds(); }
}

function bindShell(refresh) {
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
    location.assign('/portal/login.html');
  });
  document.querySelector('[data-refresh]')?.addEventListener('click', refresh);
}

async function loadAlerts() {
  const container = document.querySelector('#entity-alerts');
  container.innerHTML = '<p role="status">Cargando avisos…</p>';
  try {
    const [{ data: alerts }, { data: donations }] = await Promise.all([
      api.get('/entidades/me/avisos'), api.get('/entidades/me/donaciones'),
    ]);
    const items = (Array.isArray(alerts) ? alerts : []).map((alert) => {
      const sid = String(alert.segmentoId ?? '');
      const donation = (Array.isArray(donations) ? donations : []).find((d) => d.segmentos?.some((s) => String(s.id) === sid));
      const segment = donation?.segmentos?.find((s) => String(s.id) === sid);
      return { ...alert, donationId: donation?.id, segmentId: sid,
        fechaLabel: alert.fecha ? new Date(alert.fecha).toLocaleString('es-AR') : '',
        donationDescription: donation?.descripcion || 'Donación recibida', donor: donation?.donante || 'Donante',
        itemDescription: [segment?.subcategoria, segment?.categoria].filter(Boolean).join(' · '),
        quantity: segment ? `${segment.cantidad} ${segment.unidad || 'unidades'}` : '',
        state: segment?.estado?.replaceAll('_', ' ') || '',
        canConfirm: segment?.puedeConfirmarRecepcion && segment.estado === 'EN_TRASLADO',
        confirmed: segment?.estado === 'ENTREGADA', hasDelivery: Boolean(donation && segment) };
    });
    container.innerHTML = Handlebars.compile(alertItemsSource)({ alerts: items });
    container.querySelectorAll('[data-confirm-reception]').forEach((button) => button.addEventListener('click', () => confirmReception(button)));
  } catch {
    container.innerHTML = '<p class="form-error" role="alert">No se pudieron cargar tus avisos. <button class="button button-quiet" data-retry>Reintentar</button></p>';
    container.querySelector('[data-retry]').addEventListener('click', loadAlerts);
  }
}

async function confirmReception(button) {
  const originalLabel = button.textContent;
  button.disabled = true;
  button.textContent = 'Confirmando…';
  try {
    await api.post(`/entidades/me/donaciones/${button.dataset.donationId}/segmentos/${button.dataset.segmentId}/recepcion`, new FormData(), { headers: { 'Content-Type': 'multipart/form-data' } });
    await loadAlerts();
    const feedback = document.querySelector('#alerts-feedback');
    if (feedback) { feedback.textContent = 'Recepción confirmada. Se notificó al donante.'; feedback.hidden = false; }
  } catch {
    button.disabled = false;
    button.textContent = originalLabel;
    const feedback = document.querySelector('#alerts-feedback');
    if (feedback) { feedback.textContent = 'No se pudo confirmar la recepción. Actualizá e intentá de nuevo.'; feedback.hidden = false; }
  }
}

function bindSteppers(root) {
  root.querySelectorAll('[data-stepper]').forEach((stepper) => {
    const input = stepper.querySelector('input[type="number"]');
    const decrement = stepper.querySelector('[data-stepper-action="decrement"]');
    const increment = stepper.querySelector('[data-stepper-action="increment"]');
    const min = Number(input.min) || 1;
    const sync = () => {
      const current = parseInt(input.value, 10);
      decrement.disabled = !Number.isNaN(current) && current <= min;
    };
    const updateBy = (delta) => {
      const current = parseInt(input.value, 10);
      const base = Number.isNaN(current) ? min : current;
      const next = Math.max(min, base + delta);
      input.value = String(next);
      sync();
      input.dispatchEvent(new Event('input', { bubbles: true }));
    };
    decrement.addEventListener('click', () => updateBy(-1));
    increment.addEventListener('click', () => updateBy(1));
    input.addEventListener('input', sync);
    input.addEventListener('change', () => {
      const current = parseInt(input.value, 10);
      if (!Number.isNaN(current) && current < min) input.value = String(min);
      sync();
    });
    sync();
  });
}

function bindForm() {
  const form = document.querySelector('#need-form');
  const typeInput = form.elements.tipoNecesidad;
  const tabs = [...form.querySelectorAll('[role="tab"][data-need-type]')];
  const panel = document.querySelector('#need-type-panel');
  const createDraft = () => ({
    RECURRENTE: { fechaLimite: '', diasRecurrencia: DEFAULT_RECURRENCE_DAYS },
    EXTRAORDINARIA: { fechaLimite: '', causa: '' },
  });
  let draft = createDraft();

  const saveCurrentDraft = () => {
    const currentType = typeInput.value;
    const deadlineInput = panel.querySelector('[name="fechaLimite"]');
    if (deadlineInput) draft[currentType].fechaLimite = deadlineInput.value;
    if (currentType === 'RECURRENTE') {
      const daysInput = panel.querySelector('[name="diasRecurrencia"]');
      if (daysInput) draft.RECURRENTE.diasRecurrencia = daysInput.value;
    } else {
      const causeInput = panel.querySelector('[name="causa"]');
      if (causeInput) draft.EXTRAORDINARIA.causa = causeInput.value;
    }
  };

  const selectType = (nextType, { preserveDraft = true, focusTab = false } = {}) => {
    if (preserveDraft) saveCurrentDraft();
    typeInput.value = nextType;
    const isRecurring = nextType === 'RECURRENTE';
    tabs.forEach((tab) => {
      const active = tab.dataset.needType === nextType;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      if (active) {
        panel.setAttribute('aria-labelledby', tab.id);
        if (focusTab) tab.focus();
      }
    });
    panel.innerHTML = renderNeedTypeFields({
      isRecurring,
      minDate: todayIso(),
      fechaLimite: draft[nextType].fechaLimite,
      diasRecurrencia: draft.RECURRENTE.diasRecurrencia,
      causa: draft.EXTRAORDINARIA.causa,
    });
    bindSteppers(panel);
  };

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => {
      if (tab.dataset.needType !== typeInput.value) selectType(tab.dataset.needType);
    });
    tab.addEventListener('keydown', (event) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      let nextIndex = index;
      if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
      if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
      if (event.key === 'Home') nextIndex = 0;
      if (event.key === 'End') nextIndex = tabs.length - 1;
      selectType(tabs[nextIndex].dataset.needType, { focusTab: true });
    });
  });

  bindSteppers(form);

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
      form.elements.cantidad.value = String(DEFAULT_QUANTITY);
      form.elements.cantidad.dispatchEvent(new Event('input', { bubbles: true }));
      draft = createDraft();
      selectType('RECURRENTE', { preserveDraft: false });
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
