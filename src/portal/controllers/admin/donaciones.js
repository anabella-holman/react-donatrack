import Handlebars from 'handlebars';
import { api } from '../../models/api.js';
import { statusMeta } from '../../models/formatters.js';
import { addSubcategoryToCache, prefetchSubcategories, seedSubcategories } from '../../models/subcategorias.js';
import { bindSteppers } from '../stepper.js';
import { bindSubcategoryAutocomplete, createDebouncedSearch } from '../autocomplete.js';
import { bindOptionGroup, errorMessage } from '../ui.js';
import donationsSource from '../../views/templates/admin-donations.hbs?raw';
import donationRowSource from '../../views/templates/admin-donation-row.hbs?raw';
import donationSkeletonSource from '../../views/templates/admin-donation-skeleton.hbs?raw';
import matchmakingResultsSource from '../../views/templates/admin-matchmaking-results.hbs?raw';
import formSource from '../../views/templates/admin-donation-form.hbs?raw';
import itemSource from '../../views/templates/donation-item.hbs?raw';
import numberStepperSource from '../../views/templates/number-stepper.hbs?raw';

Handlebars.registerPartial('adminDonationRow', donationRowSource);
Handlebars.registerPartial('adminDonationSkeleton', donationSkeletonSource);
Handlebars.registerPartial('numberStepper', numberStepperSource);

const renderDonationsTemplate = Handlebars.compile(donationsSource);
const renderDonationRow = Handlebars.compile(donationRowSource);
const renderDonationSkeleton = Handlebars.compile(donationSkeletonSource);
const renderMatchmakingResults = Handlebars.compile(matchmakingResultsSource);
const renderDonationForm = Handlebars.compile(formSource);
const renderDonationItem = Handlebars.compile(itemSource);

const SKELETON_ROWS = [
  { descWidthClass: 'skeleton-w-80', itemTitleWidthClass: 'skeleton-w-60', itemSubWidthClass: 'skeleton-w-80', donanteWidthClass: 'skeleton-w-70', destWidthClass: 'skeleton-w-65' },
  { descWidthClass: 'skeleton-w-65', itemTitleWidthClass: 'skeleton-w-55', itemSubWidthClass: 'skeleton-w-75', donanteWidthClass: 'skeleton-w-85', destWidthClass: 'skeleton-w-60' },
  { descWidthClass: 'skeleton-w-85', itemTitleWidthClass: 'skeleton-w-70', itemSubWidthClass: 'skeleton-w-80', donanteWidthClass: 'skeleton-w-60', destWidthClass: 'skeleton-w-70' },
  { descWidthClass: 'skeleton-w-70', itemTitleWidthClass: 'skeleton-w-50', itemSubWidthClass: 'skeleton-w-75', donanteWidthClass: 'skeleton-w-75', destWidthClass: 'skeleton-w-80' },
  { descWidthClass: 'skeleton-w-75', itemTitleWidthClass: 'skeleton-w-60', itemSubWidthClass: 'skeleton-w-70', donanteWidthClass: 'skeleton-w-70', destWidthClass: 'skeleton-w-65' },
];

let activeMatchmakingRequest = 0;

export function renderDonationsSkeleton() {
  return renderDonationsTemplate({ loading: true, skeletons: SKELETON_ROWS });
}

function mapDonation(item) {
  const segments = (item.donacionesSegmentadas || []).map((segment) => ({
    ...segment,
    ...statusMeta(segment.estado),
    unit: segment.unidad || '',
    entidadBeneficiaria: segment.entidadNombre || segment.entidadBeneficiariaNombre,
  }));
  return {
    ...item,
    destinations: [...new Set(segments.map((segment) => segment.entidadBeneficiaria).filter(Boolean))].join(', ') || 'Sin asignar',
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

export function setupMatchmakingModal() {
  const modal = document.querySelector('#matchmaking-modal');
  if (!modal) return;
  modal.querySelector('[data-close-matchmaking]')?.addEventListener('click', () => modal.close());
  modal.addEventListener('click', (event) => {
    if (event.target === modal) modal.close();
  });
}

export async function loadDonationsData() {
  try {
    const { data = [] } = await api.get('/donaciones');
    const items = Array.isArray(data) ? data : data.content || [];
    seedSubcategories('ADMIN', { donations: items });
    const rows = items.map(mapDonation);
    renderGridBodyState({ donations: rows, loading: false });
    bindDonationRows(document.querySelector('#donations-grid-body'));
  } catch (err) {
    renderGridBodyState({ error: errorMessage(err, 'Ocurrió un error al consultar las donaciones.'), loading: false });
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
    alert(errorMessage(error, 'La operación se completó, pero no pudimos actualizar esta donación.'));
  }
}

function bindDonationRows(scope) {
  if (!scope) return;
  bindMatchmaking(scope);
  bindDeletes(scope);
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
      alert(errorMessage(error, 'No se pudo eliminar la donación.'));
    }
  }));
}

function bindMatchmaking(scope = document) {
  scope.querySelectorAll('[data-match]').forEach((button) => button.addEventListener('click', () => {
    openMatchmakingModal({
      segmentId: button.dataset.match,
      donationId: button.dataset.donationId,
      segmentLabel: button.dataset.segmentLabel || 'Segmento',
    });
  }));
}

async function openMatchmakingModal({ segmentId, donationId, segmentLabel }) {
  const modal = document.querySelector('#matchmaking-modal');
  const info = document.querySelector('#matchmaking-segment-info');
  const body = document.querySelector('#matchmaking-modal-body');
  if (!modal || !body) return;

  const requestId = ++activeMatchmakingRequest;
  if (info) info.textContent = `${segmentLabel} · Segmento #${segmentId}`;
  body.innerHTML = renderMatchmakingResults({ loading: true });
  if (!modal.open) modal.showModal();

  try {
    const { data } = await api.get('/matchmaking/ranking', { params: { donacionSegmentadaId: Number(segmentId) } });
    if (requestId !== activeMatchmakingRequest) return;

    const productName = data.subCategoria || segmentLabel.split(' · ')[0] || 'este producto';
    const rawCandidates = data.huboCoincidencias ? (data.coincidencias || []) : [];

    const candidates = rawCandidates.map((entidadBeneficiaria) => ({
      id: entidadBeneficiaria.id,
      razonSocial: entidadBeneficiaria.razonSocial,
      needsLabel: `${entidadBeneficiaria.cantNecesidadesActivas ?? 0} ${entidadBeneficiaria.cantNecesidadesActivas === 1 ? 'necesidad activa' : 'necesidades activas'}`,
    }));

    body.innerHTML = renderMatchmakingResults({
      loading: false,
      heading: `${productName} · Entidades compatibles`,
      productName,
      candidates,
    });

    body.querySelectorAll('[data-assign-entidad-beneficiaria]').forEach((assignButton) => {
      assignButton.addEventListener('click', async () => {
        const allButtons = [...body.querySelectorAll('[data-assign-entidad-beneficiaria]')];
        allButtons.forEach((btn) => { btn.disabled = true; });
        assignButton.textContent = 'Asignando…';
        try {
          await api.post('/matchmaking/asignar', {
            donacionSegmentadaId: Number(segmentId),
            entidadBeneficiariaId: Number(assignButton.dataset.assignEntidadBeneficiaria),
          });
          modal.close();
          await refreshDonationBlock(donationId);
        } catch (error) {
          alert(errorMessage(error, 'No se pudo asignar esta entidad.'));
          allButtons.forEach((btn) => { btn.disabled = false; });
          assignButton.textContent = 'Asignar';
        }
      });
    });
  } catch (error) {
    if (requestId !== activeMatchmakingRequest) return;
    body.innerHTML = renderMatchmakingResults({
      loading: false,
      error: errorMessage(error, 'No se pudo calcular el ranking. Revisá que el segmento siga en depósito.'),
    });
    body.querySelector('[data-retry-matchmaking]')?.addEventListener('click', () => {
      openMatchmakingModal({ segmentId, donationId, segmentLabel });
    });
  }
}

export async function donationFormPage(page) {
  const id = new URLSearchParams(location.search).get('id');
  let donation = {};
  if (page === 'edit') {
    if (!id) throw new Error('Falta el identificador de la donación.');
    const { data } = await api.get(`/donaciones/${encodeURIComponent(id)}`);
    donation = data;
  }
  return renderDonationForm({
    create: page === 'new',
    title: page === 'new' ? 'Registrar donación' : 'Editar donación',
    subtitle: page === 'new' ? 'Ingresá los datos y los bienes que entran al depósito.' : 'Actualizá la descripción de esta donación.',
    descripcion: donation.descripcion || '',
  });
}

export function bindNewForm() {
  const form = document.querySelector('#donation-form');
  const donanteSearch = document.querySelector('#donante-search');
  const results = document.querySelector('#donante-results');
  const selected = document.querySelector('#selected-donante');
  const items = document.querySelector('#donation-items');
  let donante = null;
  let nextId = 1;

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
    items.insertAdjacentHTML('beforeend', renderDonationItem({
      id,
      number: items.querySelectorAll('.donation-item').length + 1,
      cantidadId: `bien-${id}-cantidad`,
      cantidadName: `bien-${id}-cantidad`,
    }));
    bindItem(items.lastElementChild, syncItemsMeta);
    syncItemsMeta();
  };

  addItem();
  prefetchSubcategories('ADMIN');
  document.querySelector('#add-item').addEventListener('click', addItem);

  const donanteSearcher = createDebouncedSearch({
    delay: 300,
    onSearch: async (query, signal) => {
      const clean = query.replace(/[.\s-]/g, '');
      const { data } = /^\d+$/.test(clean)
        ? await api.get('/donantes/dni', { params: { dni: clean }, signal })
        : await api.get('/donantes/buscar', { params: { email: query }, signal });
      if (signal.aborted || donanteSearch.value.trim() !== query) return;
      const list = Array.isArray(data) ? data : data ? [data] : [];
      if (!list.length) {
        results.textContent = 'No encontramos ese donante.';
        donanteSearch.setAttribute('aria-expanded', 'true');
        return;
      }
      results.replaceChildren(...list.map((person) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'search-result';
        button.setAttribute('role', 'option');
        button.textContent = `${person.nombre || person.razonSocial || 'Donante'} · ${person.email || person.dni || ''}`;
        button.addEventListener('click', () => {
          donanteSearcher.cancel();
          donante = person;
          selected.textContent = `Donante: ${button.textContent}`;
          selected.hidden = false;
          donanteSearch.value = button.textContent;
          donanteSearch.setAttribute('aria-expanded', 'false');
          results.replaceChildren();
        });
        return button;
      }));
      donanteSearch.setAttribute('aria-expanded', 'true');
    },
    onError: () => {
      results.textContent = 'No encontramos ese donante.';
      donanteSearch.setAttribute('aria-expanded', 'true');
    },
  });

  donanteSearch.addEventListener('input', () => {
    donante = null;
    selected.hidden = true;
    const query = donanteSearch.value.trim();
    if (query.length < 3) {
      donanteSearcher.cancel();
      donanteSearch.setAttribute('aria-expanded', 'false');
      results.replaceChildren();
      return;
    }
    donanteSearcher.run(query);
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const error = document.querySelector('#donation-error');
    error.hidden = true;
    if (!donante?.id) {
      error.textContent = 'Seleccioná un donante de los resultados.';
      error.hidden = false;
      return;
    }
    const fd = new FormData(form);
    const goods = [...items.querySelectorAll('.donation-item')].map((node) => readGood(fd, node.dataset.item));
    try {
      await api.post('/donaciones', { descripcion: fd.get('descripcion'), donanteId: donante.id, bienes: goods });
      goods.forEach((good) => addSubcategoryToCache('ADMIN', good.subCategoria?.descripcion, good.subCategoria?.categoria));
      location.assign('/portal/admin-donaciones.html');
    } catch (e) {
      error.textContent = errorMessage(e, 'No se pudo guardar la donación.');
      error.hidden = false;
    }
  });
}

function bindItem(node, onItemsChange) {
  bindSteppers(node);

  const categorySelect = node.querySelector('select[name$="-categoria"]');
  const subcategoryAutocomplete = bindSubcategoryAutocomplete(
    node.querySelector('[data-subcategory-input]'),
    node.querySelector('[data-subcategory-results]'),
    {
      role: 'ADMIN',
      getCategory: () => categorySelect?.value || '',
    },
  );
  categorySelect?.addEventListener('change', () => {
    subcategoryAutocomplete.refresh();
  });

  node.querySelector('[data-remove-item]')?.addEventListener('click', () => {
    if (document.querySelectorAll('.donation-item').length > 1) {
      subcategoryAutocomplete.destroy();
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
  const good = {
    nombre: get('nombre'),
    descripcion: get('descripcion'),
    foto: get('foto') || undefined,
    cantidad: Number(get('cantidad')),
    subCategoria: { categoria: get('categoria'), descripcion: get('subcategoria'), unidad: get('unidad') },
    tipo: type,
  };
  if (type === 'PERECEDERO') good.fechaVencimiento = `${get('vencimiento')}T12:00:00-03:00`;
  else good.estadoBien = get('estado');
  return good;
}

export function bindEditForm() {
  document.querySelector('#donation-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const id = new URLSearchParams(location.search).get('id');
    try {
      await api.put(`/donaciones/${encodeURIComponent(id)}`, { descripcion: new FormData(event.currentTarget).get('descripcion') });
      location.assign('/portal/admin-donaciones.html');
    } catch (error) {
      const box = document.querySelector('#donation-error');
      box.textContent = errorMessage(error, 'No se pudo actualizar.');
      box.hidden = false;
    }
  });
}
