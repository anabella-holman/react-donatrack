import Handlebars from 'handlebars';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './styles.css';
import { api } from './shared/api.js';
import { readSession } from './shared/session.js';
import headerTemplate from './templates/header.hbs?raw';
import footerTemplate from './templates/footer.hbs?raw';
import landingTemplate from './templates/landing.hbs?raw';
import donationCardTemplate from './templates/donation-card.hbs?raw';

const PASOS = [
  { title: 'Publicá una donación', description: 'Contanos qué querés donar y en qué condiciones está.' },
  { title: 'Conectá con una entidad', description: 'Las entidades beneficiarias reciben las donaciones que necesitan.' },
  { title: 'Seguí cada entrega', description: 'Consultá el recorrido de tu donación hasta su destino.' },
];

function hasSession() {
  return Boolean(readSession());
}

function renderPage() {
  Handlebars.registerPartial('header', headerTemplate);
  Handlebars.registerPartial('footer', footerTemplate);
  const template = Handlebars.compile(landingTemplate);
  const currentSession = readSession();
  document.querySelector('#app').innerHTML = template({
    authenticated: hasSession(),
    dashboardUrl: currentSession?.user?.role === 'DONANTE' ? '/sin-react/donante-actividad.html' : '/dashboard',
    year: new Date().getFullYear(),
    steps: PASOS.map((step, index) => ({ ...step, number: index + 1 })),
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
      entity: donacion.entidad || 'una entidad beneficiaria',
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

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

renderPage();
loadDonations();
loadDeliveriesMap();
