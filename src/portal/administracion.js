import Handlebars from 'handlebars';
import { api } from './shared/api.js';
import { clearSession, hasRole, readSession } from './shared/session.js';
import shellSource from './templates/admin-shell.hbs?raw';
import donationsSource from './templates/admin-donations.hbs?raw';
import donorsSource from './templates/admin-donors.hbs?raw';
import formSource from './templates/admin-donation-form.hbs?raw';
import itemSource from './templates/donation-item.hbs?raw';
import './styles.css';

const SKELETON_ROWS = [
  { descWidth: '78%', itemTitleWidth: '60%', itemSubWidth: '82%', donorWidth: '70%', destWidth: '65%' },
  { descWidth: '65%', itemTitleWidth: '55%', itemSubWidth: '75%', donorWidth: '85%', destWidth: '60%' },
  { descWidth: '82%', itemTitleWidth: '68%', itemSubWidth: '80%', donorWidth: '62%', destWidth: '72%' },
  { descWidth: '70%', itemTitleWidth: '52%', itemSubWidth: '78%', donorWidth: '75%', destWidth: '80%' },
  { descWidth: '75%', itemTitleWidth: '58%', itemSubWidth: '70%', donorWidth: '68%', destWidth: '64%' },
];

const DONOR_SKELETON_ROWS = [
  { nameClass: 'skeleton-w-75', emailClass: 'skeleton-w-85', docClass: 'skeleton-w-60' },
  { nameClass: 'skeleton-w-65', emailClass: 'skeleton-w-75', docClass: 'skeleton-w-50' },
  { nameClass: 'skeleton-w-80', emailClass: 'skeleton-w-70', docClass: 'skeleton-w-65' },
  { nameClass: 'skeleton-w-60', emailClass: 'skeleton-w-85', docClass: 'skeleton-w-55' },
  { nameClass: 'skeleton-w-70', emailClass: 'skeleton-w-65', docClass: 'skeleton-w-60' },
  { nameClass: 'skeleton-w-75', emailClass: 'skeleton-w-80', docClass: 'skeleton-w-50' },
];

/**
 * Configuracion declarativa de criterios de busqueda excluyentes para donantes.
 * Cada criterio define su propio endpoint, parametro y reglas de entrada para
 * evitar combinaciones incompatibles.
 */
const DONOR_FILTERS = [
  {
    key: 'email',
    label: 'Correo electrónico',
    fieldLabel: 'Correo electrónico',
    placeholder: 'Ej: maria@correo.com (mín. 2 caracteres)',
    inputType: 'text',
    inputMode: 'email',
    minLength: 2,
    maxLength: 254,
    endpoint: '/donantes/buscar/email',
    param: 'email',
    hint: 'Buscá por coincidencia parcial o exacta de correo electrónico.',
  },
  {
    key: 'nombre',
    label: 'Nombre o razón social',
    fieldLabel: 'Nombre o razón social',
    placeholder: 'Ej: Carlos o Fundación (mín. 2 caracteres)',
    inputType: 'text',
    inputMode: 'text',
    minLength: 2,
    maxLength: 254,
    endpoint: '/donantes/buscar/nombre',
    param: 'nombre',
    hint: 'Buscá por nombre, apellido o razón social.',
  },
];

function renderDonationsSkeleton() {
  return Handlebars.compile(donationsSource)({ loading: true, skeletons: SKELETON_ROWS });
}

function readDonorsQuery() {
  const params = new URLSearchParams(location.search);
  const pagina = Math.max(1, Number.parseInt(params.get('pagina') || '1', 10) || 1);
  const filtroParam = params.get('filtro');
  const activeFilter = DONOR_FILTERS.find((item) => item.key === filtroParam) || DONOR_FILTERS[0];
  const termino = (params.get('termino') || '').trim();
  return { pagina, activeFilter, termino };
}

function buildDonorsViewModel(overrides = {}) {
  const { pagina, activeFilter, termino } = readDonorsQuery();
  const filters = DONOR_FILTERS.map((item) => ({
    ...item,
    selected: item.key === activeFilter.key,
  }));
  return {
    filters,
    activeFilter,
    termino,
    pagina,
    prevPage: pagina - 1,
    nextPage: pagina + 1,
    hasPrev: pagina > 1,
    hasNext: false,
    showPagination: false,
    ...overrides,
  };
}

function renderDonorsSkeleton() {
  return Handlebars.compile(donorsSource)(
    buildDonorsViewModel({ loading: true, skeletons: DONOR_SKELETON_ROWS }),
  );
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
  else if (page === 'admin-donantes-lista') inner = renderDonorsSkeleton();
  else if (page === 'admin-donacion-nueva') inner = await donationFormPage('new');
  else if (page === 'admin-donacion-editar') inner = await donationFormPage('edit');
  else inner = await resourcePage(page);
  document.querySelector('#app').innerHTML = Handlebars.compile(shellSource)({
    user: { name: session.user.nombre || session.user.name || 'Usuario', email: session.user.email, role: session.user.role },
    active: { donations: page.startsWith('admin-donacion'), donors: page.startsWith('admin-donante'), entities: page === 'admin-entidades', supervisors: page.startsWith('admin-supervisor'), logistics: page === 'admin-logistica' }, content: new Handlebars.SafeString(inner),
  });
  bindShell();
  if (page === 'admin-donaciones') loadDonationsData();
  if (page === 'admin-donantes-lista') {
    bindDonorsFilterForm();
    bindDonorEditDialog();
    loadDonorsData();
  }
  if (page === 'admin-donacion-nueva') bindNewForm();
  if (page === 'admin-donacion-editar') bindEditForm();
  if (page === 'admin-donantes-nuevo' || page === 'admin-donantes-importar') bindDonors();
  if (page === 'admin-entidades') bindEntities();
  if (page.startsWith('admin-supervisores')) bindSupervisors(page);
  if (page === 'admin-logistica') bindLogistica();
}

async function resourcePage(page) {
  if (page === 'admin-donantes') return `<header class="page-heading"><div><h1>Gestión de donantes</h1><p>Administrá el directorio de donantes.</p></div></header><div class="dashboard-grid"><a class="dashboard-panel quick-link" href="/portal/admin-donantes-lista.html"><h2>Ver donantes</h2><p>Buscar, editar o dar de baja registros.</p></a><a class="dashboard-panel quick-link" href="/portal/admin-donantes-nuevo.html"><h2>Nuevo donante</h2><p>Registrar una persona humana o jurídica.</p></a><a class="dashboard-panel quick-link" href="/portal/admin-donantes-importar.html"><h2>Importar archivo</h2><p>Cargar donantes desde CSV o Excel.</p></a></div>`;
  if (page === 'admin-donantes-nuevo') return `<header class="page-heading"><div><h1>Nuevo donante</h1><p>Alta manual para el directorio administrativo.</p></div></header><form id="donor-create" class="registration-form dashboard-panel"><label class="field"><span>Tipo de persona</span><select name="tipo"><option value="humano">Persona humana</option><option value="juridico">Persona jurídica</option></select></label><div id="human-fields"><label class="field"><span>Nombre *</span><input name="nombre" required></label><label class="field"><span>Apellido *</span><input name="apellido" required></label><label class="field"><span>DNI *</span><input name="dni" required></label><label class="field"><span>Género</span><input name="genero"></label><label class="field"><span>Fecha de nacimiento</span><input name="fechaNacimiento" type="date"></label></div><div id="legal-fields" hidden><label class="field"><span>Razón social *</span><input name="razonSocial"></label><label class="field"><span>CUIT *</span><input name="cuit"></label><label class="field"><span>Tipo de organización</span><select name="organizacion"><option>ONG</option><option>EMPRESA</option><option>INSTITUCION</option><option>GUBERNAMENTAL</option></select></label><label class="field"><span>Rubro</span><input name="rubro"></label><label class="field"><span>Nombre del representante</span><input name="representanteNombre"></label><label class="field"><span>Apellido del representante</span><input name="representanteApellido"></label><label class="field"><span>DNI del representante</span><input name="representanteDni"></label></div><label class="field"><span>Correo electrónico *</span><input name="email" type="email" required></label><label class="field"><span>Teléfono</span><input name="telefono" type="tel"></label><label class="field"><span>Calle</span><input name="calle"></label><label class="field"><span>Altura</span><input name="altura" type="number" min="0"></label><p id="resource-error" class="form-error" hidden></p><button class="button button-primary">Guardar donante</button></form>`;
  if (page === 'admin-donantes-importar') return `<header class="page-heading"><div><h1>Importar donantes</h1><p>Seleccioná un archivo CSV o Excel para cargar varios registros.</p></div></header><form id="donor-import" class="registration-form dashboard-panel"><label class="field"><span>Archivo CSV o Excel *</span><input name="file" type="file" accept=".csv,.xlsx,.xls" required></label><p id="resource-result" class="status-message" hidden></p><button class="button button-primary">Importar donantes</button></form>`;
  if (page === 'admin-entidades') { const { data } = await api.get('/entidadBeneficiaria'); return `<header class="page-heading"><div><h1>Entidades beneficiarias</h1><p>Directorio y necesidades informadas.</p></div></header><section class="dashboard-grid">${(Array.isArray(data)?data:[]).map(e=>`<article class="dashboard-panel entity-card"><h2>${esc(e.nombre||e.razonSocial||'Entidad')}</h2><p>${esc(e.email||'')}</p><form data-access-form="${esc(e.id)}" class="inline-form"><label class="field"><span>Correo de acceso</span><input type="email" name="email" required value="${esc(e.email||'')}"></label><button class="button button-outline">Habilitar acceso</button></form><button class="button button-quiet" data-needs="${esc(e.id)}">Ver necesidades</button><div data-needs-result="${esc(e.id)}"></div></article>`).join('')||'<p>No hay entidades registradas.</p>'}</section>`; }
  if (page === 'admin-supervisores' || page === 'admin-supervisores-nuevo') {
    if (session.user.role !== 'ADMIN') throw new Error('Solo una cuenta administradora puede gestionar supervisores.');
    if (page.endsWith('nuevo')) return `<header class="page-heading"><div><h1>Nuevo supervisor</h1><p>Invitá a una persona por correo electrónico.</p></div></header><form id="supervisor-create" class="registration-form dashboard-panel"><label class="field"><span>Correo electrónico *</span><input name="email" type="email" required></label><p id="resource-result" class="status-message" hidden></p><button class="button button-primary">Crear supervisor</button></form>`;
    const { data } = await api.get('/api/users/supervisores'); return `<header class="page-heading"><div><h1>Supervisores</h1><p>Cuentas con acceso de supervisión.</p></div><a href="/portal/admin-supervisores-nuevo.html" class="button button-primary">Nuevo supervisor</a></header><section class="dashboard-panel table-wrap"><table class="data-table"><thead><tr><th>Correo</th><th>Alta</th><th>Estado</th></tr></thead><tbody>${(Array.isArray(data)?data:[]).map(s=>`<tr><td>${esc(s.email)}</td><td>${esc(s.createdAt||'')}</td><td>${s.activo===false?'Inactivo':'Activo'}</td></tr>`).join('')||'<tr><td colspan="3">No hay supervisores registrados.</td></tr>'}</tbody></table></section>`;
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

function bindDonorsFilterForm() {
  const form = document.querySelector('#donor-filter-form');
  const input = document.querySelector('#donor-search-term');
  const label = document.querySelector('#donor-filter-field-label');
  const hint = document.querySelector('#donor-filter-hint');
  if (!form || !input) return;

  form.querySelectorAll('input[name="filtro"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      const config = DONOR_FILTERS.find((item) => item.key === radio.value);
      if (!config) return;
      if (label) label.textContent = config.fieldLabel;
      if (hint) hint.textContent = config.hint;
      input.type = config.inputType || 'text';
      input.inputMode = config.inputMode || 'text';
      input.minLength = config.minLength;
      input.maxLength = config.maxLength;
      input.placeholder = config.placeholder;
      if (config.pattern) input.pattern = config.pattern;
      else input.removeAttribute('pattern');
      input.focus();
    });
  });
}

function mapDonorRow(d) {
  const rawEmail = contactOf(d.persona, 'EMAIL') || d.email || '';
  const name = d.persona?.nombre
    ? `${d.persona.nombre} ${d.persona.apellido || ''}`.trim()
    : d.persona?.razonSocial || d.nombre || d.razonSocial || '—';
  let kind = '';
  if (d.persona?.tipoPersona) kind = d.persona.tipoPersona;
  else if (d.persona?.razonSocial || d.razonSocial) kind = 'Jurídica';
  else if (d.persona?.nombre || d.persona?.nroDocumento || d.dni) kind = 'Humana';
  else if (d.tipoPersona) kind = d.tipoPersona;

  const isMutedKind = kind.toLowerCase().startsWith('jur');
  const documentValue = d.persona?.nroDocumento || d.persona?.cuit || d.dni || '';

  return {
    name,
    rawEmail,
    email: rawEmail || '—',
    kind,
    isMutedKind,
    document: documentValue,
  };
}

function showDonorsSkeleton() {
  const tbody = document.querySelector('#donors-table-body');
  const pagination = document.querySelector('#donors-pagination');
  if (pagination) pagination.replaceChildren();
  if (!tbody) return;
  const temp = document.createElement('div');
  temp.innerHTML = renderDonorsSkeleton();
  const skeletonBody = temp.querySelector('#donors-table-body');
  if (skeletonBody) tbody.innerHTML = skeletonBody.innerHTML;
}

async function loadDonorsData() {
  const tbody = document.querySelector('#donors-table-body');
  const pagination = document.querySelector('#donors-pagination');
  const { pagina, activeFilter, termino } = readDonorsQuery();

  try {
    const { data } = termino
      ? await api.get(activeFilter.endpoint, { params: { [activeFilter.param]: termino } })
      : await api.get('/donantes', { params: { pagina } });
    const donantes = Array.isArray(data) ? data : [];
    const donors = donantes.map(mapDonorRow);
    const fullHtml = Handlebars.compile(donorsSource)(
      buildDonorsViewModel({
        loading: false,
        donors,
        hasNext: !termino && donors.length > 0,
        showPagination: !termino && (pagina > 1 || donors.length > 0),
      }),
    );
    const temp = document.createElement('div');
    temp.innerHTML = fullHtml;
    const newBody = temp.querySelector('#donors-table-body');
    const newPagination = temp.querySelector('#donors-pagination');
    if (newBody && tbody) tbody.innerHTML = newBody.innerHTML;
    if (newPagination && pagination) pagination.innerHTML = newPagination.innerHTML;
    bindDonorRowActions();
  } catch (err) {
    const errorMsg = message(err, 'Ocurrió un error al consultar los donantes.');
    const fullHtml = Handlebars.compile(donorsSource)(
      buildDonorsViewModel({ loading: false, error: errorMsg, showPagination: false }),
    );
    const temp = document.createElement('div');
    temp.innerHTML = fullHtml;
    const newBody = temp.querySelector('#donors-table-body');
    if (newBody && tbody) tbody.innerHTML = newBody.innerHTML;
    if (pagination) pagination.replaceChildren();
    document.querySelector('#btn-retry-donors')?.addEventListener('click', () => {
      showDonorsSkeleton();
      loadDonorsData();
    });
  }
}

function bindDonorRowActions() {
  document.querySelectorAll('[data-delete-donor]').forEach((button) => button.addEventListener('click', async () => {
    if (!confirm(`¿Eliminar el registro de ${button.dataset.deleteDonor}?`)) return;
    button.disabled = true;
    try {
      await api.delete(`/donantes/${encodeURIComponent(button.dataset.deleteDonor)}`);
      button.closest('tr')?.remove();
      if (!document.querySelector('#donors-table-body [data-donor-row]')) {
        showDonorsSkeleton();
        loadDonorsData();
      }
    } catch (e) {
      button.disabled = false;
      alert(message(e, 'No se pudo eliminar.'));
    }
  }));

  const dialog = document.querySelector('#edit-donor-dialog');
  const edit = document.querySelector('#donor-edit');
  document.querySelectorAll('[data-edit-donor]').forEach((button) => button.addEventListener('click', async () => {
    try {
      const errorBox = document.querySelector('#edit-error');
      if (errorBox) { errorBox.hidden = true; errorBox.textContent = ''; }
      const { data } = await api.get(`/donantes/${encodeURIComponent(button.dataset.editDonor)}`);
      const p = data.persona || data;
      const human = p.tipoPersona === 'HUMANA' || Boolean(p.nombre);
      edit.dataset.kind = human ? 'humano' : 'juridico';
      edit.elements.originalEmail.value = button.dataset.editDonor;
      edit.elements.email.value = contactOf(p, 'EMAIL') || button.dataset.editDonor;
      edit.elements.telefono.value = contactOf(p, 'SMS') || contactOf(p, 'WHATSAPP');
      edit.elements.calle.value = p.direccion?.calle1 || p.direccion?.calle || '';
      edit.elements.altura.value = p.direccion?.altura || '';
      document.querySelector('#edit-human-fields').hidden = !human;
      document.querySelector('#edit-legal-fields').hidden = human;
      edit.elements.nombre.required = human;
      edit.elements.apellido.required = human;
      edit.elements.dni.required = human;
      edit.elements.razonSocial.required = !human;
      edit.elements.nombre.value = p.nombre || '';
      edit.elements.apellido.value = p.apellido || '';
      edit.elements.dni.value = p.nroDocumento || '';
      edit.elements.razonSocial.value = p.razonSocial || '';
      edit.elements.tipo.value = p.tipo || 'ONG';
      edit.elements.rubro.value = p.rubro || '';
      dialog.showModal();
    } catch (e) {
      alert(message(e, 'No se pudo cargar el donante.'));
    }
  }));
}

function bindDonorEditDialog() {
  const dialog = document.querySelector('#edit-donor-dialog');
  const edit = document.querySelector('#donor-edit');
  document.querySelector('[data-close-dialog]')?.addEventListener('click', () => dialog.close());
  edit?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const fd = new FormData(edit);
    const human = edit.dataset.kind === 'humano';
    const email = String(fd.get('email') || '').trim();
    const phone = String(fd.get('telefono') || '').trim();
    const medium = phone ? { medio: 'SMS', valor: phone } : null;
    const body = {
      ...(human
        ? { nombre: fd.get('nombre'), apellido: fd.get('apellido'), nroDocumento: fd.get('dni') }
        : { razonSocial: fd.get('razonSocial'), tipo: fd.get('tipo'), rubro: fd.get('rubro') }),
      mediosDeContacto: [{ medio: 'EMAIL', valor: email }, ...(medium ? [medium] : [])],
      medioPredeterminado: { medio: 'EMAIL', valor: email },
      direccion: fd.get('calle') || fd.get('altura')
        ? { calle: String(fd.get('calle') || ''), calle1: String(fd.get('calle') || ''), altura: Number(fd.get('altura')) || 0 }
        : undefined,
    };
    try {
      await api.put(`/donantes/${encodeURIComponent(fd.get('originalEmail'))}/${edit.dataset.kind}`, body);
      dialog.close();
      showDonorsSkeleton();
      await loadDonorsData();
    } catch (e) {
      showResult('edit-error', message(e, 'No se pudo actualizar el donante.'), true);
    }
  });
}

function bindDonors() {
  const create=document.querySelector('#donor-create'); if(create){const kind=create.elements.tipo;kind.addEventListener('change',()=>{const legal=kind.value==='juridico';document.querySelector('#human-fields').hidden=legal;document.querySelector('#legal-fields').hidden=!legal;create.elements.nombre.required=!legal;create.elements.apellido.required=!legal;create.elements.dni.required=!legal;create.elements.razonSocial.required=legal;create.elements.cuit.required=legal;});create.addEventListener('submit',async event=>{event.preventDefault();const fd=new FormData(create),legal=fd.get('tipo')==='juridico',email=String(fd.get('email')||''),phone=String(fd.get('telefono')||''),address=fd.get('calle')||fd.get('altura')?{calle:String(fd.get('calle')||''),calle1:String(fd.get('calle')||''),altura:Number(fd.get('altura'))||0}:undefined,common={mediosDeContacto:[{medio:'EMAIL',valor:email},...(phone?[{medio:'SMS',valor:phone}]:[])],medioPredeterminado:{medio:'EMAIL',valor:email},direccion:address},body=legal?{...common,razonSocial:fd.get('razonSocial'),tipo:fd.get('organizacion'),rubro:fd.get('rubro'),representantes:fd.get('representanteNombre')&&fd.get('representanteApellido')?[{nombre:fd.get('representanteNombre'),apellido:fd.get('representanteApellido'),nroDocumento:Number(fd.get('representanteDni'))||0}]:undefined}:{...common,nombre:fd.get('nombre'),apellido:fd.get('apellido'),nroDocumento:fd.get('dni'),genero:fd.get('genero')||undefined,fechaNacimiento:fd.get('fechaNacimiento')||undefined};try{await api.post(`/donantes/${legal?'juridico':'humano'}`,body);location.assign('/portal/admin-donantes-lista.html');}catch(e){showResult('resource-error',message(e,'No se pudo guardar el donante.'),true);}});}
  document.querySelector('#donor-import')?.addEventListener('submit',async event=>{event.preventDefault();const file=new FormData(event.currentTarget).get('file');const body=new FormData();body.append('file',file);try{const {data}=await api.post('/donantes/importar',body,{headers:{'Content-Type':undefined},timeout:180000});showResult('resource-result',data.message||'Importación completada.');}catch(e){showResult('resource-result',message(e,'No se pudo importar el archivo.'),true);}});
}

function bindEntities(){document.querySelectorAll('[data-access-form]').forEach(form=>form.addEventListener('submit',async event=>{event.preventDefault();try{await api.post('/api/users/entidades',{entidadId:Number(form.dataset.accessForm),email:new FormData(form).get('email')});alert('Acceso habilitado.');}catch(e){alert(message(e,'No se pudo habilitar el acceso.'));}}));document.querySelectorAll('[data-needs]').forEach(button=>button.addEventListener('click',async()=>{const box=document.querySelector(`[data-needs-result="${button.dataset.needs}"]`);try{const {data}=await api.get(`/api/necesidades/entidad/${button.dataset.needs}`);box.textContent=(data||[]).map(n=>`${n.descripcion||n.categoria||'Necesidad'} · ${n.cantidad||''}`).join(' | ')||'La entidad no tiene necesidades publicadas.';}catch(e){box.textContent=message(e,'No se pudieron cargar las necesidades.');}}));}
function bindSupervisors(){document.querySelector('#supervisor-create')?.addEventListener('submit',async event=>{event.preventDefault();try{const {data}=await api.post('/api/users/supervisores',{email:new FormData(event.currentTarget).get('email')});showResult('resource-result',data.message||'Supervisor creado.');}catch(e){showResult('resource-result',message(e,'No se pudo crear el supervisor.'),true);}});}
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
function showResult(id,text,error=false){const box=document.getElementById(id);box.textContent=text;box.hidden=false;if(error)box.setAttribute('role','alert');}
function contactOf(person,medium){const values=person?.mediosDeContacto;if(Array.isArray(values))return values.find(item=>(item.medio||item.tipoNotificador)===medium)?.valor||'';const legacy=person?.medioDeContacto;return Array.isArray(legacy?.[medium])?legacy[medium][0]||'':'';}
function esc(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}

async function loadDonationsData() {
  const container = document.querySelector('#donations-grid-body');
  try {
    const { data = [] } = await api.get('/donaciones');
    const items = Array.isArray(data) ? data : data.content || [];
    const rows = items.map((item) => ({
      ...item,
      destinations: [...new Set((item.donacionesSegmentadas || []).map((s) => s.entidadNombre || s.entidadBeneficiariaNombre).filter(Boolean))].join(', ') || 'Sin asignar',
      donacionesSegmentadas: (item.donacionesSegmentadas || []).map((s) => ({ ...s, unit: s.unidad || '', entity: s.entidadNombre || s.entidadBeneficiariaNombre })),
    }));
    const fullHtml = Handlebars.compile(donationsSource)({ donations: rows, loading: false });
    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = fullHtml;
    const newBody = tempDiv.querySelector('#donations-grid-body');
    if (newBody && container) {
      container.innerHTML = newBody.innerHTML;
    }
    bindMatchmaking();
    bindDeletes();
  } catch (err) {
    const errorMsg = message(err, 'Ocurrió un error al consultar las donaciones.');
    const fullHtml = Handlebars.compile(donationsSource)({ error: errorMsg, loading: false });
    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = fullHtml;
    const newBody = tempDiv.querySelector('#donations-grid-body');
    if (newBody && container) {
      container.innerHTML = newBody.innerHTML;
    }
    document.querySelector('#btn-retry-donations')?.addEventListener('click', () => {
      container.innerHTML = Handlebars.compile(donationsSource)({ loading: true, skeletons: SKELETON_ROWS });
      const tempDiv2 = document.createElement('div');
      tempDiv2.innerHTML = container.innerHTML;
      const skelBody = tempDiv2.querySelector('#donations-grid-body');
      if (skelBody) container.innerHTML = skelBody.innerHTML;
      loadDonationsData();
    });
  }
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

function bindDeletes() {
  document.querySelectorAll('[data-delete]').forEach((button) => button.addEventListener('click', async () => {
    if (!confirm(`¿Eliminar la donación “${button.dataset.description}”?`)) return;
    button.disabled = true;
    try { await api.delete(`/donaciones/${encodeURIComponent(button.dataset.delete)}`); location.reload(); }
    catch (error) { alert(message(error, 'No se pudo eliminar la donación.')); button.disabled = false; }
  }));
}

function bindMatchmaking() {
  document.querySelectorAll('[data-match]').forEach((button) => button.addEventListener('click', async () => {
    const box = document.querySelector(`[data-match-result="${button.dataset.match}"]`);
    button.disabled = true; button.textContent = 'Calculando…';
    try {
      const { data } = await api.get('/matchmaking/ranking', { params: { donacionSegmentadaId: Number(button.dataset.match) } });
      const candidates = data.huboCoincidencias ? data.coincidencias : [...new Map([...(data.rankingCompatibilidad || []), ...(data.rankingSubAtendidos || [])].map((entity) => [entity.id, entity])).values()];
      box.replaceChildren();
      const title = document.createElement('p'); title.textContent = `${data.subCategoria || 'Bien'} · ${data.huboCoincidencias ? 'Entidades compatibles' : 'Ranking sugerido'}`; box.append(title);
      if (!candidates.length) { const empty = document.createElement('p'); empty.textContent = 'No hay entidades con una necesidad compatible.'; box.append(empty); return; }
      candidates.forEach((entity) => {
        const row = document.createElement('div'); row.className = 'match-candidate';
        const label = document.createElement('span'); label.textContent = `${entity.razonSocial} · ${entity.cantNecesidadesActivas} necesidades activas`;
        const assign = document.createElement('button'); assign.type = 'button'; assign.className = 'button button-outline'; assign.textContent = 'Asignar';
        assign.addEventListener('click', async () => {
          assign.disabled = true;
          try { await api.post('/matchmaking/asignar', { donacionSegmentadaId: Number(button.dataset.match), entidadBeneficiariaId: entity.id }); location.reload(); }
          catch (error) { alert(message(error, 'No se pudo asignar esta entidad.')); assign.disabled = false; }
        });
        row.append(label, assign); box.append(row);
      });
    } catch (error) { box.textContent = message(error, 'No se pudo calcular el ranking. Revisá que el segmento siga en depósito.'); }
    finally { button.disabled = false; button.textContent = 'Actualizar sugerencias'; }
  }));
}

function bindNewForm() {
  const form = document.querySelector('#donation-form');
  const donorSearch = document.querySelector('#donor-search');
  const results = document.querySelector('#donor-results');
  const selected = document.querySelector('#selected-donor');
  const items = document.querySelector('#donation-items');
  let donor = null, nextId = 1, timer;
  const item = Handlebars.compile(itemSource);
  const addItem = () => { items.insertAdjacentHTML('beforeend', item({ id: nextId, number: nextId })); nextId++; bindItem(items.lastElementChild); };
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

function bindItem(node) {
  node.querySelector('[data-remove-item]')?.addEventListener('click', () => { if (document.querySelectorAll('.donation-item').length > 1) node.remove(); });
  node.querySelector('[data-type-select]')?.addEventListener('change', (event) => {
    const perishable = event.target.value === 'PERECEDERO'; node.querySelector('[data-perishable]').hidden = !perishable; node.querySelector('[data-durable]').hidden = perishable;
    node.querySelector('[data-perishable] input').required = perishable; node.querySelector('[data-durable] select').required = !perishable;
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
