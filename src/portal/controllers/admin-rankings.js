import Handlebars from 'handlebars';
import { api } from '../models/api.js';
import { hasRole, readSession } from '../models/session.js';
import { bindDashboardShell, errorMessage } from './ui.js';
import shellSource from '../views/templates/admin-shell.hbs?raw';
import rankingsSource from '../views/templates/admin-rankings.hbs?raw';
import '../views/styles/index.css';

const renderShell = Handlebars.compile(shellSource);
const renderRankingsContent = Handlebars.compile(rankingsSource);
const ROW_TEMPLATE = Handlebars.compile(`
  <tr class="{{#if destacado}}is-highlighted{{/if}}">
    <td>{{#if destacado}}🏆 {{/if}}#{{posicion}}</td>
    <td>{{nombreDonante}}</td>
    <td>{{misionesCompletadas}}</td>
  </tr>
`);

const session = readSession();
if (!hasRole(session, ['ADMIN'])) {
  location.replace('/portal/login.html?staff=true');
} else {
  init().catch((err) => {
    const statusEl = document.querySelector('#rankings-status');
    if (statusEl) {
      statusEl.textContent = errorMessage(err, 'No pudimos cargar el historial de rankings.');
      statusEl.setAttribute('role', 'alert');
    }
  });
}

async function init() {
  document.querySelector('#app').innerHTML = renderShell({
    user: {
      name: session.user.nombre || session.user.name || 'Usuario',
      email: session.user.email,
      role: session.user.role,
    },
    active: { rankings: true },
    content: renderRankingsContent({}),
  });
  bindDashboardShell(session);

  const select = document.querySelector('#ranking-periodo-select');
  const statusEl = document.querySelector('#rankings-status');
  const wrapper = document.querySelector('#rankings-table-wrapper');

  const { data: periodos } = await api.get('/incentivos/ranking/mensual/periodos');
  if (!Array.isArray(periodos) || !periodos.length) {
    select.innerHTML = '<option value="">Sin períodos disponibles</option>';
    statusEl.textContent = 'Todavía no existen rankings mensuales históricos consolidados.';
    return;
  }

  const ordenados = [...periodos].sort((a, b) => (b.anio - a.anio) || (b.mes - a.mes));
  select.innerHTML = ordenados
    .map((p) => {
      const mes = String(p.mes).padStart(2, '0');
      return `<option value="${p.anio}-${p.mes}">${mes}/${p.anio}</option>`;
    })
    .join('');
  select.disabled = false;

  select.addEventListener('change', () => {
    const [anio, mes] = select.value.split('-').map(Number);
    cargarRanking(anio, mes, statusEl, wrapper);
  });

  await cargarRanking(ordenados[0].anio, ordenados[0].mes, statusEl, wrapper);
}

async function cargarRanking(anio, mes, statusEl, wrapper) {
  const tbody = document.querySelector('#rankings-tbody');
  const label = document.querySelector('#rankings-periodo-label');
  const mesStr = String(mes).padStart(2, '0');

  wrapper.hidden = true;
  statusEl.hidden = false;
  statusEl.removeAttribute('role');
  statusEl.textContent = `Cargando ranking de ${mesStr}/${anio}…`;

  try {
    const { data } = await api.get('/incentivos/ranking/mensual', { params: { anio, mes } });
    if (!Array.isArray(data) || !data.length) {
      statusEl.textContent = `No hay resultados registrados para el período ${mesStr}/${anio}.`;
      return;
    }

    label.textContent = `Período consultado: ${mesStr}/${anio}`;
    tbody.innerHTML = data.map((item) => ROW_TEMPLATE({
      posicion: item.posicion,
      nombreDonante: item.nombreDonante || 'Donante Anónimo',
      misionesCompletadas: item.misionesCompletadas ?? 0,
      destacado: Boolean(item.destacado || item.posicion <= 3),
    })).join('');

    statusEl.hidden = true;
    wrapper.hidden = false;
  } catch (err) {
    statusEl.textContent = errorMessage(err, `No pudimos cargar el ranking de ${mesStr}/${anio}.`);
    statusEl.setAttribute('role', 'alert');
  }
}
