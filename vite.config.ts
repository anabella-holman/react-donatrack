import { defineConfig } from 'vite'
import { fileURLToPath, URL } from 'node:url'

// https://vite.dev/config/
export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    rollupOptions: {
      input: {
        app: fileURLToPath(new URL('./index.html', import.meta.url)),
        publico: fileURLToPath(new URL('./sin-react/index.html', import.meta.url)),
        login: fileURLToPath(new URL('./sin-react/login.html', import.meta.url)),
        registroDonante: fileURLToPath(new URL('./sin-react/registro-donante.html', import.meta.url)),
        registroEntidad: fileURLToPath(new URL('./sin-react/registro-entidad.html', import.meta.url)),
        legal: fileURLToPath(new URL('./sin-react/legal.html', import.meta.url)),
        privacidad: fileURLToPath(new URL('./sin-react/privacidad.html', import.meta.url)),
        donorActivity: fileURLToPath(new URL('./sin-react/donante-actividad.html', import.meta.url)),
        donorDonations: fileURLToPath(new URL('./sin-react/donante-donaciones.html', import.meta.url)),
        donorMissions: fileURLToPath(new URL('./sin-react/donante-misiones.html', import.meta.url)),
        donorAlerts: fileURLToPath(new URL('./sin-react/donante-avisos.html', import.meta.url)),
        entityNeeds: fileURLToPath(new URL('./sin-react/entidad-necesidades.html', import.meta.url)),
        adminDonations: fileURLToPath(new URL('./sin-react/admin-donaciones.html', import.meta.url)),
        adminDonationNew: fileURLToPath(new URL('./sin-react/admin-donacion-nueva.html', import.meta.url)),
        adminDonationEdit: fileURLToPath(new URL('./sin-react/admin-donacion-editar.html', import.meta.url)),
        adminDonors: fileURLToPath(new URL('./sin-react/admin-donantes.html', import.meta.url)),
        adminDonorList: fileURLToPath(new URL('./sin-react/admin-donantes-lista.html', import.meta.url)),
        adminDonorNew: fileURLToPath(new URL('./sin-react/admin-donantes-nuevo.html', import.meta.url)),
        adminDonorImport: fileURLToPath(new URL('./sin-react/admin-donantes-importar.html', import.meta.url)),
        adminEntities: fileURLToPath(new URL('./sin-react/admin-entidades.html', import.meta.url)),
        adminSupervisors: fileURLToPath(new URL('./sin-react/admin-supervisores.html', import.meta.url)),
        adminSupervisorNew: fileURLToPath(new URL('./sin-react/admin-supervisores-nuevo.html', import.meta.url)),
        adminLogistica: fileURLToPath(new URL('./sin-react/admin-logistica.html', import.meta.url)),
        registroLogistica: fileURLToPath(new URL('./sin-react/registro-logistica.html', import.meta.url)),
        logisticaPanel: fileURLToPath(new URL('./sin-react/logistica-panel.html', import.meta.url)),
      },
    },
  },
})
