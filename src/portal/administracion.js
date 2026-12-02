import Handlebars from 'handlebars';
import { api } from './shared/api.js';
import { clearSession, hasRole, readSession } from './shared/session.js';
import { bindSteppers } from './shared/stepper.js';
import { bindDonorFormControls, buildDonorPayload, validateDonorExtraFields } from './shared/donor-form.js';
import shellSource from './templates/admin-shell.hbs?raw';
import donationsSource from './templates/admin-donations.hbs?raw';
import donationRowSource from './templates/admin-donation-row.hbs?raw';
import donationSkeletonSource from './templates/admin-donation-skeleton.hbs?raw';
import matchmakingResultsSource from './templates/admin-matchmaking-results.hbs?raw';
import formSource from './templates/admin-donation-form.hbs?raw';
import itemSource from './templates/donation-item.hbs?raw';
import numberStepperSource from './templates/number-stepper.hbs?raw';
import donorFieldsSource from './templates/donor-fields.hbs?raw';
import adminDonorNewSource from './templates/admin-donor-new.hbs?raw';
import adminEntitiesSource from './templates/admin-entities.hbs?raw';
import './styles.css';

Handlebars.registerPartial('adminDonationRow', donationRowSource);
Handlebars.registerPartial('adminDonationSkeleton', donationSkeletonSource);
Handlebars.registerPartial('numberStepper', numberStepperSource);
Handlebars.registerPartial('donorFields', donorFieldsSource);

const renderDonationsTemplate = Handlebars.compile(donationsSource);
const renderDonationRow = Handlebars.compile(donationRowSource);
const renderDonationSkeleton = Handlebars.compile(donationSkeletonSource);
const renderMatchmakingResults = Handlebars.compile(matchmakingResultsSource);
const renderAdminDonorNew = Handlebars.compile(adminDonorNewSource);
const renderAdminEntities = Handlebars.compile(adminEntitiesSource);

const ENTITY_SKELETON_ROWS = [
  { nameWidthClass: 'skeleton-w-75', metaWidthClass: 'skeleton-w-55', addressWidthClass: 'skeleton-w-80', needTitleWidthClass: 'skeleton-w-60', needSubWidthClass: 'skeleton-w-75' },
  { nameWidthClass: 'skeleton-w-65', metaWidthClass: 'skeleton-w-50', addressWidthClass: 'skeleton-w-70', needTitleWidthClass: 'skeleton-w-55', needSubWidthClass: 'skeleton-w-80' },
  { nameWidthClass: 'skeleton-w-80', metaWidthClass: 'skeleton-w-60', addressWidthClass: 'skeleton-w-75', needTitleWidthClass: 'skeleton-w-65', needSubWidthClass: 'skeleton-w-70' },
  { nameWidthClass: 'skeleton-w-70', metaWidthClass: 'skeleton-w-50', addressWidthClass: 'skeleton-w-65', needTitleWidthClass: 'skeleton-w-50', needSubWidthClass: 'skeleton-w-75' },
];

const SKELETON_ROWS = [
  { descWidthClass: 'skeleton-w-80', itemTitleWidthClass: 'skeleton-w-60', itemSubWidthClass: 'skeleton-w-80', donorWidthClass: 'skeleton-w-70', destWidthClass: 'skeleton-w-65' },
  { descWidthClass: 'skeleton-w-65', itemTitleWidthClass: 'skeleton-w-55', itemSubWidthClass: 'skeleton-w-75', donorWidthClass: 'skeleton-w-85', destWidthClass: 'skeleton-w-60' },
  { descWidthClass: 'skeleton-w-85', itemTitleWidthClass: 'skeleton-w-70', itemSubWidthClass: 'skeleton-w-80', donorWidthClass: 'skeleton-w-60', destWidthClass: 'skeleton-w-70' },
  { descWidthClass: 'skeleton-w-70', itemTitleWidthClass: 'skeleton-w-50', itemSubWidthClass: 'skeleton-w-75', donorWidthClass: 'skeleton-w-75', destWidthClass: 'skeleton-w-80' },
  { descWidthClass: 'skeleton-w-75', itemTitleWidthClass: 'skeleton-w-60', itemSubWidthClass: 'skeleton-w-70', donorWidthClass: 'skeleton-w-70', destWidthClass: 'skeleton-w-65' },
];

let activeMatchmakingRequest = 0;

function renderDonationsSkeleton() {
  return renderDonationsTemplate({ loading: true, skeletons: SKELETON_ROWS });
}

function statusMeta(rawStatus) {
  const raw = String(rawStatus || '').trim();
  const normalized = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[\s-]+/g, '_');
  const statusLabel = raw ? raw.replaceAll('_', ' ') : 'Sin estado';

  if (normalized.includes('CANCEL') || normalized.includes('RECHAZ') || normalized.includes('NO_RECIB') || normalized.includes('VENCID') || normalized.includes('FALLID')) {
    return { statusLabel, statusClass: 'status-danger' };
  }
  if (normalized.includes('ENTREGAD') || normalized.includes('COMPLETAD') || normalized.includes('FINALIZAD')) {
    return { statusLabel, statusClass: 'status-delivered' };
  }
  if (normalized.includes('TRASLADO') || normalized.includes('CAMINO') || normalized.includes('ENVIAD') || normalized.includes('RUTA') || normalized.includes('DESPACH')) {
    return { statusLabel, statusClass: 'status-transit' };
  }
  if (normalized.includes('LISTA') || normalized.includes('LISTO')) {
    return { statusLabel, statusClass: 'status-ready' };
  }
  if (normalized.includes('ADJUDIC') || normalized.includes('ASIGNAD') || normalized.includes('ASIGNACION') || normalized.includes('PARCIAL')) {
    return { statusLabel, statusClass: 'status-assigned' };
  }
  if (normalized.includes('DEPOSITO') || normalized.includes('INGRESAD') || normalized.includes('DISPONIBLE')) {
    return { statusLabel, statusClass: 'status-depot' };
  }
  if (normalized.includes('PENDIENTE') || normalized.includes('PLANIFICACION') || normalized.includes('ESPERANDO') || normalized.includes('SIN_ASIGNAR')) {
    return { statusLabel, statusClass: 'status-pending' };
  }
  return { statusLabel, statusClass: 'status-muted' };
}

function mapDonation(item) {
  const segments = (item.donacionesSegmentadas || []).map((segment) => ({
    ...segment,
    ...statusMeta(segment.estado),
    unit: segment.unidad || '',
    entity: segment.entidadNombre || segment.entidadBeneficiariaNombre,
  }));
  return {
    ...item,
    destinations: [...new Set(segments.map((segment) => segment.entity).filter(Boolean))].join(', ') || 'Sin asignar',
    donacionesSegmentadas: segments,
  };
}

function parseSingleElement(html) {
  const template = document.createElement('template');
  template.innerHTML = html.trim();
  return template.content.firstElementChild;
}

function renderGridBodyState(context) {
  const container = document.querySelector('#donations-grid-body');
  if (!container) return;
  const temp = document.createElement('div');
  temp.innerHTML = renderDonationsTemplate(context);
  const newBody = temp.querySelector('#donations-grid-body');
  if (newBody) container.innerHTML = newBody.innerHTML;
}

const session = readSession();
const roles = ['ADMIN', 'SUPERVISOR'];
if (!hasRole(session, roles)) location.replace('/portal/login.html?staff=true');
else init().catch(showFatal);

async function init() {
  const pathname = location.pathname;
  const page = pathname.split('/').pop().replace('.html', '');
  let inner;
  if (page === 'admin-donaciones') inner = renderDonationsSkeleton();
  else if (page === 'admin-donantes-nuevo') inner = renderAdminDonorNew({ loading: true });
  else if (page === 'admin-entidades') inner = renderAdminEntities({ loading: true, skeletons: ENTITY_SKELETON_ROWS });
  else if (page === 'admin-donacion-nueva') inner = await donationFormPage('new');
  else if (page === 'admin-donacion-editar') inner = await donationFormPage('edit');
  else inner = await resourcePage(page);
  document.querySelector('#app').innerHTML = Handlebars.compile(shellSource)({
    user: { name: session.user.nombre || session.user.name || 'Usuario', email: session.user.email, role: session.user.role },
    active: { donations: page.startsWith('admin-donacion'), donors: page.startsWith('admin-donante'), entities: page === 'admin-entidades', supervisors: page.startsWith('admin-supervisor'), logistics: page === 'admin-logistica' }, content: new Handlebars.SafeString(inner),
  });
  bindShell();
  if (page === 'admin-donaciones') {
    setupMatchmakingModal();
    loadDonationsData();
  }
  if (page === 'admin-donantes-nuevo') mountAdminDonorNewForm();
  if (page === 'admin-donacion-nueva') bindNewForm();
  if (page === 'admin-donacion-editar') bindEditForm();
  if (page.startsWith('admin-donantes') && page !== 'admin-donantes-nuevo') bindDonors();
  if (page === 'admin-entidades') loadEntitiesData();
  if (page.startsWith('admin-supervisores')) bindSupervisors(page);
  if (page === 'admin-logistica') bindLogistica();
}

async function resourcePage(page) {
  if (page === 'admin-donantes') return `<header class="page-heading"><div><h1>Gestión de donantes</h1><p>Administrá el directorio de donantes.</p></div></header><div class="dashboard-grid"><a class="dashboard-panel quick-link" href="/portal/admin-donantes-lista.html"><h2>Ver donantes</h2><p>Buscar, editar o dar de baja registros.</p></a><a class="dashboard-panel quick-link" href="/portal/admin-donantes-nuevo.html"><h2>Nuevo donante</h2><p>Registrar una persona humana o jurídica.</p></a><a class="dashboard-panel quick-link" href="/portal/admin-donantes-importar.html"><h2>Importar archivo</h2><p>Cargar donantes desde CSV o Excel.</p></a></div>`;
  if (page === 'admin-donantes-lista') { const { data } = await api.get('/donantes'); return `<header class="page-heading"><div><h1>Donantes</h1><p>Directorio de donantes registrados.</p></div><input id="donor-filter" class="search-input" placeholder="Buscar por nombre o correo" /></header><section class="dashboard-panel table-wrap"><table class="data-table"><thead><tr><th>Nombre</th><th>Correo</th><th>Tipo</th><th>Documento</th><th>Acción</th></tr></thead><tbody>${(Array.isArray(data) ? data : []).map(d => `<tr data-donor-row><td>${esc(d.persona?.nombre ? `${d.persona.nombre} ${d.persona.apellido || ''}` : d.persona?.razonSocial || d.nombre || d.razonSocial || '')}</td><td>${esc(contactOf(d.persona, 'EMAIL') || d.email || '')}</td><td>${esc(d.persona?.tipoPersona || d.tipoPersona || '')}</td><td>${esc(d.persona?.nroDocumento || d.dni || d.persona?.cuit || '')}</td><td><div class="table-actions"><button class="button button-quiet" data-edit-donor="${esc(contactOf(d.persona, 'EMAIL') || d.email || '')}">Editar</button><button class="button button-quiet danger-text" data-delete-donor="${esc(contactOf(d.persona, 'EMAIL') || d.email || '')}">Eliminar</button></div></td></tr>`).join('') || '<tr><td colspan="5">No hay donantes.</td></tr>'}</tbody></table></section><dialog id="edit-donor-dialog" class="native-dialog"><form id="donor-edit" class="registration-form"><h2>Editar donante</h2><input type="hidden" name="originalEmail"><div id="edit-human-fields"><label class="field"><span>Nombre *</span><input name="nombre" required></label><label class="field"><span>Apellido *</span><input name="apellido" required></label><label class="field"><span>DNI *</span><input name="dni" required></label></div><div id="edit-legal-fields" hidden><label class="field"><span>Razón social *</span><input name="razonSocial"></label><label class="field"><span>Tipo de organización</span><select name="tipo"><option>ONG</option><option>EMPRESA</option><option>INSTITUCION</option><option>GUBERNAMENTAL</option></select></label><label class="field"><span>Rubro</span><input name="rubro"></label></div><label class="field"><span>Correo electrónico *</span><input name="email" type="email" required></label><label class="field"><span>Teléfono</span><input name="telefono" type="tel"></label><label class="field"><span>Calle</span><input name="calle"></label><label class="field"><span>Altura</span><input name="altura" type="number" min="0"></label><p id="edit-error" class="form-error" hidden></p><div class="form-actions"><button class="button button-outline" type="button" data-close-dialog>Cancelar</button><button class="button button-primary">Guardar cambios</button></div></form></dialog>`; }
  if (page === 'admin-donantes-importar') return `<header class="page-heading"><div><h1>Importar donantes</h1><p>Seleccioná un archivo CSV o Excel para cargar varios registros.</p></div></header><form id="donor-import" class="registration-form dashboard-panel"><label class="field"><span>Archivo CSV o Excel *</span><input name="file" type="file" accept=".csv,.xlsx,.xls" required></label><p id="resource-result" class="status-message" hidden></p><button class="button button-primary">Importar donantes</button></form>`;
  if (page === 'admin-supervisores' || page === 'admin-supervisores-nuevo') {
    if (session.user.role !== 'ADMIN') throw new Error('Solo una cuenta administradora puede gestionar supervisores.');
    if (page.endsWith('nuevo')) return `<header class="page-heading"><div><h1>Nuevo supervisor</h1><p>Invitá a una persona por correo electrónico.</p></div></header><form id="supervisor-create" class="registration-form dashboard-panel"><label class="field"><span>Correo electrónico *</span><input name="email" type="email" required></label><p id="resource-result" class="status-message" hidden></p><button class="button button-primary">Crear supervisor</button></form>`;
    const { data } = await api.get('/api/users/supervisores'); return `<header class="page-heading"><div><h1>Supervisores</h1><p>Cuentas con acceso de supervisión.</p></div><a href="/portal/admin-supervisores-nuevo.html" class="button button-primary">Nuevo supervisor</a></header><section class="dashboard-panel table-wrap"><table class="data-table"><thead><tr><th>Correo</th><th>Alta</th><th>Estado</th></tr></thead><tbody>${(Array.isArray(data) ? data : []).map(s => `<tr><td>${esc(s.email)}</td><td>${esc(s.createdAt || '')}</td><td>${s.activo === false ? 'Inactivo' : 'Activo'}</td></tr>`).join('') || '<tr><td colspan="3">No hay supervisores registrados.</td></tr>'}</tbody></table></section>`;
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

function mountAdminDonorNewForm() {
  const container = document.querySelector('#admin-donor-form-container');
  if (!container) return;

  const extractContainerHtml = (loading) => {
    const temp = document.createElement('div');
    temp.innerHTML = renderAdminDonorNew({ loading });
    return temp.querySelector('#admin-donor-form-container')?.innerHTML || '';
  };

  requestAnimationFrame(() => {
    container.innerHTML = extractContainerHtml(false);
    const form = container.querySelector('#donor-create');
    if (!form) return;
    const errorBox = form.querySelector('#resource-error');
    const controls = bindDonorFormControls(form, {
      onTypeChange: () => { if (errorBox) errorBox.hidden = true; },
    });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (errorBox) errorBox.hidden = true;
      if (!form.reportValidity()) return;

      const tipo = controls.getType();
      const validationError = validateDonorExtraFields(form, tipo);
      if (validationError) {
        showResult('resource-error', validationError, true);
        return;
      }

      const payload = buildDonorPayload(form, tipo);
      const skeletonWrapper = document.createElement('div');
      skeletonWrapper.innerHTML = extractContainerHtml(true);
      form.hidden = true;
      container.append(skeletonWrapper);

      try {
        await api.post(`/donantes/${tipo}`, payload);
        location.assign('/portal/admin-donantes-lista.html');
      } catch (e) {
        skeletonWrapper.remove();
        form.hidden = false;
        showResult('resource-error', message(e, 'No se pudo guardar el donante.'), true);
      }
    });
  });
}

function bindDonors() {
  document.querySelector('#donor-filter')?.addEventListener('input', e => document.querySelectorAll('[data-donor-row]').forEach(row => row.hidden = !row.textContent.toLowerCase().includes(e.target.value.toLowerCase())));
  document.querySelectorAll('[data-delete-donor]').forEach(button => button.addEventListener('click', async () => { if (confirm(`¿Eliminar el registro de ${button.dataset.deleteDonor}?`)) { try { await api.delete(`/donantes/${encodeURIComponent(button.dataset.deleteDonor)}`); button.closest('tr').remove(); } catch (e) { alert(message(e, 'No se pudo eliminar.')); } } }));
  const dialog = document.querySelector('#edit-donor-dialog'), edit = document.querySelector('#donor-edit');
  document.querySelectorAll('[data-edit-donor]').forEach(button => button.addEventListener('click', async () => { try { const { data } = await api.get(`/donantes/${encodeURIComponent(button.dataset.editDonor)}`); const p = data.persona || data; const human = p.tipoPersona === 'HUMANA' || Boolean(p.nombre); edit.dataset.kind = human ? 'humano' : 'juridico'; edit.elements.originalEmail.value = button.dataset.editDonor; edit.elements.email.value = contactOf(p, 'EMAIL') || button.dataset.editDonor; edit.elements.telefono.value = contactOf(p, 'SMS') || contactOf(p, 'WHATSAPP'); edit.elements.calle.value = p.direccion?.calle1 || p.direccion?.calle || ''; edit.elements.altura.value = p.direccion?.altura || ''; document.querySelector('#edit-human-fields').hidden = !human; document.querySelector('#edit-legal-fields').hidden = human; edit.elements.nombre.required = human; edit.elements.apellido.required = human; edit.elements.dni.required = human; edit.elements.razonSocial.required = !human; edit.elements.nombre.value = p.nombre || ''; edit.elements.apellido.value = p.apellido || ''; edit.elements.dni.value = p.nroDocumento || ''; edit.elements.razonSocial.value = p.razonSocial || ''; edit.elements.tipo.value = p.tipo || 'ONG'; edit.elements.rubro.value = p.rubro || ''; dialog.showModal(); } catch (e) { alert(message(e, 'No se pudo cargar el donante.')); } }));
  document.querySelector('[data-close-dialog]')?.addEventListener('click', () => dialog.close());
  edit?.addEventListener('submit', async event => { event.preventDefault(); const fd = new FormData(edit), human = edit.dataset.kind === 'humano', email = String(fd.get('email') || '').trim(), phone = String(fd.get('telefono') || '').trim(), medium = phone ? { medio: 'SMS', valor: phone } : null, body = { ...(human ? { nombre: fd.get('nombre'), apellido: fd.get('apellido'), nroDocumento: fd.get('dni') } : { razonSocial: fd.get('razonSocial'), tipo: fd.get('tipo'), rubro: fd.get('rubro') }), mediosDeContacto: [{ medio: 'EMAIL', valor: email }, ...(medium ? [medium] : [])], medioPredeterminado: { medio: 'EMAIL', valor: email }, direccion: fd.get('calle') || fd.get('altura') ? { calle: String(fd.get('calle') || ''), calle1: String(fd.get('calle') || ''), altura: Number(fd.get('altura')) || 0 } : undefined }; try { await api.put(`/donantes/${encodeURIComponent(fd.get('originalEmail'))}/${edit.dataset.kind}`, body); dialog.close(); location.reload(); } catch (e) { showResult('edit-error', message(e, 'No se pudo actualizar el donante.'), true); } });
  document.querySelector('#donor-import')?.addEventListener('submit', async event => { event.preventDefault(); const file = new FormData(event.currentTarget).get('file'); const body = new FormData(); body.append('file', file); try { const { data } = await api.post('/donantes/importar', body, { headers: { 'Content-Type': undefined }, timeout: 180000 }); showResult('resource-result', data.message || 'Importación completada.'); } catch (e) { showResult('resource-result', message(e, 'No se pudo importar el archivo.'), true); } });
}

function formatEntityAddress(direccion) {
  if (!direccion) return '';
  const street = [direccion.calle1 || direccion.calle, direccion.altura ? String(direccion.altura) : ''].filter(Boolean).join(' ');
  const city = direccion.ciudad?.nombre || direccion.ciudadNombre || '';
  const province = direccion.ciudad?.provincia?.nombre || direccion.provincia?.nombre || direccion.provinciaNombre || '';
  const country = direccion.ciudad?.provincia?.pais?.nombre || direccion.pais?.nombre || direccion.paisNombre || '';
  return [street, city, province, country].filter(Boolean).join(', ');
}

function renderEntitiesBodyState(context) {
  const container = document.querySelector('#entities-grid-body');
  if (!container) return;
  const temp = document.createElement('div');
  temp.innerHTML = renderAdminEntities(context);
  const newBody = temp.querySelector('#entities-grid-body');
  if (newBody) container.innerHTML = newBody.innerHTML;
}

async function loadEntitiesData() {
  try {
    const { data = [] } = await api.get('/entidadBeneficiaria');
    const list = Array.isArray(data) ? data : data.content || [];
    const settled = await Promise.all(list.map(async (raw) => {
      const id = raw.idEntidadBeneficiaria ?? raw.id;
      const details = raw.datosDeEntidad || raw;
      const name = details.razonSocial || raw.razonSocial || raw.nombre || 'Entidad beneficiaria';
      const meta = [details.tipo, details.rubro].filter(Boolean).join(' · ');
      const address = formatEntityAddress(details.direccion || raw.direccion);

      let activeNeeds = [];
      let needsError = false;
      if (id !== undefined && id !== null) {
        try {
          const { data: needs = [] } = await api.get(`/api/necesidades/entidad/${encodeURIComponent(id)}`);
          activeNeeds = (Array.isArray(needs) ? needs : [])
            .filter((need) => need.activa !== false)
            .map((need) => {
              const isRecurring = need.tipoNecesidad === 'RECURRENTE';
              const covered = need.cantidadCubierta ?? 0;
              const requested = need.cantidadSolicitada ?? need.cantidad ?? 0;
              return {
                subCategoriaNombre: need.subCategoriaNombre || need.descripcion || need.categoria || 'Necesidad',
                typeLabel: isRecurring ? 'Ordinaria' : 'Extraordinaria',
                typeClass: isRecurring ? 'status-depot' : 'status-pending',
                progress: `${covered} de ${requested} cubiertas`,
                detail: isRecurring ? `cada ${need.diasRecurrencia || 0} días` : (need.causa || 'Pedido puntual'),
              };
            });
        } catch {
          needsError = true;
        }
      }
      return { id, name, meta, address, activeNeeds, needsError };
    }));

    renderEntitiesBodyState({ entities: settled, loading: false });
  } catch (err) {
    renderEntitiesBodyState({ error: message(err, 'Ocurrió un error al consultar las entidades beneficiarias.'), loading: false });
    document.querySelector('#btn-retry-entities')?.addEventListener('click', () => {
      renderEntitiesBodyState({ loading: true, skeletons: ENTITY_SKELETON_ROWS });
      loadEntitiesData();
    });
  }
}
function bindSupervisors() { document.querySelector('#supervisor-create')?.addEventListener('submit', async event => { event.preventDefault(); try { const { data } = await api.post('/api/users/supervisores', { email: new FormData(event.currentTarget).get('email') }); showResult('resource-result', data.message || 'Supervisor creado.'); } catch (e) { showResult('resource-result', message(e, 'No se pudo crear el supervisor.'), true); } }); }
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
      data.forEach(cuenta => {
        const item = document.createElement('li');
        const email = document.createElement('strong');
        const state = document.createElement('span');
        email.textContent = cuenta.email;
        state.textContent = cuenta.activa ? 'Cuenta activa' : 'Pendiente de activación';
        item.append(email, state);
        list.append(item);
      });
    } catch (error) {
      status.textContent = message(error, 'No se pudieron cargar las cuentas.');
      status.hidden = false;
      status.setAttribute('role', 'alert');
    }
  };
  form?.addEventListener('submit', async event => {
    event.preventDefault();
    const button = form.querySelector('[type="submit"]');
    button.disabled = true;
    showResult('logistics-access-result', 'Autorizando correo…');
    try {
      await api.post('/api/users/administradores-logistica', { email: new FormData(form).get('email') });
      form.reset();
      showResult('logistics-access-result', 'Correo autorizado. La persona ya puede activar su cuenta desde el ingreso del equipo.');
      await load();
    } catch (error) {
      showResult('logistics-access-result', message(error, 'No se pudo autorizar el correo.'), true);
    } finally {
      button.disabled = false;
    }
  });
  document.querySelector('[data-refresh-logistics]')?.addEventListener('click', load);
  load();
}
function showResult(id, text, error = false) { const box = document.getElementById(id); box.textContent = text; box.hidden = false; if (error) box.setAttribute('role', 'alert'); }
function contactOf(person, medium) { const values = person?.mediosDeContacto; if (Array.isArray(values)) return values.find(item => (item.medio || item.tipoNotificador) === medium)?.valor || ''; const legacy = person?.medioDeContacto; return Array.isArray(legacy?.[medium]) ? legacy[medium][0] || '' : ''; }
function esc(value) { return String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

async function loadDonationsData() {
  try {
    const { data = [] } = await api.get('/donaciones');
    const items = Array.isArray(data) ? data : data.content || [];
    const rows = items.map(mapDonation);
    renderGridBodyState({ donations: rows, loading: false });
    bindDonationRows(document.querySelector('#donations-grid-body'));
  } catch (err) {
    const errorMsg = message(err, 'Ocurrió un error al consultar las donaciones.');
    renderGridBodyState({ error: errorMsg, loading: false });
    document.querySelector('#btn-retry-donations')?.addEventListener('click', () => {
      renderGridBodyState({ loading: true, skeletons: SKELETON_ROWS });
      loadDonationsData();
    });
  }
}

async function fetchSingleDonation(donationId) {
  try {
    const { data } = await api.get(`/donaciones/${encodeURIComponent(donationId)}`);
    if (data && Array.isArray(data.donacionesSegmentadas)) return data;
  } catch {
    /* Si el endpoint individual no trae segmentos completos, se busca en el listado. */
  }
  const { data = [] } = await api.get('/donaciones');
  const items = Array.isArray(data) ? data : data.content || [];
  return items.find((item) => String(item.id) === String(donationId)) || null;
}

async function refreshDonationBlock(donationId) {
  const existingRow = document.querySelector(`[data-donation-row="${CSS.escape(String(donationId))}"]`);
  if (!existingRow) {
    await loadDonationsData();
    return;
  }

  const skeletonRow = parseSingleElement(renderDonationSkeleton({ ...SKELETON_ROWS[0], id: donationId }));
  existingRow.replaceWith(skeletonRow);

  try {
    const updated = await fetchSingleDonation(donationId);
    if (!updated) {
      skeletonRow.remove();
      if (!document.querySelector('#donations-grid-body [data-donation-row]')) {
        renderGridBodyState({ donations: [], loading: false });
      }
      return;
    }
    const freshRow = parseSingleElement(renderDonationRow(mapDonation(updated)));
    skeletonRow.replaceWith(freshRow);
    bindDonationRows(freshRow);
  } catch (error) {
    skeletonRow.replaceWith(existingRow);
    alert(message(error, 'La operación se completó, pero no pudimos actualizar esta donación.'));
  }
}

function bindDonationRows(scope) {
  if (!scope) return;
  bindMatchmaking(scope);
  bindDeletes(scope);
}

async function donationFormPage(page) {
  const id = new URLSearchParams(location.search).get('id');
  let donation = {};
  if (page === 'edit') {
    if (!id) throw new Error('Falta el identificador de la donación.');
    const { data } = await api.get(`/donaciones/${encodeURIComponent(id)}`);
    donation = data;
  }
  return Handlebars.compile(formSource)({
    create: page === 'new', title: page === 'new' ? 'Registrar donación' : 'Editar donación',
    subtitle: page === 'new' ? 'Ingresá los datos y los bienes que entran al depósito.' : 'Actualizá la descripción de esta donación.',
    descripcion: donation.descripcion || '',
  });
}

function bindShell() {
  const toggle = document.querySelector('.menu-toggle');
  toggle?.addEventListener('click', () => {
    const nav = document.querySelector('#dashboard-nav');
    const expanded = toggle.getAttribute('aria-expanded') === 'true';
    toggle.setAttribute('aria-expanded', String(!expanded)); nav.classList.toggle('is-open', !expanded);
  });
  document.querySelector('[data-logout]')?.addEventListener('click', () => { clearSession(); location.assign('/portal/login.html?staff=true'); });
  if (session.user.role !== 'ADMIN') document.querySelector('[data-admin-only]')?.remove();
}

function setupMatchmakingModal() {
  const modal = document.querySelector('#matchmaking-modal');
  if (!modal) return;
  modal.querySelector('[data-close-matchmaking]')?.addEventListener('click', () => modal.close());
  modal.addEventListener('click', (event) => {
    if (event.target === modal) modal.close();
  });
}

function bindDeletes(scope = document) {
  scope.querySelectorAll('[data-delete]').forEach((button) => button.addEventListener('click', async () => {
    if (!confirm(`¿Eliminar la donación “${button.dataset.description}”?`)) return;
    const donationId = button.dataset.delete;
    const row = button.closest('[data-donation-row]');
    if (!row) return;
    const skeletonRow = parseSingleElement(renderDonationSkeleton({ ...SKELETON_ROWS[0], id: donationId }));
    row.replaceWith(skeletonRow);
    try {
      await api.delete(`/donaciones/${encodeURIComponent(donationId)}`);
      skeletonRow.remove();
      if (!document.querySelector('#donations-grid-body [data-donation-row]')) {
        renderGridBodyState({ donations: [], loading: false });
      }
    } catch (error) {
      skeletonRow.replaceWith(row);
      alert(message(error, 'No se pudo eliminar la donación.'));
    }
  }));
}

function bindMatchmaking(scope = document) {
  scope.querySelectorAll('[data-match]').forEach((button) => button.addEventListener('click', () => {
    openMatchmakingModal({
      segmentId: button.dataset.match,
      donationId: button.dataset.donationId,
      segmentLabel: button.dataset.segmentLabel || 'Donacion Segmentada',
    });
  }));
}

async function openMatchmakingModal({ segmentId, donationId, segmentLabel }) {
  const modal = document.querySelector('#matchmaking-modal');
  const info = document.querySelector('#matchmaking-segment-info');
  const body = document.querySelector('#matchmaking-modal-body');
  if (!modal || !body) return;

  const requestId = ++activeMatchmakingRequest;
  if (info) info.textContent = `${segmentLabel} · Donacion Segmentada #${segmentId}`;
  body.innerHTML = renderMatchmakingResults({ loading: true });
  if (!modal.open) modal.showModal();

  try {
    const { data } = await api.get('/matchmaking/ranking', { params: { donacionSegmentadaId: Number(segmentId) } });
    if (requestId !== activeMatchmakingRequest) return;

    const productName = data.subCategoria || segmentLabel.split(' · ')[0] || 'este producto';
    const rawCandidates = data.huboCoincidencias ? (data.coincidencias || []) : [];

    const candidates = rawCandidates.map((entity) => ({
      id: entity.id,
      razonSocial: entity.razonSocial,
      needsLabel: `${entity.cantNecesidadesActivas ?? 0} ${entity.cantNecesidadesActivas === 1 ? 'necesidad activa' : 'necesidades activas'}`,
    }));

    body.innerHTML = renderMatchmakingResults({
      loading: false,
      heading: `${productName} · Entidades compatibles`,
      productName,
      candidates,
    });

    body.querySelectorAll('[data-assign-entity]').forEach((assignButton) => {
      assignButton.addEventListener('click', async () => {
        const allButtons = [...body.querySelectorAll('[data-assign-entity]')];
        allButtons.forEach((btn) => { btn.disabled = true; });
        assignButton.textContent = 'Asignando…';
        try {
          await api.post('/matchmaking/asignar', {
            donacionSegmentadaId: Number(segmentId),
            entidadBeneficiariaId: Number(assignButton.dataset.assignEntity),
          });
          modal.close();
          await refreshDonationBlock(donationId);
        } catch (error) {
          alert(message(error, 'No se pudo asignar esta entidad.'));
          allButtons.forEach((btn) => { btn.disabled = false; });
          assignButton.textContent = 'Asignar';
        }
      });
    });
  } catch (error) {
    if (requestId !== activeMatchmakingRequest) return;
    body.innerHTML = renderMatchmakingResults({
      loading: false,
      error: message(error, 'No se pudo calcular el ranking. Revisá que el Donacion Segmentada siga en depósito.'),
    });
    body.querySelector('[data-retry-matchmaking]')?.addEventListener('click', () => {
      openMatchmakingModal({ segmentId, donationId, segmentLabel });
    });
  }
}

function bindNewForm() {
  const form = document.querySelector('#donation-form');
  const donorSearch = document.querySelector('#donor-search');
  const results = document.querySelector('#donor-results');
  const selected = document.querySelector('#selected-donor');
  const items = document.querySelector('#donation-items');
  let donor = null, nextId = 1, timer;
  const item = Handlebars.compile(itemSource);
  const syncItemsMeta = () => {
    const nodes = [...items.querySelectorAll('.donation-item')];
    nodes.forEach((node, index) => {
      const title = node.querySelector('[data-item-title]');
      if (title) title.textContent = `Bien ${index + 1}`;
      node.setAttribute('aria-label', `Bien ${index + 1}`);
      const removeButton = node.querySelector('[data-remove-item]');
      if (removeButton) {
        removeButton.disabled = nodes.length <= 1;
        removeButton.setAttribute('aria-label', `Quitar bien ${index + 1}`);
      }
    });
  };
  const addItem = () => {
    const id = nextId++;
    items.insertAdjacentHTML('beforeend', item({
      id,
      number: items.querySelectorAll('.donation-item').length + 1,
      cantidadId: `bien-${id}-cantidad`,
      cantidadName: `bien-${id}-cantidad`,
    }));
    bindItem(items.lastElementChild, syncItemsMeta);
    syncItemsMeta();
  };
  addItem();
  document.querySelector('#add-item').addEventListener('click', addItem);
  donorSearch.addEventListener('input', () => {
    donor = null; selected.hidden = true; clearTimeout(timer);
    const query = donorSearch.value.trim(); if (query.length < 3) { results.replaceChildren(); return; }
    timer = setTimeout(async () => {
      try {
        const clean = query.replace(/[.\s-]/g, '');
        const { data } = /^\d+$/.test(clean) ? await api.get('/donantes/dni', { params: { dni: clean } }) : await api.get('/donantes/buscar', { params: { email: query } });
        const list = Array.isArray(data) ? data : data ? [data] : [];
        results.replaceChildren(...list.map((person) => { const button = document.createElement('button'); button.type = 'button'; button.className = 'search-result'; button.textContent = `${person.nombre || person.razonSocial || 'Donante'} · ${person.email || person.dni || ''}`; button.addEventListener('click', () => { donor = person; selected.textContent = `Donante: ${button.textContent}`; selected.hidden = false; donorSearch.value = button.textContent; results.replaceChildren(); }); return button; }));
      } catch { results.textContent = 'No encontramos ese donante.'; }
    }, 300);
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault(); const error = document.querySelector('#donation-error'); error.hidden = true;
    if (!donor?.id) { error.textContent = 'Seleccioná un donante de los resultados.'; error.hidden = false; return; }
    const fd = new FormData(form), goods = [...items.querySelectorAll('.donation-item')].map((node) => readGood(fd, node.dataset.item));
    try { await api.post('/donaciones', { descripcion: fd.get('descripcion'), donanteId: donor.id, bienes: goods }); location.assign('/portal/admin-donaciones.html'); }
    catch (e) { error.textContent = message(e, 'No se pudo guardar la donación.'); error.hidden = false; }
  });
}

function bindOptionGroup(buttons, { attribute, valueKey, onSelect }) {
  const select = (index, focus = false) => {
    const chosen = buttons[index];
    if (!chosen) return;
    buttons.forEach((button, idx) => {
      const active = idx === index;
      button.setAttribute(attribute, String(active));
      button.tabIndex = active ? 0 : -1;
    });
    if (focus) chosen.focus();
    onSelect(chosen.dataset[valueKey], chosen);
  };

  buttons.forEach((button, index) => {
    button.addEventListener('click', () => select(index));
    button.addEventListener('keydown', (event) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      let nextIndex = index;
      if (event.key === 'ArrowRight') nextIndex = (index + 1) % buttons.length;
      if (event.key === 'ArrowLeft') nextIndex = (index - 1 + buttons.length) % buttons.length;
      if (event.key === 'Home') nextIndex = 0;
      if (event.key === 'End') nextIndex = buttons.length - 1;
      select(nextIndex, true);
    });
  });
}

function bindItem(node, onItemsChange) {
  bindSteppers(node);

  node.querySelector('[data-remove-item]')?.addEventListener('click', () => {
    if (document.querySelectorAll('.donation-item').length > 1) {
      node.remove();
      onItemsChange?.();
    }
  });

  const unitInput = node.querySelector('[data-unit-input]');
  const unitLabel = node.querySelector('[data-unit-label]');
  const unitButtons = [...node.querySelectorAll('[data-unit-value]')];
  bindOptionGroup(unitButtons, {
    attribute: 'aria-checked',
    valueKey: 'unitValue',
    onSelect: (value, button) => {
      if (unitInput) unitInput.value = value;
      if (unitLabel && button?.dataset.unitText) unitLabel.textContent = button.dataset.unitText;
    },
  });

  const conditionInput = node.querySelector('[data-condition-input]');
  const conditionButtons = [...node.querySelectorAll('[data-condition-value]')];
  bindOptionGroup(conditionButtons, {
    attribute: 'aria-checked',
    valueKey: 'conditionValue',
    onSelect: (value) => { if (conditionInput) conditionInput.value = value; },
  });

  const typeInput = node.querySelector('[data-type-input]');
  const typeTabs = [...node.querySelectorAll('[data-good-type]')];
  const typePanel = node.querySelector('.donation-type-slot');
  const perishableBlock = node.querySelector('[data-perishable]');
  const durableBlock = node.querySelector('[data-durable]');
  const expirationInput = perishableBlock?.querySelector('input');

  bindOptionGroup(typeTabs, {
    attribute: 'aria-selected',
    valueKey: 'goodType',
    onSelect: (value, tab) => {
      if (typeInput) typeInput.value = value;
      if (typePanel && tab?.id) typePanel.setAttribute('aria-labelledby', tab.id);
      const perishable = value === 'PERECEDERO';
      if (perishableBlock) perishableBlock.hidden = !perishable;
      if (durableBlock) durableBlock.hidden = perishable;
      if (expirationInput) expirationInput.required = perishable;
    },
  });
}

function readGood(fd, id) {
  const get = (name) => String(fd.get(`bien-${id}-${name}`) || '').trim();
  const type = get('tipo');
  const good = { nombre: get('nombre'), descripcion: get('descripcion'), foto: get('foto') || undefined, cantidad: Number(get('cantidad')), subCategoria: { categoria: get('categoria'), descripcion: get('subcategoria'), unidad: get('unidad') }, tipo: type };
  if (type === 'PERECEDERO') good.fechaVencimiento = `${get('vencimiento')}T12:00:00-03:00`; else good.estadoBien = get('estado');
  return good;
}

function bindEditForm() {
  document.querySelector('#donation-form').addEventListener('submit', async (event) => {
    event.preventDefault(); const id = new URLSearchParams(location.search).get('id');
    try { await api.put(`/donaciones/${encodeURIComponent(id)}`, { descripcion: new FormData(event.currentTarget).get('descripcion') }); location.assign('/portal/admin-donaciones.html'); }
    catch (error) { const box = document.querySelector('#donation-error'); box.textContent = message(error, 'No se pudo actualizar.'); box.hidden = false; }
  });
}

function message(error, fallback) {
  const body = error?.response?.data;
  if (typeof body === 'string' && body.trim()) return body;
  return body?.detail || body?.message || error?.message || fallback;
}
function showFatal(error) { document.querySelector('#app').textContent = message(error, 'No se pudo cargar la administración.'); }
