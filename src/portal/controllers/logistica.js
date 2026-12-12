import Handlebars from 'handlebars';
import { api } from '../models/api.js';
import { clasificarRecorridos } from '../models/logistica.js';
import { hasRole, readSession } from '../models/session.js';
import { bindDashboardShell, errorMessage, setButtonLoading } from './ui.js';
import shellTemplate from '../views/templates/logistica-panel.hbs?raw';
import viewTemplate from '../views/templates/logistica-view.hbs?raw';
import segmentoTituloTemplate from '../views/templates/segmento-titulo.hbs?raw';
import '../views/styles/index.css';

Handlebars.registerPartial('segmentoTitulo', segmentoTituloTemplate.trim());
const renderShell = Handlebars.compile(shellTemplate);
const renderView = Handlebars.compile(viewTemplate);

const SECTIONS = {
  recorridos: { heading: 'Recorridos actuales', subheading: 'Prepará rutas y seguí las entregas en curso.' },
  historial: { heading: 'Historial de recorridos', subheading: 'Entregas y recorridos que ya fueron confirmados.' },
  choferes: { heading: 'Choferes', subheading: 'Administrá las personas habilitadas para conducir recorridos.' },
  camiones: { heading: 'Camiones', subheading: 'Administrá la flota disponible para realizar entregas.' },
};

const ENDPOINTS = {
  camiones: '/api/logistica/camiones',
  choferes: '/api/logistica/choferes',
  segmentos: '/api/logistica/panel/segmentos',
  recorridos: '/api/logistica/panel/rutas',
  historial: '/api/logistica/panel/rutas/historial',
};

const session = readSession();
const app = document.querySelector('#app');
const pendingKey = `donatrack:ruta-pendiente:${session?.user?.email || 'logistica'}`;

const state = {
  camiones: { loading: true, items: [], error: '' },
  choferes: { loading: true, items: [], error: '' },
  segmentos: { loading: true, items: [], error: '' },
  recorridos: { loading: true, items: [], error: '' },
  historial: { loading: true, items: [], error: '' },
};

let currentSection = resolveSection();
let feedback = null;

if (!hasRole(session, ['ADMIN_LOGISTICA'])) {
  location.replace('/portal/login.html');
} else {
  mountShell();
  renderCurrentView();
  fetchAllResources();
}

function resolveSection() {
  const param = new URLSearchParams(location.search).get('seccion');
  return Object.hasOwn(SECTIONS, param) ? param : 'recorridos';
}

function mountShell() {
  app.innerHTML = renderShell({
    user: session.user,
    active: {
      recorridos: currentSection === 'recorridos',
      historial: currentSection === 'historial',
      choferes: currentSection === 'choferes',
      camiones: currentSection === 'camiones',
    },
  });
  bindDashboardShell({
    navSelector: '#logistics-nav',
    loginUrl: '/portal/login.html',
  });
  app.querySelectorAll('[data-logistics-section]').forEach((link) => {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      const next = link.dataset.logisticsSection;
      if (!Object.hasOwn(SECTIONS, next) || next === currentSection) return;
      currentSection = next;
      feedback = null;
      history.pushState({}, '', `/portal/logistica-panel.html?seccion=${next}`);
      syncActiveNav();
      renderCurrentView();
    });
  });
  window.addEventListener('popstate', () => {
    currentSection = resolveSection();
    feedback = null;
    syncActiveNav();
    renderCurrentView();
  });
}

function syncActiveNav() {
  app.querySelectorAll('[data-logistics-section]').forEach((link) => {
    const active = link.dataset.logisticsSection === currentSection;
    link.classList.toggle('is-active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  const nav = document.querySelector('#logistics-nav');
  const toggle = document.querySelector('.menu-toggle');
  nav?.classList.remove('is-open');
  toggle?.setAttribute('aria-expanded', 'false');
}

function fetchAllResources() {
  Object.keys(ENDPOINTS).forEach((key) => {
    fetchResource(key);
  });
}

async function fetchResource(key) {
  state[key] = { ...state[key], loading: true, error: '' };
  renderIfRelevant(key);
  try {
    const { data } = await api.get(ENDPOINTS[key]);
    state[key] = { loading: false, items: Array.isArray(data) ? data : [], error: '' };
  } catch (error) {
    if (key === 'historial' && error?.response?.status === 404) {
      state[key] = { loading: false, items: [], error: '' };
    } else {
      state[key] = { loading: false, items: [], error: errorMessage(error, `No se pudieron cargar ${key}.`) };
    }
  }
  renderIfRelevant(key);
}

function renderIfRelevant(resourceKey) {
  if (currentSection === 'choferes' && resourceKey === 'choferes') return renderCurrentView();
  if (currentSection === 'camiones' && resourceKey === 'camiones') return renderCurrentView();
  if (currentSection === 'historial' && ['recorridos', 'historial', 'choferes', 'camiones'].includes(resourceKey)) return renderCurrentView();
  if (currentSection === 'recorridos' && resourceKey !== 'historial') return renderCurrentView();
}

function renderCurrentView() {
  const root = document.querySelector('#logistics-view-root');
  if (!root) return;
  const { recorridosActuales, recorridosCompletados } = clasificarRecorridos(
    state.recorridos.items,
    state.historial.items,
  );
  const historialView = {
    loading: state.historial.loading || state.recorridos.loading,
    error: recorridosCompletados.length ? '' : (state.historial.error || state.recorridos.error),
  };
  const choferesPorId = new Map(state.choferes.items.map((chofer) => [String(chofer.id), chofer]));
  const camionesPorId = new Map(state.camiones.items.map((camion) => [String(camion.id), camion]));
  const mostrarIdentificacion = ({ ruta, ...recorrido }) => {
    const chofer = choferesPorId.get(String(ruta.choferId));
    const camion = camionesPorId.get(String(ruta.camionId));
    return {
      ...recorrido,
      ruta: {
        ...ruta,
        choferNombre: chofer ? [chofer.nombre, chofer.apellido].filter(Boolean).join(' ') : ruta.choferId,
        camionPatente: camion?.patente || ruta.camionId,
      },
    };
  };
  const meta = SECTIONS[currentSection];

  root.innerHTML = renderView({
    heading: meta.heading,
    subheading: meta.subheading,
    isChoferes: currentSection === 'choferes',
    isCamiones: currentSection === 'camiones',
    isHistorial: currentSection === 'historial',
    choferes: state.choferes,
    camiones: state.camiones,
    segmentos: state.segmentos,
    recorridos: state.recorridos,
    historial: historialView,
    recorridosActuales: recorridosActuales.map(mostrarIdentificacion),
    recorridosCompletados: recorridosCompletados.map(mostrarIdentificacion),
    routeFormLoading: state.choferes.loading || state.camiones.loading || state.segmentos.loading,
    pending: readPending(),
    feedback,
  });
  bindViewEvents(root);
}

function readPending() {
  try {
    return JSON.parse(localStorage.getItem(pendingKey) || 'null');
  } catch {
    return null;
  }
}

function bindViewEvents(root) {
  root.querySelector('[data-refresh]')?.addEventListener('click', () => {
    feedback = null;
    if (currentSection === 'choferes') fetchResource('choferes');
    else if (currentSection === 'camiones') fetchResource('camiones');
    else if (currentSection === 'historial') {
      fetchResource('recorridos');
      fetchResource('historial');
    } else fetchAllResources();
  });

  root.querySelectorAll('[data-resource-form]').forEach((form) => {
    form.addEventListener('submit', (event) => submitResource(event, form));
  });

  root.querySelector('#route-form')?.addEventListener('submit', submitRoute);

  root.querySelectorAll('[data-route-start]').forEach((button) => {
    button.addEventListener('click', () => operateRoute(
      button,
      () => api.post(`/api/logistica/panel/rutas/${encodeURIComponent(button.dataset.routeStart)}/iniciar`),
      'Recorrido iniciado.',
    ));
  });

  root.querySelectorAll('[data-route-arrival]').forEach((button) => {
    button.addEventListener('click', () => {
      const { routeId, segmentId } = button.dataset;
      return operateRoute(
        button,
        () => api.post(`/api/logistica/panel/rutas/${encodeURIComponent(routeId)}/segmentos/${encodeURIComponent(segmentId)}/llegada`),
        'Llegada registrada.',
      );
    });
  });

  root.querySelectorAll('[data-shipment-fail]').forEach((button) => {
    button.addEventListener('click', () => {
      const motivo = window.prompt('Motivo del envío fallido (opcional):');
      if (motivo === null) return;
      const { routeId, segmentId } = button.dataset;
      const payload = motivo.trim() ? { motivo: motivo.trim() } : undefined;
      return operateRoute(
        button,
        () => api.post(`/api/logistica/panel/rutas/${encodeURIComponent(routeId)}/${encodeURIComponent(segmentId)}/fallar`, payload),
        'Envío marcado como fallido.',
      );
    });
  });
}

async function submitResource(event, form) {
  event.preventDefault();
  const kind = form.dataset.resourceForm;
  const resourceKey = kind === 'camion' ? 'camiones' : 'choferes';
  const payload = Object.fromEntries(new FormData(form));
  if (kind === 'camion') {
    for (const field of ['capacidadCarga', 'volumen', 'altura']) payload[field] = Number(payload[field]);
  } else {
    payload.dni = String(payload.dni).trim();
  }
  const button = form.querySelector('[type="submit"]');
  setBusy(button, true, 'Guardando…');
  try {
    await api.post(ENDPOINTS[resourceKey], payload);
    feedback = { text: kind === 'camion' ? 'Camión registrado.' : 'Chofer registrado.', error: false };
    await fetchResource(resourceKey);
  } catch (error) {
    showNotice(errorMessage(error, 'No se pudo guardar el recurso.'), true);
    setBusy(button, false);
  }
}

async function submitRoute(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const values = new FormData(form);
  const pending = readPending();
  const route = pending || {
    solicitudId: crypto.randomUUID(),
    camionId: String(values.get('camionId') || ''),
    choferId: String(values.get('choferId') || ''),
    segmentoIds: values.getAll('segmento').map(Number),
  };
  if (!route.camionId || !route.choferId) return showNotice('Seleccioná un chofer y un camión.', true);
  if (!route.segmentoIds.length) return showNotice('Seleccioná al menos una donación segmentada.', true);
  localStorage.setItem(pendingKey, JSON.stringify(route));
  const button = form.querySelector('[type="submit"]');
  setBusy(button, true, 'Preparando ruta…');
  try {
    await api.post('/api/logistica/panel/rutas', route);
    localStorage.removeItem(pendingKey);
    feedback = { text: 'Ruta preparada.', error: false };
    await Promise.all([fetchResource('segmentos'), fetchResource('recorridos'), fetchResource('historial')]);
  } catch (error) {
    if ([400, 409].includes(error?.response?.status)) localStorage.removeItem(pendingKey);
    showNotice(errorMessage(error, 'No se pudo preparar la ruta. Podés reintentar.'), true);
    setBusy(button, false);
  }
}

async function operateRoute(button, action, success) {
  setBusy(button, true, 'Procesando…');
  document.querySelectorAll('[data-route-start], [data-route-arrival], [data-shipment-fail]').forEach((control) => { control.disabled = true; });
  try {
    await action();
    feedback = { text: success, error: false };
    await Promise.all([fetchResource('segmentos'), fetchResource('recorridos'), fetchResource('historial')]);
  } catch (error) {
    showNotice(errorMessage(error, 'No se pudo completar la operación. Volvé a intentar.'), true);
    setBusy(button, false);
    document.querySelectorAll('[data-route-start], [data-route-arrival], [data-shipment-fail]').forEach((control) => { control.disabled = false; });
  }
}

function setBusy(button, busy, label) {
  setButtonLoading(button, busy, label);
}

function showNotice(text, error = false) {
  const notice = document.querySelector('#logistics-notice');
  if (!notice) return;
  notice.textContent = text;
  notice.classList.toggle('form-error', error);
  notice.hidden = false;
  notice.setAttribute('role', error ? 'alert' : 'status');
}
