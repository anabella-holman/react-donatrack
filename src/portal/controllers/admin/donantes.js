import Handlebars from 'handlebars';
import { api } from '../../models/api.js';
import { bindDonanteFormControls, buildDonantePayload, validateDonanteExtraFields } from '../../models/donante-form.js';
import { errorMessage } from '../ui.js';
import donanteCamposSource from '../../views/templates/donante-campos.hbs?raw';
import adminDonanteNuevoSource from '../../views/templates/admin-donante-nuevo.hbs?raw';
import adminDonantesListaSource from '../../views/templates/admin-donantes-lista.hbs?raw';

Handlebars.registerPartial('donanteCampos', donanteCamposSource);
const renderAdminDonanteNuevo = Handlebars.compile(adminDonanteNuevoSource);
const renderAdminDonantesLista = Handlebars.compile(adminDonantesListaSource);

function contactOf(person, medium) {
  const values = person?.mediosDeContacto;
  if (Array.isArray(values)) return values.find((item) => (item.medio || item.tipoNotificador) === medium)?.valor || '';
  const legacy = person?.medioDeContacto;
  return Array.isArray(legacy?.[medium]) ? legacy[medium][0] || '' : '';
}

function showResult(id, text, error = false) {
  const box = document.getElementById(id);
  if (!box) return;
  box.textContent = text;
  box.hidden = false;
  if (error) box.setAttribute('role', 'alert');
}

export function renderAdminDonanteNuevoSkeleton() {
  return renderAdminDonanteNuevo({ loading: true });
}

export async function renderDonantesResourcePage(page) {
  if (page === 'admin-donantes') {
    return '<header class="page-heading"><div><h1>Gestión de donantes</h1><p>Administrá el directorio de donantes.</p></div></header><div class="dashboard-grid" role="region" aria-label="Accesos rápidos de donantes"><a class="dashboard-panel quick-link" href="/portal/admin-donantes-lista.html"><h2>Ver donantes</h2><p>Buscar, editar o dar de baja registros.</p></a><a class="dashboard-panel quick-link" href="/portal/admin-donantes-nuevo.html"><h2>Nuevo donante</h2><p>Registrar una persona humana o jurídica.</p></a><a class="dashboard-panel quick-link" href="/portal/admin-donantes-importar.html"><h2>Importar archivo</h2><p>Cargar donantes desde CSV o Excel.</p></a></div>';
  }
  if (page === 'admin-donantes-lista') {
    const { data } = await api.get('/donantes');
    const donantes = (Array.isArray(data) ? data : []).map((d) => ({
      name: d.persona?.nombre ? `${d.persona.nombre} ${d.persona.apellido || ''}`.trim() : (d.persona?.razonSocial || d.nombre || d.razonSocial || ''),
      email: contactOf(d.persona, 'EMAIL') || d.email || '',
      type: d.persona?.tipoPersona || d.tipoPersona || '',
      document: d.persona?.nroDocumento || d.dni || d.persona?.cuit || '',
    }));
    return renderAdminDonantesLista({ donantes });
  }
  if (page === 'admin-donantes-importar') {
    return '<header class="page-heading"><div><h1>Importar donantes</h1><p>Seleccioná un archivo CSV o Excel para cargar varios registros.</p></div></header><form id="donante-import" class="registration-form dashboard-panel" aria-label="Formulario de importación de donantes"><label class="field"><span>Archivo CSV o Excel *</span><input name="file" type="file" accept=".csv,.xlsx,.xls" required></label><p id="resource-result" class="status-message" role="status" aria-live="polite" hidden></p><button class="button button-primary" type="submit">Importar donantes</button></form>';
  }
  return null;
}

export function mountAdminDonanteNuevoForm() {
  const container = document.querySelector('#admin-donante-form-container');
  if (!container) return;

  const extractContainerHtml = (loading) => {
    const temp = document.createElement('div');
    temp.innerHTML = renderAdminDonanteNuevo({ loading });
    return temp.querySelector('#admin-donante-form-container')?.innerHTML || '';
  };

  requestAnimationFrame(() => {
    container.innerHTML = extractContainerHtml(false);
    const form = container.querySelector('#donante-create');
    if (!form) return;
    const errorBox = form.querySelector('#resource-error');
    const controls = bindDonanteFormControls(form, {
      onTypeChange: () => { if (errorBox) errorBox.hidden = true; },
    });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (errorBox) errorBox.hidden = true;
      if (!form.reportValidity()) return;

      const tipo = controls.getType();
      const validationError = validateDonanteExtraFields(form, tipo);
      if (validationError) {
        showResult('resource-error', validationError, true);
        return;
      }

      const payload = buildDonantePayload(form, tipo);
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
        showResult('resource-error', errorMessage(e, 'No se pudo guardar el donante.'), true);
      }
    });
  });
}

export function bindDonantes() {
  document.querySelector('#donante-filter')?.addEventListener('input', (e) => {
    const query = e.target.value.toLowerCase();
    document.querySelectorAll('[data-donante-row]').forEach((row) => {
      row.hidden = !row.textContent.toLowerCase().includes(query);
    });
  });

  document.querySelectorAll('[data-delete-donante]').forEach((button) => {
    button.addEventListener('click', async () => {
      if (!confirm(`¿Eliminar el registro de ${button.dataset.deleteDonante}?`)) return;
      try {
        await api.delete(`/donantes/${encodeURIComponent(button.dataset.deleteDonante)}`);
        button.closest('tr').remove();
      } catch (e) {
        alert(errorMessage(e, 'No se pudo eliminar.'));
      }
    });
  });

  const dialog = document.querySelector('#edit-donante-dialog');
  const edit = document.querySelector('#donante-edit');
  document.querySelectorAll('[data-edit-donante]').forEach((button) => {
    button.addEventListener('click', async () => {
      try {
        const { data } = await api.get(`/donantes/${encodeURIComponent(button.dataset.editDonante)}`);
        const p = data.persona || data;
        const human = p.tipoPersona === 'HUMANA' || Boolean(p.nombre);
        edit.dataset.kind = human ? 'humano' : 'juridico';
        edit.elements.originalEmail.value = button.dataset.editDonante;
        edit.elements.email.value = contactOf(p, 'EMAIL') || button.dataset.editDonante;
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
        alert(errorMessage(e, 'No se pudo cargar el donante.'));
      }
    });
  });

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
      location.reload();
    } catch (e) {
      showResult('edit-error', errorMessage(e, 'No se pudo actualizar el donante.'), true);
    }
  });

  document.querySelector('#donante-import')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const file = new FormData(event.currentTarget).get('file');
    const body = new FormData();
    body.append('file', file);
    try {
      const { data } = await api.post('/donantes/importar', body, { headers: { 'Content-Type': undefined }, timeout: 180000 });
      showResult('resource-result', data.message || 'Importación completada.');
    } catch (e) {
      showResult('resource-result', errorMessage(e, 'No se pudo importar el archivo.'), true);
    }
  });
}
