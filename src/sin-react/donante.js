import Handlebars from 'handlebars';
import { api } from './shared/api.js';
import { clearSession, readSession } from './shared/session.js';
import shellSource from './templates/donor-shell.hbs?raw';
import activitySource from './templates/donor-activity.hbs?raw';
import donationsSource from './templates/donor-donations.hbs?raw';
import missionsSource from './templates/donor-missions.hbs?raw';
import alertsSource from './templates/donor-alerts.hbs?raw';
import './styles.css';

const session = readSession();
if (!session || session.user.role !== 'DONANTE') {
  const returnTo = `${location.pathname}${location.search}${location.hash}`;
  location.replace(`/sin-react/login.html?returnTo=${encodeURIComponent(returnTo)}`);
} else {
  start();
}

async function start() {
  const page = location.pathname.split('/').pop();
  const kind = page === 'donante-donaciones.html' ? 'donations'
    : page === 'donante-misiones.html' ? 'missions'
      : page === 'donante-avisos.html' ? 'alerts' : 'activity';
  const sources = { activity: activitySource, donations: donationsSource, missions: missionsSource, alerts: alertsSource };
  const contentTemplate = Handlebars.compile(sources[kind]);
  const shellTemplate = Handlebars.compile(shellSource);
  let appData;
  let missionData = [];

  document.querySelector('#app').innerHTML = shellTemplate({
    user: { name: session.user.name || 'Usuario', email: session.user.email || '' },
    active: { [kind]: true },
    content: '<p class="status-message" role="status">Cargando tu información…</p>',
  });
  bindShell();

  async function load() {
    const data = await loadData(kind);
    if (kind === 'missions') missionData = await request('/incentivos/misiones');
    appData = data;
    renderContent();
  }

  function renderContent() {
    const view = prepareView(kind, appData, missionData);
    document.querySelector('.dashboard-content').innerHTML = contentTemplate(view);
    bindPage();
  }

  try { await load(); } catch { showLoadError(); }

  function bindPage() {
    document.querySelector('[data-refresh]').addEventListener('click', async (event) => {
      const button = event.currentTarget;
      button.disabled = true;
      try { await load(); } catch { showLoadError(); }
      finally { button.disabled = false; }
    });
    if (kind === 'donations') bindDonationFilters();
    if (kind === 'missions') {
      document.querySelector('[data-visibility]')?.addEventListener('change', async (event) => {
        const input = event.currentTarget;
        input.disabled = true;
        try {
          await api.put('/donantes/me/insignias', { visible: input.checked });
          appData.perfil.visibilidadInsignia = input.checked;
        } catch {
          input.checked = !input.checked;
          showInlineError('No se pudo actualizar la visibilidad de tu insignia.');
        } finally { input.disabled = false; }
      });
    }
  }

  function bindDonationFilters() {
    const controls = [...document.querySelectorAll('[data-filter]')];
    const update = () => {
      const values = [...document.querySelectorAll('[data-filter]')].map((control) => control.value);
      const [estado, category, subcategory] = values;
      const filtered = appData.flatMap((donation) => {
        const segments = donation.segmentos.filter((segment) =>
          (!estado || segment.estado === estado) && (!category || segment.categoria === category) && (!subcategory || segment.subcategoria === subcategory));
        return segments.length ? [{ ...donation, segmentos: segments }] : [];
      });
      const current = { ...prepareView('donations', appData), donations: filtered };
      document.querySelector('.dashboard-content').innerHTML = contentTemplate(current);
      [...document.querySelectorAll('[data-filter]')].forEach((control, index) => { control.value = values[index]; });
      bindDonationFilters();
    };
    controls.forEach((control) => control.addEventListener('change', (event) => {
      if (event.currentTarget.dataset.filter === 'category') {
        const subcategories = unique(appData.flatMap((donation) => donation.segmentos)
          .filter((segment) => !event.currentTarget.value || segment.categoria === event.currentTarget.value)
          .map((segment) => segment.subcategoria).filter(Boolean));
        const select = document.querySelector('[data-filter="subcategory"]');
        select.replaceChildren(new Option('Todas las subcategorías', ''), ...subcategories.map((value) => new Option(value, value)));
      }
      update();
    }));
    if (location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView({ block: 'start' });
  }

  function bindShell() {
    const toggle = document.querySelector('.menu-toggle');
    const nav = document.querySelector('#dashboard-nav');
    toggle.addEventListener('click', () => {
      const open = toggle.getAttribute('aria-expanded') !== 'true';
      toggle.setAttribute('aria-expanded', String(open));
      nav.classList.toggle('is-open', open);
    });
    document.querySelector('[data-logout]').addEventListener('click', async () => {
      try { await api.post('/api/auth/logout'); } catch { /* La sesión local se limpia aunque el servidor no responda. */ }
      clearSession();
      location.assign('/sin-react/login.html');
    });
  }

  function showLoadError() {
    document.querySelector('.dashboard-content').innerHTML = '<div class="dashboard-panel"><p class="form-error" role="alert">No pudimos cargar la información. Revisá tu conexión e intentá actualizar.</p><button class="button button-outline" data-refresh>Actualizar</button></div>';
    document.querySelector('[data-refresh]').addEventListener('click', async () => {
      try { await load(); } catch { showLoadError(); }
    });
  }

  function showInlineError(message) {
    const alert = document.createElement('p');
    alert.className = 'form-error';
    alert.setAttribute('role', 'alert');
    alert.textContent = message;
    document.querySelector('.dashboard-content').prepend(alert);
  }
}

async function loadData(kind) {
  if (kind === 'activity' || kind === 'missions') return request('/donantes/me');
  if (kind === 'donations') return request('/donantes/me/donaciones');
  return request('/api/notificaciones/me');
}

async function request(path) {
  const { data } = await api.get(path);
  return data;
}

function prepareView(kind, data, missions = []) {
  if (kind === 'activity') return { summary: data };
  if (kind === 'donations') return {
    filters: {
      states: unique(data.flatMap((donation) => donation.segmentos.map((segment) => segment.estado)).filter(Boolean)),
      categories: unique(data.flatMap((donation) => donation.segmentos.map((segment) => segment.categoria)).filter(Boolean)),
      subcategories: unique(data.flatMap((donation) => donation.segmentos.map((segment) => segment.subcategoria)).filter(Boolean)),
    },
    donations: data.map((donation) => ({
      ...donation,
      fechaIngreso: dateTime(donation.fechaIngreso, false),
      segmentos: donation.segmentos.map((segment) => ({
        ...segment,
        estado: stateLabel(segment.estado),
        subcategoria: segment.subcategoria || 'Bienes donados',
        eventos: (segment.eventos || []).map((event) => ({ ...event, estado: stateLabel(event.estado), fecha: dateTime(event.fecha) })),
        comprobante: segment.comprobante ? { ...segment.comprobante, fechaEntrega: dateTime(segment.comprobante.fechaEntrega) } : null,
      })),
    })),
  };
  if (kind === 'missions') return { profile: data.perfil, humana: data.humana, missions };
  return { alerts: data.map((alert) => ({ ...alert, fecha: dateTime(alert.fecha), donationId: alert.mensaje?.match(/#donacion-(\d+)/)?.[1] })) };
}

function unique(values) { return [...new Set(values)]; }
function dateTime(value, includeTime = true) {
  if (!value || Number.isNaN(new Date(value).getTime())) return '';
  return new Date(value).toLocaleString('es-AR', includeTime ? undefined : { dateStyle: 'short' });
}
function stateLabel(value) {
  return String(value || '').replaceAll('_', ' ').toLowerCase().replace(/(^|\s)\S/g, (letter) => letter.toUpperCase());
}
