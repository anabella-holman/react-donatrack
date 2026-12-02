import Handlebars from 'handlebars';
import { api } from '../models/api.js';
import { hasRole, readSession } from '../models/session.js';
import { bindDashboardShell, errorMessage } from './ui.js';
import shellTemplate from '../views/templates/logistica-panel.hbs?raw';
import viewTemplate from '../views/templates/logistica-view.hbs?raw';
import '../views/styles/index.css';

const renderShell = Handlebars.compile(shellTemplate);
const renderView = Handlebars.compile(viewTemplate);

const SECTIONS = {
  recorridos: { heading: 'Recorridos actuales', subheading: 'Prepará rutas y seguí las entregas en curso.' },
  historial: { heading: 'Historial de recorridos', subheading: 'Rutas cuyas entregas ya fueron confirmadas.' },
  choferes: { heading: 'Choferes', subheading: 'Administrá las personas habilitadas para conducir recorridos.' },
  camiones: { heading: 'Camiones', subheading: 'Administrá la flota disponible para realizar entregas.' },
};

const ENDPOINTS = {
  camiones: '/api/logistica/camiones',
  choferes: '/api/logistica/choferes',
  segmentos: '/api/logistica/panel/segmentos',
  recorridos: '/api/logistica/panel/rutas',
};

const session = readSession();
const app = document.querySelector('#app');
const pendingKey = `donatrack:ruta-pendiente:${session?.user?.email || 'logistica'}`;

const state = {
  camiones: { loading: true, items: [], error: '' },
  choferes: { loading: true, items: [], error: '' },
  segmentos: { loading: true, items: [], error: '' },
  recorridos: { loading: true, items: [], error: '' },
};

let currentSection = resolveSection();
let feedback = null;

if (!hasRole(session, ['ADMIN_LOGISTICA'])) {
  location.replace('/portal/login.html?staff=true');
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
    loginUrl: '/portal/login.html?staff=true',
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
    state[key] = { loading: false, items: [], error: errorMessage(error, `No se pudieron cargar ${key}.`) };
  }
  renderIfRelevant(key);
}

function renderIfRelevant(resourceKey) {
  if (currentSection === 'choferes' && resourceKey === 'choferes') return renderCurrentView();
  if (currentSection === 'camiones' && resourceKey === 'camiones') return renderCurrentView();
  if (currentSection === 'historial' && resourceKey === 'recorridos') return renderCurrentView();
  if (currentSection === 'recorridos') return renderCurrentView();
}

function renderCurrentView() {
  const root = document.querySelector('#logistics-view-root');
  if (!root) return;
  const prepared = prepararRecorridos(state.recorridos.items);
  const recorridosActuales = prepared.filter((item) => !item.completada);
  const recorridosCompletados = prepared.filter((item) => item.completada);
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
    recorridosActuales,
    recorridosCompletados,
    routeFormLoading: state.choferes.loading || state.camiones.loading || state.segmentos.loading,
    pending: readPending(),
    feedback,
  });
  bindViewEvents(root);
}

function prepararRecorridos(recorridos) {
  const etapas = ['Ruta preparada', 'En traslado', 'En destino', 'Entrega confirmada'];
  return recorridos.map(({ ruta, segmentos = [] }) => {
    const pasoActual = (segmento) => (segmento.estado === 'ENTREGADA' ? 3 : segmento.llegada ? 2 : segmento.estado === 'EN_TRASLADO' ? 1 : 0);
    const completada = segmentos.length > 0 && segmentos.every((segmento) => segmento.estado === 'ENTREGADA');
    return {
      completada,
      ruta: {
        ...ruta,
        tieneSegmentosPendientes: segmentos.some((segmento) => segmento.estado === 'EN_PLANIFICACION'),
        paradas: (ruta.paradas || []).map((parada) => ({
          ...parada,
          envios: segmentos
            .filter((segmento) => parada.enviosIds?.includes(`${ruta.id}-${segmento.id}`))
            .map((segmento) => {
              const actual = pasoActual(segmento);
              return {
                ...segmento,
                pasos: etapas.map((etapa, indice) => ({
                  nombre: etapa,
                  clase: indice <= actual ? `is-complete${indice === actual ? ' is-current' : ''}` : '',
                  actual: indice === actual,
                })),
                recepcionReclamada: segmento.estado === 'NO_RECIBIDA',
                registrarLlegada: segmento.estado === 'EN_TRASLADO' && !segmento.llegada,
                esperandoConfirmacion: segmento.estado === 'EN_TRASLADO' && Boolean(segmento.llegada),
              };
            }),
        })),
      },
    };
  });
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
    else if (currentSection === 'historial') fetchResource('recorridos');
    else fetchAllResources();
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
    await Promise.all([fetchResource('segmentos'), fetchResource('recorridos')]);
  } catch (error) {
    if ([400, 409].includes(error?.response?.status)) localStorage.removeItem(pendingKey);
    showNotice(errorMessage(error, 'No se pudo preparar la ruta. Podés reintentar.'), true);
    setBusy(button, false);
  }
}

async function operateRoute(button, action, success) {
  setBusy(button, true, 'Procesando…');
  document.querySelectorAll('[data-route-start], [data-route-arrival]').forEach((control) => { control.disabled = true; });
  try {
    await action();
    feedback = { text: success, error: false };
    await Promise.all([fetchResource('segmentos'), fetchResource('recorridos')]);
  } catch (error) {
    showNotice(errorMessage(error, 'No se pudo completar la operación. Volvé a intentar.'), true);
    setBusy(button, false);
    document.querySelectorAll('[data-route-start], [data-route-arrival]').forEach((control) => { control.disabled = false; });
  }
}

function setBusy(button, busy, label) {
  if (!button) return;
  if (busy) {
    button.dataset.idleLabel = button.textContent;
    button.textContent = label;
  } else if (button.dataset.idleLabel) {
    button.textContent = button.dataset.idleLabel;
    delete button.dataset.idleLabel;
  }
  button.disabled = busy;
}

function showNotice(text, error = false) {
  const notice = document.querySelector('#logistics-notice');
  if (!notice) return;
  notice.textContent = text;
  notice.classList.toggle('form-error', error);
  notice.hidden = false;
  notice.setAttribute('role', error ? 'alert' : 'status');
}
