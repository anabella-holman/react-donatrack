# Vistas autenticadas de DonaTrack

El cliente ofrece paneles multipágina para donantes y entidades, más las vistas administrativas para donaciones, donantes, entidades beneficiarias y supervisores. Cada documento HTML carga su controlador JavaScript, que valida el rol de sesión, solicita los datos a la API y renderiza plantillas Handlebars.

La navegación entre páginas utiliza enlaces HTML y mantiene el identificador del recurso mediante parámetros de consulta cuando corresponde. La hoja `src/sin-react/styles.css` define el diseño responsive compartido, incluido el menú lateral y su control para pantallas pequeñas.

Los roles autorizados se validan en el cliente para orientar la navegación; el backend sigue siendo responsable de autorizar cada operación.
