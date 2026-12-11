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
