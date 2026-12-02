import Handlebars from 'handlebars';
import { api } from '../../models/api.js';
import { formatEntityAddress } from '../../models/formatters.js';
import { seedSubcategories } from '../../models/subcategorias.js';
import { errorMessage } from '../ui.js';
import adminEntitiesSource from '../../views/templates/admin-entidades-beneficiarias.hbs?raw';

const renderAdminEntities = Handlebars.compile(adminEntitiesSource);

const ENTITY_SKELETON_ROWS = [
  { nameWidthClass: 'skeleton-w-75', metaWidthClass: 'skeleton-w-55', addressWidthClass: 'skeleton-w-80', needTitleWidthClass: 'skeleton-w-60', needSubWidthClass: 'skeleton-w-75' },
  { nameWidthClass: 'skeleton-w-65', metaWidthClass: 'skeleton-w-50', addressWidthClass: 'skeleton-w-70', needTitleWidthClass: 'skeleton-w-55', needSubWidthClass: 'skeleton-w-80' },
  { nameWidthClass: 'skeleton-w-80', metaWidthClass: 'skeleton-w-60', addressWidthClass: 'skeleton-w-75', needTitleWidthClass: 'skeleton-w-65', needSubWidthClass: 'skeleton-w-70' },
  { nameWidthClass: 'skeleton-w-70', metaWidthClass: 'skeleton-w-50', addressWidthClass: 'skeleton-w-65', needTitleWidthClass: 'skeleton-w-50', needSubWidthClass: 'skeleton-w-75' },
];

export function renderEntitiesSkeleton() {
  return renderAdminEntities({ loading: true, skeletons: ENTITY_SKELETON_ROWS });
}

function renderEntitiesBodyState(context) {
  const container = document.querySelector('#entities-grid-body');
  if (!container) return;
  const temp = document.createElement('div');
  temp.innerHTML = renderAdminEntities(context);
  const newBody = temp.querySelector('#entities-grid-body');
  if (newBody) container.innerHTML = newBody.innerHTML;
}

export async function loadEntitiesData() {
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
          if (Array.isArray(needs) && needs.length) {
            seedSubcategories('ADMIN', { needs });
          }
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
    renderEntitiesBodyState({ error: errorMessage(err, 'Ocurrió un error al consultar las entidades beneficiarias.'), loading: false });
    document.querySelector('#btn-retry-entities')?.addEventListener('click', () => {
      renderEntitiesBodyState({ loading: true, skeletons: ENTITY_SKELETON_ROWS });
      loadEntitiesData();
    });
  }
}
