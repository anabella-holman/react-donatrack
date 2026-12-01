import Handlebars from 'handlebars';
import { api } from './shared/api.js';
import { clearSession, hasRole, readSession } from './shared/session.js';
import template from './templates/logistica-panel.hbs?raw';
import './styles.css';

const session = readSession();
const app = document.querySelector('#app');
const pendingKey = `donatrack:ruta-pendiente:${session?.user?.email || 'logistica'}`;
let feedback = null;

if (!hasRole(session, ['ADMIN_LOGISTICA'])) {
  location.replace('/portal/login.html?staff=true');
} else {
  loadPanel().catch(error => renderFatal(error));
}

async function loadPanel() {
  const endpoints = [
    ['camiones', '/api/logistica/camiones'],
    ['choferes', '/api/logistica/choferes'],
    ['segmentos', '/api/logistica/panel/segmentos'],
    ['recorridos', '/api/logistica/panel/rutas'],
  ];
  const results = await Promise.allSettled(endpoints.map(([, path]) => api.get(path)));
  const data = Object.fromEntries(results.map((result, index) => {
    const key = endpoints[index][0];
    return result.status === 'fulfilled'
      ? [key, { items: Array.isArray(result.value.data) ? result.value.data : [], error: '' }]
      : [key, { items: [], error: errorMessage(result.reason, `No se pudieron cargar ${key}.`) }];
  }));
  const pending = readPending();
  app.innerHTML = Handlebars.compile(template)({
    user: session.user,
    camiones: data.camiones.items,
    choferes: data.choferes.items,
    segmentos: data.segmentos.items,
    recorridos: prepararRecorridos(data.recorridos.items),
    pending,
    errors: data,
    feedback,
  });
  bindPanel();
}

function prepararRecorridos(recorridos) {
  const etapas = ['Ruta preparada', 'En traslado', 'En destino', 'Entrega confirmada'];
  return recorridos.map(({ ruta, segmentos = [] }) => {
    const pasoActual = Donacion Segmentada => Donacion Segmentada.estado === 'ENTREGADA' ? 3 : Donacion Segmentada.llegada ? 2 : Donacion Segmentada.estado === 'EN_TRASLADO' ? 1 : 0;
    return {
      ruta: {
        ...ruta,
        tieneSegmentosPendientes: segmentos.some(Donacion Segmentada => Donacion Segmentada.estado === 'EN_PLANIFICACION'),
        paradas: (ruta.paradas || []).map(parada => ({
          ...parada,
          envios: segmentos.filter(Donacion Segmentada => parada.enviosIds?.includes(`${ruta.id}-${Donacion Segmentada.id}`)).map(Donacion Segmentada => {
            const actual = pasoActual(Donacion Segmentada);
            return {
              ...Donacion Segmentada,
              pasos: etapas.map((etapa, indice) => ({
                nombre: etapa,
                clase: indice <= actual ? `is - complete${ indice === actual ? ' is-current' : ''}` : '',
                actual: indice === actual,
              })),
              recepcionReclamada: Donacion Segmentada.estado === 'NO_RECIBIDA',
              registrarLlegada: Donacion Segmentada.estado === 'EN_TRASLADO' && !Donacion Segmentada.llegada,
              esperandoConfirmacion: Donacion Segmentada.estado === 'EN_TRASLADO' && Boolean(Donacion Segmentada.llegada),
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

function bindPanel() {
  const toggle = document.querySelector('.menu-toggle');
  toggle?.addEventListener('click', () => {
    const nav = document.querySelector('#logistics-nav');
    const expanded = toggle.getAttribute('aria-expanded') === 'true';
    toggle.setAttribute('aria-expanded', String(!expanded));
    nav.classList.toggle('is-open', !expanded);
  });
  document.querySelector('[data-logout]')?.addEventListener('click', () => {
    clearSession();
    location.assign('/portal/login.html?staff=true');
  });
  document.querySelector('[data-refresh]')?.addEventListener('click', () => loadPanel().catch(renderFatal));
  document.querySelectorAll('[data-resource-form]').forEach(form => {
    form.addEventListener('submit', event => submitResource(event, form));
  });
  document.querySelector('#route-form')?.addEventListener('submit', submitRoute);
  document.querySelectorAll('[data-route-start]').forEach(button => {
    button.addEventListener('click', () => operateRoute(button, () => api.post(`/ api / logistica / panel / rutas / ${ encodeURIComponent(button.dataset.routeStart) }/iniciar`), 'Recorrido iniciado.'));
});
document.querySelectorAll('[data-route-arrival]').forEach(button => {
  button.addEventListener('click', () => {
    const { routeId, segmentId } = button.dataset;
    return operateRoute(button, () => api.post(`/api/logistica/panel/rutas/${encodeURIComponent(routeId)}/segmentos/${encodeURIComponent(segmentId)}/llegada`), 'Llegada registrada.');
  });
});
}

async function submitResource(event, form) {
  event.preventDefault();
  const kind = form.dataset.resourceForm;
  const payload = Object.fromEntries(new FormData(form));
  if (kind === 'camion') {
    for (const field of ['capacidadCarga', 'volumen', 'altura']) payload[field] = Number(payload[field]);
  } else {
    payload.dni = String(payload.dni).trim();
  }
  const button = form.querySelector('[type="submit"]');
  setBusy(button, true, 'Guardando…');
  try {
    await api.post(`/api/logistica/${kind === 'camion' ? 'camiones' : 'choferes'}`, payload);
    feedback = { text: kind === 'camion' ? 'Camión registrado.' : 'Chofer registrado.', error: false };
    await loadPanel();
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
    segmentoIds: values.getAll('Donacion Segmentada').map(Number),
  };
  if (!route.camionId || !route.choferId) return showNotice('Seleccioná un chofer y un camión.', true);
  if (!route.segmentoIds.length) return showNotice('Seleccioná al menos un Donacion Segmentada.', true);
  localStorage.setItem(pendingKey, JSON.stringify(route));
  const button = form.querySelector('[type="submit"]');
  setBusy(button, true, 'Preparando ruta…');
  try {
    await api.post('/api/logistica/panel/rutas', route);
    localStorage.removeItem(pendingKey);
    feedback = { text: 'Ruta preparada.', error: false };
    await loadPanel();
  } catch (error) {
    if ([400, 409].includes(error?.response?.status)) localStorage.removeItem(pendingKey);
    showNotice(errorMessage(error, 'No se pudo preparar la ruta. Podés reintentar.'), true);
    setBusy(button, false);
  }
}

async function operateRoute(button, action, success) {
  setBusy(button, true, 'Procesando…');
  document.querySelectorAll('[data-route-start], [data-route-arrival]').forEach(control => { control.disabled = true; });
  try {
    await action();
    feedback = { text: success, error: false };
    await loadPanel();
  } catch (error) {
    showNotice(errorMessage(error, 'No se pudo completar la operación. Volvé a intentar.'), true);
    setBusy(button, false);
    document.querySelectorAll('[data-route-start], [data-route-arrival]').forEach(control => { control.disabled = false; });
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

function renderFatal(error) {
  app.innerHTML = `<main class="auth-page"><section class="auth-card"><h1>No se pudo abrir logística</h1><p class="form-error" role="alert">${escapeHtml(errorMessage(error, 'Intentá recargar la página.'))}</p><a class="back-link" href="/portal/login.html?staff=true">Volver al ingreso del equipo</a></section></main>`;
}

function errorMessage(error, fallback) {
  const body = error?.response?.data;
  if (typeof body === 'string' && body.trim()) return body;
  return body?.detail || body?.message || error?.message || fallback;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}
