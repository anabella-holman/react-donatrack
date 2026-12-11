import Handlebars from 'handlebars';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import '../views/styles/index.css';
import { api } from '../models/api.js';
import { readSession } from '../models/session.js';
import { escapeHtml } from './ui.js';
import headerTemplate from '../views/templates/header.hbs?raw';
import footerTemplate from '../views/templates/footer.hbs?raw';
import landingTemplate from '../views/templates/landing.hbs?raw';
import donationCardTemplate from '../views/templates/donation-card.hbs?raw';

const markerIconUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABkAAAApCAYAAADAk4LOAAAFgUlEQVR4Aa1XA5BjWRTN2oW17d3YaZtr2962HUzbDNpjszW24mRt28p47v7zq/bXZtrp/lWnXr337j3nPCe85NcypgSFdugCpW5YoDAMRaIMqRi6aKq5E3YqDQO3qAwjVWrD8Ncq/RBpykd8oZUb/kaJutow8r1aP9II0WmLKLIsJyv1w/kqw9Ch2MYdB++12Onxee/QMwvf4/Dk/Lfp/i4nxTXtOoQ4pW5Aj7wpici1A9erdAN2OH64x8OSP9j3Ft3b7aWkTg/Fm91siTra0f9on5sQr9INejH6CUUUpavjFNq1B+Oadhxmnfa8RfEmN8VNAsQhPqF55xHkMzz3jSmChWU6f7/XZKNH+9+hBLOHYozuKQPxyMPUKkrX/K0uWnfFaJGS1QPRtZsOPtr3NsW0uyh6NNCOkU3Yz+bXbT3I8G3xE5EXLXtCXbbqwCO9zPQYPRTZ5vIDXD7U+w7rFDEoUUf7ibHIR4y6bLVPXrz8JVZEql13trxwue/uDivd3fkWRbS6/IA2bID4uk0UpF1N8qLlbBlXs4Ee7HLTfV1j54APvODnSfOWBqtKVvjgLKzF5YdEk5ewRkGlK0i33Eofffc7HT56jD7/6U+qH3Cx7SBLNntH5YIPvODnyfIXZYRVDPqgHtLs5ABHD3YzLuespb7t79FY34DjMwrVrcTuwlT55YMPvOBnRrJ4VXTdNnYug5ucHLBjEpt30701A3Ts+HEa73u6dT3FNWwflY86eMHPk+Yu+i6pzUpRrW7SNDg5JHR4KapmM5Wv2E8Tfcb1HoqqHMHU+uWDD7zg54mz5/2BSnizi9T1Dg4QQXLToGNCkb6tb1NU+QAlGr1++eADrzhn/u8Q2YZhQVlZ5+CAOtqfbhmaUCS1ezNFVm2imDbPmPng5wmz+gwh+oHDce0eUtQ6OGDIyR0uUhUsoO3vfDmmgOezH0mZN59x7MBi++WDL1g/eEiU3avlidO671bkLfwbw5XV2P8Pzo0ydy4t2/0eu33xYSOMOD8hTf4CrBtGMSoXfPLchX+J0ruSePw3LZeK0juPJbYzrhkH0io7B3k164hiGvawhOKMLkrQLyVpZg8rHFW7E2uHOL888IBPlNZ1FPzstSJM694fWr6RwpvcJK60+0HCILTBzZLFNdtAzJaohze60T8qBzyh5ZuOg5e7uwQppofEmf2++DYvmySqGBuKaicF1blQjhuHdvCIMvp8whTTfZzI7RldpwtSzL+F1+wkdZ2TBOW2gIF88PBTzD/gpeREAMEbxnJcaJHNHrpzji0gQCS6hdkEeYt9DF/2qPcEC8RM28Hwmr3sdNyht00byAut2k3gufWNtgtOEOFGUwcXWNDbdNbpgBGxEvKkOQsxivJx33iow0Vw5S6SVTrpVq11ysA2Rp7gTfPfktc6zhtXBBC+adRLshf6sG2RfHPZ5EAc4sVZ83yCN00Fk/4kggu40ZTvIEm5g24qtU4KjBrx/BTTH8ifVASAG7gKrnWxJDcU7x8X6Ecczhm3o6YicvsLXWfh3Ch1W0k8x0nXF+0fFxgt4phz8QvypiwCCFKMqXCnqXExjq10beH+UUA7+nG6mdG/Pu0f3LgFcGrl2s0kNNjpmoJ9o4B29CMO8dMT4Q5ox8uitF6fqsrJOr8qnwNbRzv6hSnG5wP+64C7h9lp30hKNtKdWjtdkbuPA19nJ7Tz3zR/ibgARbhb4AlhavcBebmTHcFl2fvYEnW0ox9xMxKBS8btJ+KiEbq9zA4RthQXDhPa0T9TEe69gWupwc6uBUphquXgf+/FrIjweHQS4/pduMe5ERUMHUd9xv8ZR98CxkS4F2n3EUrUZ10EYNw7BWm9x1GiPssi3GgiGRDKWRYZfXlON+dfNbM+GgIwYdwAAAAASUVORK5CYII=';

L.Icon.Default.mergeOptions({
  iconUrl: markerIconUrl,
  iconRetinaUrl: markerIconUrl,
  shadowUrl: null,
});

function hasSession() {
  return Boolean(readSession());
}

function renderPage() {
  Handlebars.registerPartial('header', headerTemplate);
  Handlebars.registerPartial('footer', footerTemplate);
  const template = Handlebars.compile(landingTemplate);
  document.querySelector('#app').innerHTML = template({
    authenticated: hasSession(),
    year: new Date().getFullYear(),
  });
}

function descripcionDonacion(donacion) {
  const unidades = { KG: 'kg', LITROS: 'l', METROS: 'm', UNIDADES: 'u.' };
  const unidad = donacion.unidad ? (unidades[donacion.unidad] || donacion.unidad.toLowerCase()) : '';
  const nombre = donacion.subCategoria || donacion.categoria || 'donación';
  return `${donacion.cantidad} ${unidad} de ${nombre}`.replace(/\s+/g, ' ');
}

function fechaCorta(value) {
  if (!value || Number.isNaN(new Date(value).getTime())) return 'Fecha no disponible';
  return new Date(value).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' });
}

async function loadDonations() {
  const container = document.querySelector('#donations');
  try {
    const { data } = await api.get('/api/publico/donaciones/destacadas', { params: { limite: 6 } });
    container.setAttribute('aria-busy', 'false');
    if (!data.length) {
      container.innerHTML = '<p class="status-message">Este mes todavía no hubo entregas. ¡Tu donación puede ser la primera!</p>';
      return;
    }

    const card = Handlebars.compile(donationCardTemplate);
    container.innerHTML = data.map((donacion) => card({
      category: donacion.categoria || 'Sin categoría',
      description: descripcionDonacion(donacion),
      entidadBeneficiaria: donacion.entidad || 'una entidad beneficiaria',
      date: fechaCorta(donacion.fechaEntrega),
    })).join('');
  } catch {
    container.setAttribute('aria-busy', 'false');
    container.innerHTML = '<p class="status-message" role="alert">No pudimos cargar las donaciones destacadas en este momento.</p>';
  }
}

async function loadDeliveriesMap() {
  const caption = document.querySelector('#map-caption');
  try {
    const { data } = await api.get('/api/publico/entregas');
    const deliveries = data.filter((item) => item.latitud !== null && item.longitud !== null);
    const center = deliveries.length ? [deliveries[0].latitud, deliveries[0].longitud] : [-34.6037, -58.3816];
    const map = L.map('deliveries-map', { scrollWheelZoom: false }).setView(center, deliveries.length ? 12 : 4);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);

    deliveries.forEach((donacion) => {
      L.marker([donacion.latitud, donacion.longitud])
        .addTo(map)
        .bindPopup(`<strong>${escapeHtml(donacion.entidad || 'Entidad beneficiaria')}</strong><br>${escapeHtml(descripcionDonacion(donacion))}<br>Entregada el ${escapeHtml(fechaCorta(donacion.fechaEntrega))}`);
    });
    caption.textContent = deliveries.length
      ? `${deliveries.length} ${deliveries.length === 1 ? 'entrega realizada' : 'entregas realizadas'}. Tocá un marcador para ver el detalle.`
      : 'Todavía no hay entregas con ubicación para mostrar.';
  } catch {
    caption.textContent = 'No pudimos cargar el mapa en este momento. Probá recargar la página en unos minutos.';
    caption.setAttribute('role', 'alert');
  }
}

const TOP_DONANTE_TEMPLATE = `
  <article class="donation-card top-donante-card">
    <div class="donation-card-header">
      <span class="badge">🏆 1.º Puesto</span>
      <span class="donation-date">{{periodo}}</span>
    </div>
    <h3>{{nombreDonante}}</h3>
    <p>{{cantidadTexto}}</p>
  </article>
`;

async function loadTopDonanteMes() {
  const container = document.querySelector('#top-donante-mes');
  if (!container) return;
  try {
    const { data } = await api.get('/api/publico/top-donante-mes');
    container.setAttribute('aria-busy', 'false');
    if (!Array.isArray(data) || !data.length) {
      container.innerHTML = '<p class="status-message">Todavía no hay donaciones registradas en el mes vigente.</p>';
      return;
    }

    const card = Handlebars.compile(TOP_DONANTE_TEMPLATE);
    container.innerHTML = data.map((item) => {
      const mes = String(item.mes).padStart(2, '0');
      const cant = Number(item.cantidadDonaciones) || 0;
      return card({
        nombreDonante: item.nombreDonante || 'Donante Anónimo',
        periodo: `${mes}/${item.anio}`,
        cantidadTexto: `${cant} ${cant === 1 ? 'donación registrada' : 'donaciones registradas'}`,
      });
    }).join('');
  } catch {
    container.setAttribute('aria-busy', 'false');
    container.innerHTML = '<p class="status-message" role="alert">No pudimos cargar el top donante del mes en este momento.</p>';
  }
}

const RANKING_TOP3_TEMPLATE = `
  <article class="donation-card top-donante-card">
    <div class="donation-card-header">
      <span class="badge">🏅 #{{posicion}}</span>
      <span class="donation-date">{{periodo}}</span>
    </div>
    <h3>{{nombreDonante}}</h3>
    <p>{{misionesTexto}}</p>
  </article>
`;

async function loadRankingMensualTop3() {
  const container = document.querySelector('#ranking-mensual-top3-list');
  if (!container) return;
  try {
    const { data } = await api.get('/incentivos/publico/ranking-mensual-top3');
    container.setAttribute('aria-busy', 'false');
    if (!Array.isArray(data) || !data.length) {
      container.innerHTML = '<p class="status-message">Todavía no hay un ranking mensual consolidado para mostrar.</p>';
      return;
    }

    const card = Handlebars.compile(RANKING_TOP3_TEMPLATE);
    container.innerHTML = data.map((item) => {
      const mes = String(item.mes).padStart(2, '0');
      const cant = Number(item.misionesCompletadas) || 0;
      return card({
        posicion: item.posicion,
        nombreDonante: item.nombreDonante || 'Donante Anónimo',
        periodo: `${mes}/${item.anio}`,
        misionesTexto: `${cant} ${cant === 1 ? 'misión cumplida' : 'misiones cumplidas'}`,
      });
    }).join('');
  } catch {
    container.setAttribute('aria-busy', 'false');
    container.innerHTML = '<p class="status-message" role="alert">No pudimos cargar el ranking mensual en este momento.</p>';
  }
}

renderPage();
loadDonations();
loadTopDonanteMes();
loadRankingMensualTop3();
loadDeliveriesMap();
