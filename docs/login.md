# Ingreso y sesión

La página `sin-react/login.html` admite el acceso de donantes y entidades; el parámetro `staff=true` muestra el acceso del equipo administrativo. El controlador envía las credenciales al backend, guarda la sesión en el formato compatible con las sesiones existentes y navega al panel HTML del rol.

El acceso con Google usa Google Identity Services y requiere `VITE_GOOGLE_CLIENT_ID`. Los tokens se intercambian con el backend y se guardan junto a la sesión. El cliente centraliza el encabezado Bearer en Axios y borra la sesión cuando el servidor devuelve HTTP 401.
