import Handlebars from 'handlebars';
import legalTemplate from '../views/templates/legal.hbs?raw';
import '../views/styles/index.css';

const content = {
  legal: {
    title: 'Información legal',
    sections: [
      { title: 'Sobre DonaTrack', text: 'DonaTrack es una plataforma desarrollada en el marco del Trabajo Práctico Anual de Diseño de Sistemas (UTN) para gestionar donaciones materiales entre personas donantes y entidades beneficiarias.' },
      { title: 'Uso de la plataforma', text: 'Al registrarte aceptás usar DonaTrack de buena fe, cargar información verdadera y no utilizarla con fines distintos a la donación de bienes.' },
      { title: 'Responsabilidad', text: 'DonaTrack facilita la registración, asignación y seguimiento de las donaciones. La entrega física de los bienes la coordinan el depósito y el equipo de logística.' },
    ],
  },
  privacidad: {
    title: 'Política de privacidad',
    sections: [
      { title: 'Qué datos guardamos', text: 'Guardamos los datos de identificación y contacto que ingresás al registrarte, y el historial de tus donaciones o de las donaciones que recibe tu entidad.' },
      { title: 'Para qué los usamos', text: 'Los usamos para asignar donaciones, avisarte sobre su estado por el medio de contacto que elegiste y calcular métricas e incentivos.' },
      { title: 'Qué se muestra públicamente', text: 'En la página pública y en el mapa solo se muestran la entidad beneficiaria, qué se entregó y cuándo. Nunca se publican datos personales de las personas donantes.' },
      { title: 'Tus derechos', text: 'Podés pedir acceder, corregir o eliminar tus datos escribiendo al equipo de DonaTrack.' },
    ],
  },
};

const key = location.pathname.endsWith('/privacidad.html') ? 'privacidad' : 'legal';
document.querySelector('#app').innerHTML = Handlebars.compile(legalTemplate)(content[key]);
