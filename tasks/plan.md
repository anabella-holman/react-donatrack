# Plan de implementación: recuperar el rol y el portal de logística sin React

## Contexto y hallazgos

La refactorización actual de `donatrack-sin-react` dejó fuera el portal de logística. El frontend estático conserva `/api/auth/registro/logistica` en su lista de rutas públicas, pero no tiene vistas de acceso, registro ni panel de logística, y su login solo permite `ADMIN`/`SUPERVISOR` para el acceso interno.

El rol correcto es `ADMIN_LOGISTICA`. Está en la rama backend `integracion_con_logistica`, junto con `LogisticaAccessController` y el panel de logística. La rama backend actualmente activa es `main`, donde el enum local no tiene ese rol y el controlador no está presente. El historial del frontend también contiene la implementación React previa: `84e85e9` (portal y panel) y `60d59da` (rutas, choferes y camiones). El índice de conocimiento del backend está desactualizado; para el plan se contrastó con el contenido actual y el historial Git.

## Objetivo

Restaurar en la rama `donatrack-sin-react` las capacidades de logística que existían antes de la migración, con HTML semántico y CSS puro para estructura visual y diseño, JavaScript nativo para interacción/API, y el rol real `ADMIN_LOGISTICA`. No reintroducir React.

## Decisiones de arquitectura

- Mantener la API de IAM como autoridad para roles y autenticación; el cliente solo guarda la sesión/token y controla navegación de interfaz.
- Usar los endpoints existentes en la rama backend `integracion_con_logistica`: `POST /api/users/administradores-logistica` para autorizar un correo, `POST /api/auth/registro/logistica` para activar la cuenta con contraseña y `POST /api/auth/login` para iniciar sesión.
- Mantener el flujo de autorización separado del alta de credenciales: solo una cuenta administrativa autoriza el correo; la persona invitada activa su propia cuenta.
- Migrar el comportamiento del panel React existente, no diseñar un flujo paralelo. El CSS externo concentra colores, tipografía, espaciado, estados y responsive; HTML conserva semántica y clases estructurales.
- Antes de integrar el frontend con IAM, confirmar que el backend desplegado/ejecutado contiene `ADMIN_LOGISTICA`; la rama `main` actual del backend no lo contiene.

## Lista de tareas

### Fase 1: confirmar el contrato y recuperar acceso

- [ ] **Tarea 1: alinear el backend y documentar el contrato logístico.** Confirmar qué commit/branch de backend se ejecutará; comprobar alta de correo, activación, login y rutas protegidas con `ADMIN_LOGISTICA`. No cambiar de rama ni escribir en el repo backend desde este workspace sin coordinarlo.
  - Aceptación: backend objetivo declara `ADMIN_LOGISTICA`; los tres endpoints responden según contrato; las rutas del panel requieren ese rol.
  - Verificación: pruebas de IAM y una colección Postman o requests manuales cubren autorización → activación → login.
  - Dependencias: ninguna. Alcance: M.

- [ ] **Tarea 2: restaurar acceso/registro logístico en HTML y JavaScript.** Añadir páginas estáticas de invitación administrativa y activación de cuenta, y permitir el rol en la pantalla de login sin debilitar las restricciones de administración.
  - Aceptación: el administrador puede autorizar un correo; la persona invitada activa su cuenta; al iniciar sesión, el rol recibido es `ADMIN_LOGISTICA` y se navega al panel logístico.
  - Verificación: probar éxito, correo ya existente, invitación no autorizada, contraseña inválida y acceso denegado.
  - Dependencias: Tarea 1. Alcance: M.

### Punto de control: acceso

- [ ] El flujo de invitación, activación e inicio de sesión termina en una sesión `ADMIN_LOGISTICA` válida.
- [ ] Las cuentas con otros roles no pueden acceder a las páginas ni a las acciones exclusivas de logística.

### Fase 2: migrar el panel funcional

- [ ] **Tarea 3: trasladar navegación y panel de logística.** Migrar el comportamiento de `PanelLogistica.tsx` y sus rutas a páginas HTML, módulos JavaScript nativos y CSS del proyecto.
  - Aceptación: el panel muestra envíos/rutas y estados usando la API, y mantiene navegación/salida de sesión coherentes con el shell sin React.
  - Verificación: comparar los flujos con la implementación histórica y revisar carga, errores y estados vacíos.
  - Dependencias: Tarea 2. Alcance: L (dividir si supera cinco archivos).

- [ ] **Tarea 4: migrar alta y gestión de camiones y choferes.** Implementar formularios, validación, listado y acciones que existían en la interfaz React, conectados a los endpoints existentes.
  - Aceptación: se pueden crear y consultar camiones y choferes; errores de API se muestran al usuario; los formularios son utilizables con teclado y lector de pantalla.
  - Verificación: prueba manual de alta/listado, validación del formulario y error del servidor.
  - Dependencias: Tareas 1 y 3. Alcance: L (separar por recurso en tareas pequeñas al implementar).

- [ ] **Tarea 5: migrar seguimiento y marcación de envíos.** Restaurar historial, actualización de estado y registro de entrega según el contrato del backend.
  - Aceptación: logística puede revisar envíos y marcar estados permitidos; una entrega confirmada queda reflejada al volver a cargar los datos.
  - Verificación: probar transiciones válidas e inválidas y confirmación visible del resultado.
  - Dependencias: Tareas 1 y 3. Alcance: M.

### Punto de control: operaciones

- [ ] Alta/listado de camiones y choferes funciona con la API.
- [ ] Seguimiento y actualización de envíos persisten y se reflejan tras recargar.
- [ ] El CSS conserva el diseño responsive y los archivos HTML no contienen estilos visuales inline.

### Fase 3: integración y revisión

- [ ] **Tarea 6: conectar todas las vistas al cliente HTTP compartido y pulir estados.** Reutilizar configuración de base URL, bearer token, manejo de expiración, errores y estados de carga/vacío.
  - Aceptación: todas las operaciones logísticas usan la configuración común; no hay URLs inconsistentes ni tokens duplicados en la lógica de cada vista.
  - Verificación: inspeccionar Network/console y probar sesión expirada y API no disponible.
  - Dependencias: Tareas 2–5. Alcance: M.

- [ ] **Tarea 7: validar la migración sin React.** Verificar navegación, CSS, accesibilidad básica, ausencia de imports/dependencias React en el camino estático y flujos de extremo a extremo.
  - Aceptación: `ADMIN_LOGISTICA` completa los flujos definidos; build/servidor estático funciona y no depende de React.
  - Verificación: ejecutar las comprobaciones del proyecto y un recorrido manual en navegador.
  - Dependencias: Tareas 1–6. Alcance: M.

## Riesgos

| Riesgo | Impacto | Mitigación |
|---|---|---|
| IAM ejecutado desde `main` no reconoce `ADMIN_LOGISTICA` | Alto: login o alta fallarán | Acordar primero el commit/branch backend que contiene el rol y sus controladores. |
| El contrato del panel de `integracion_con_logistica` difiere de los endpoints del despliegue local | Alto: las pantallas no podrán operar | Contrastar con Postman y controladores de la misma versión antes de migrar cada flujo. |
| El frontend estático actual no tiene pantallas ni API de logística | Medio: no es un simple ajuste de login | Migrar los flujos por cortes verticales y mantener checkpoints. |
| La migración actual tiene muchos cambios sin commit | Medio: podría mezclarse trabajo distinto | Mantener el alcance de cada cambio acotado y revisar `git diff` antes de cerrar cada tarea. |

## Preguntas abiertas

- ¿El backend que se va a ejecutar debe ser `integracion_con_logistica` o el equipo integrará esos cambios en `main`?
- ¿El alta de administradores de logística se hará exclusivamente desde la vista de administración existente o mediante otra operación administrativa?
