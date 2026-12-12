import Handlebars from 'handlebars';
import { api } from '../../models/api.js';
import { cachedGet, clearCache } from '../../models/cache.js';
import { formatEntidadBeneficiariaAddress } from '../../models/formatters.js';
import { seedSubcategories } from '../../models/subcategorias.js';
import { errorMessage } from '../ui.js';
import adminEntidadesBeneficiariasSource from '../../views/templates/admin-entidades-beneficiarias.hbs?raw';

const renderAdminEntidadesBeneficiarias = Handlebars.compile(adminEntidadesBeneficiariasSource);

const ENTIDAD_BENEFICIARIA_SKELETON_ROWS = [
  { nameWidthClass: 'skeleton-w-75', metaWidthClass: 'skeleton-w-55', addressWidthClass: 'skeleton-w-80', needTitleWidthClass: 'skeleton-w-60', needSubWidthClass: 'skeleton-w-75' },
  { nameWidthClass: 'skeleton-w-65', metaWidthClass: 'skeleton-w-50', addressWidthClass: 'skeleton-w-70', needTitleWidthClass: 'skeleton-w-55', needSubWidthClass: 'skeleton-w-80' },
  { nameWidthClass: 'skeleton-w-80', metaWidthClass: 'skeleton-w-60', addressWidthClass: 'skeleton-w-75', needTitleWidthClass: 'skeleton-w-65', needSubWidthClass: 'skeleton-w-70' },
  { nameWidthClass: 'skeleton-w-70', metaWidthClass: 'skeleton-w-50', addressWidthClass: 'skeleton-w-65', needTitleWidthClass: 'skeleton-w-50', needSubWidthClass: 'skeleton-w-75' },
];

export function renderEntidadesBeneficiariasSkeleton() {
  return renderAdminEntidadesBeneficiarias({ loading: true, skeletons: ENTIDAD_BENEFICIARIA_SKELETON_ROWS });
}

function renderEntidadesBeneficiariasBodyState(context) {
  const container = document.querySelector('#entidades-beneficiarias-grid-body');
  if (!container) return;
  const temp = document.createElement('div');
  temp.innerHTML = renderAdminEntidadesBeneficiarias(context);
  const newBody = temp.querySelector('#entidades-beneficiarias-grid-body');
  if (newBody) container.innerHTML = newBody.innerHTML;
}

export async function loadEntidadesBeneficiariasData() {
  try {
    const settled = await cachedGet('entidades', async () => {
      const { data = [] } = await api.get('/entidadBeneficiaria');
      const list = Array.isArray(data) ? data : data.content || [];
      return Promise.all(list.map(async (raw) => {
        const id = raw.idEntidadBeneficiaria ?? raw.id;
        const details = raw.datosDeEntidad || raw;
        const name = details.razonSocial || raw.razonSocial || raw.nombre || 'Entidad beneficiaria';
        const meta = [details.tipo, details.rubro].filter(Boolean).join(' · ');
        const address = formatEntidadBeneficiariaAddress(details.direccion || raw.direccion);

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
    });

    renderEntidadesBeneficiariasBodyState({ entidadesBeneficiarias: settled, loading: false });
  } catch (err) {
    renderEntidadesBeneficiariasBodyState({ error: errorMessage(err, 'Ocurrió un error al consultar las entidades beneficiarias.'), loading: false });
    document.querySelector('#btn-retry-entidades-beneficiarias')?.addEventListener('click', () => {
      clearCache('entidades');
      renderEntidadesBeneficiariasBodyState({ loading: true, skeletons: ENTIDAD_BENEFICIARIA_SKELETON_ROWS });
      loadEntidadesBeneficiariasData();
    });
  }
}
