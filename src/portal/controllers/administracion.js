import Handlebars from 'handlebars';
import { api } from '../models/api.js';
import { hasRole, readSession } from '../models/session.js';
import { bindDashboardShell, errorMessage, escapeHtml, setButtonLoading } from './ui.js';
import { bindEditForm, bindNewForm, donationDetailPage, donationFormPage, loadDonationsData, renderDonationsSkeleton, setupMatchmakingModal } from './admin/donaciones.js';
import { bindDonantes, mountAdminDonanteNuevoForm, renderAdminDonanteNuevoSkeleton, renderDonantesResourcePage } from './admin/donantes.js';
import { loadEntidadesBeneficiariasData, renderEntidadesBeneficiariasSkeleton } from './admin/entidades-beneficiarias.js';
import shellSource from '../views/templates/admin-shell.hbs?raw';
import '../views/styles/index.css';

const renderShell = Handlebars.compile(shellSource);
const session = readSession();
const roles = ['ADMIN', 'SUPERVISOR'];

if (!hasRole(session, roles)) location.replace('/portal/login.html');
else init().catch(showFatal);

async function init() {
  const page = location.pathname.split('/').pop().replace('.html', '');
  let inner;
  if (page === 'admin-donaciones') inner = renderDonationsSkeleton();
  else if (page === 'admin-donantes-nuevo') inner = renderAdminDonanteNuevoSkeleton();
  else if (page === 'admin-entidades') inner = renderEntidadesBeneficiariasSkeleton();
  else if (page === 'admin-donacion-nueva') inner = await donationFormPage('new');
  else if (page === 'admin-donacion-editar') inner = await donationFormPage('edit');
  else if (page === 'admin-donacion-detalle') inner = await donationDetailPage();
  else inner = (await renderDonantesResourcePage(page)) ?? (await resourcePage(page));

  document.querySelector('#app').innerHTML = renderShell({
    user: { name: session.user.nombre || session.user.name || 'Usuario', email: session.user.email, role: session.user.role },
    isAdmin: session.user.role === 'ADMIN',
    active: {
      donations: page.startsWith('admin-donacion'),
      donantes: page.startsWith('admin-donante'),
      entidadesBeneficiarias: page === 'admin-entidades',
      supervisors: page.startsWith('admin-supervisor'),
      logistics: page === 'admin-logistica',
    },
    content: new Handlebars.SafeString(inner),
  });

  bindDashboardShell({ loginUrl: '/portal/login.html' });
  if (session.user.role !== 'ADMIN') {
    document.querySelectorAll('[data-admin-only]').forEach((el) => el.remove());
  }

  if (page === 'admin-donaciones') {
    setupMatchmakingModal();
    loadDonationsData();
  }
  if (page === 'admin-donantes-nuevo') mountAdminDonanteNuevoForm();
  if (page === 'admin-donacion-nueva') bindNewForm();
  if (page === 'admin-donacion-editar') bindEditForm();
  if (page.startsWith('admin-donantes') && page !== 'admin-donantes-nuevo') bindDonantes();
  if (page === 'admin-entidades') loadEntidadesBeneficiariasData();
  if (page.startsWith('admin-supervisores')) bindSupervisors();
  if (page === 'admin-logistica') bindLogistica();
}

async function resourcePage(page) {
  if (page === 'admin-supervisores' || page === 'admin-supervisores-nuevo') {
    if (session.user.role !== 'ADMIN') throw new Error('Solo una cuenta administradora puede gestionar supervisores.');
    if (page.endsWith('nuevo')) {
      return '<header class="page-heading"><div><h1>Nuevo supervisor</h1><p>Invitá a una persona por correo electrónico.</p></div></header><form id="supervisor-create" class="registration-form dashboard-panel"><label class="field"><span>Correo electrónico</span><input name="email" type="email" required></label><p id="resource-result" class="status-message" hidden></p><button class="button button-primary" type="submit">Crear supervisor</button></form>';
    }
    const { data } = await api.get('/api/users/supervisores');
    const rows = (Array.isArray(data) ? data : [])
      .map((s) => `<tr><td>${escapeHtml(s.email)}</td><td>${escapeHtml(s.createdAt || '')}</td><td>${s.activo === false ? 'Inactivo' : 'Activo'}</td></tr>`)
      .join('') || '<tr><td colspan="3">No hay supervisores registrados.</td></tr>';
    return `<header class="page-heading"><div><h1>Supervisores</h1><p>Cuentas con acceso de supervisión.</p></div><a href="/portal/admin-supervisores-nuevo.html" class="button button-primary">Nuevo supervisor</a></header><section class="dashboard-panel table-wrap"><table class="data-table"><thead><tr><th>Correo</th><th>Alta</th><th>Estado</th></tr></thead><tbody>${rows}</tbody></table></section>`;
  }
  if (page === 'admin-logistica') {
    if (session.user.role !== 'ADMIN') throw new Error('Solo una cuenta administradora puede autorizar accesos de logística.');
    return `<header class="page-heading"><div><h1>Administradores de logística</h1><p>Autorizá el correo para que la persona pueda activar su cuenta.</p></div></header>
      <section class="dashboard-panel logistics-admin-card" aria-labelledby="logistics-access-title"><h2 id="logistics-access-title">Autorizar acceso</h2>
        <form id="logistics-access-form" class="registration-form"><label class="field"><span>Correo electrónico</span><input name="email" type="email" autocomplete="email" required></label>
          <p id="logistics-access-result" class="status-message" role="status" hidden></p><button class="button button-primary" type="submit">Autorizar correo</button>
        </form>
      </section><section class="dashboard-panel logistics-admin-card" aria-labelledby="logistics-accounts-title"><div class="section-heading-row"><div><h2 id="logistics-accounts-title">Cuentas autorizadas</h2><p>Las cuentas pendientes todavía deben activar su contraseña.</p></div><button class="button button-outline" type="button" data-refresh-logistics>Actualizar</button></div>
        <p id="logistics-accounts-result" class="status-message" role="status" aria-live="polite">Cargando cuentas…</p><ul id="logistics-accounts" class="account-list"></ul>
      </section>`;
  }
  throw new Error('La pantalla solicitada no existe.');
}

function bindSupervisors() {
  document.querySelector('#supervisor-create')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('[type="submit"]');
    setButtonLoading(button, true, 'Creando supervisor…');
    showResult('resource-result', 'Creando cuenta de supervisor…', false, true);
    try {
      const { data } = await api.post('/api/users/supervisores', { email: new FormData(form).get('email') });
      form.reset();
      showResult('resource-result', data.message || 'Supervisor creado.');
    } catch (e) {
      showResult('resource-result', errorMessage(e, 'No se pudo crear el supervisor.'), true);
    } finally {
      setButtonLoading(button, false);
    }
  });
}

function bindLogistica() {
  const list = document.querySelector('#logistics-accounts');
  const status = document.querySelector('#logistics-accounts-result');
  const form = document.querySelector('#logistics-access-form');
  const load = async () => {
    status.textContent = 'Cargando cuentas…';
    status.hidden = false;
    list.replaceChildren();
    try {
      const { data = [] } = await api.get('/api/users/administradores-logistica');
      status.hidden = data.length > 0;
      status.textContent = data.length ? '' : 'Todavía no hay correos autorizados.';
      data.forEach((cuenta) => {
        const item = document.createElement('li');
        const email = document.createElement('strong');
        const state = document.createElement('span');
        email.textContent = cuenta.email;
        state.textContent = cuenta.activa ? 'Cuenta activa' : 'Pendiente de activación';
        item.append(email, state);
        list.append(item);
      });
    } catch (error) {
      status.textContent = errorMessage(error, 'No se pudieron cargar las cuentas.');
      status.hidden = false;
      status.setAttribute('role', 'alert');
    }
  };
  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = form.querySelector('[type="submit"]');
    setButtonLoading(button, true, 'Autorizando…');
    showResult('logistics-access-result', 'Autorizando correo…', false, true);
    try {
      await api.post('/api/users/administradores-logistica', { email: new FormData(form).get('email') });
      form.reset();
      showResult('logistics-access-result', 'Correo autorizado. La persona ya puede activar su cuenta desde el ingreso del equipo.');
      await load();
    } catch (error) {
      showResult('logistics-access-result', errorMessage(error, 'No se pudo autorizar el correo.'), true);
    } finally {
      setButtonLoading(button, false);
    }
  });
  document.querySelector('[data-refresh-logistics]')?.addEventListener('click', load);
  load();
}

function showResult(id, text, error = false, loading = false) {
  const box = document.getElementById(id);
  if (!box) return;
  box.textContent = text;
  box.hidden = false;
  box.classList.toggle('form-error', error);
  box.classList.toggle('status-loading', loading);
  box.setAttribute('role', error ? 'alert' : 'status');
}

function showFatal(error) {
  document.querySelector('#app').textContent = errorMessage(error, 'No se pudo cargar la administración.');
}
