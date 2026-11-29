# Reglas de arquitectura

- **Plataforma:** HTML5 multipágina, JavaScript moderno, Handlebars para plantillas y Vite para desarrollo y compilación.
- **Presentación:** el diseño propio vive en hojas CSS externas; los atributos de estilo inline se reservan únicamente para contenido generado por bibliotecas externas.
- **Navegación:** cada vista tiene su propio documento HTML y los enlaces usan navegación estándar del navegador. Los identificadores de recursos se pasan mediante query parameters.
- **Estado de sesión:** `src/sin-react/shared/session.js` mantiene el formato persistido compatible con las sesiones ya emitidas por el cliente anterior.
- **API:** `src/sin-react/shared/api.js` centraliza Axios, URL de gateway, autorización Bearer y salida controlada ante respuestas 401.
- **Vistas:** los documentos están en `sin-react/`; sus controladores usan plantillas Handlebars en `src/sin-react/templates/` y los estilos en `src/sin-react/styles.css`.
- **Integraciones externas:** Leaflet conserva el mapa público y Google Identity Services mantiene el acceso/registro social.

## Reglas de implementación

1. Mantener el HTML semántico y los controles accesibles por teclado.
2. No introducir frameworks de UI, enrutadores de cliente ni atributos de estilo para el diseño propio.
3. Compartir lógica transversal mediante módulos JavaScript pequeños en `src/sin-react/shared/`.
4. Escapar los datos en plantillas Handlebars y sanitizar cualquier contenido que se inserte como HTML.
