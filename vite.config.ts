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
        publico: fileURLToPath(new URL('./portal/index.html', import.meta.url)),
        login: fileURLToPath(new URL('./portal/login.html', import.meta.url)),
        registroDonante: fileURLToPath(new URL('./portal/registro-donante.html', import.meta.url)),
        registroEntidad: fileURLToPath(new URL('./portal/registro-entidad.html', import.meta.url)),
        legal: fileURLToPath(new URL('./portal/legal.html', import.meta.url)),
        privacidad: fileURLToPath(new URL('./portal/privacidad.html', import.meta.url)),
        donorActivity: fileURLToPath(new URL('./portal/donante-actividad.html', import.meta.url)),
        donorDonations: fileURLToPath(new URL('./portal/donante-donaciones.html', import.meta.url)),
        donorMissions: fileURLToPath(new URL('./portal/donante-misiones.html', import.meta.url)),
        donorAlerts: fileURLToPath(new URL('./portal/donante-avisos.html', import.meta.url)),
        entityNeeds: fileURLToPath(new URL('./portal/entidad-necesidades.html', import.meta.url)),
        entityAlerts: fileURLToPath(new URL('./portal/entidad-avisos.html', import.meta.url)),
        adminDonations: fileURLToPath(new URL('./portal/admin-donaciones.html', import.meta.url)),
        adminDonationNew: fileURLToPath(new URL('./portal/admin-donacion-nueva.html', import.meta.url)),
        adminDonationEdit: fileURLToPath(new URL('./portal/admin-donacion-editar.html', import.meta.url)),
        adminDonors: fileURLToPath(new URL('./portal/admin-donantes.html', import.meta.url)),
        adminDonorList: fileURLToPath(new URL('./portal/admin-donantes-lista.html', import.meta.url)),
        adminDonorNew: fileURLToPath(new URL('./portal/admin-donantes-nuevo.html', import.meta.url)),
        adminDonorImport: fileURLToPath(new URL('./portal/admin-donantes-importar.html', import.meta.url)),
        adminEntities: fileURLToPath(new URL('./portal/admin-entidades.html', import.meta.url)),
        adminSupervisors: fileURLToPath(new URL('./portal/admin-supervisores.html', import.meta.url)),
        adminSupervisorNew: fileURLToPath(new URL('./portal/admin-supervisores-nuevo.html', import.meta.url)),
        adminLogistica: fileURLToPath(new URL('./portal/admin-logistica.html', import.meta.url)),
        registroLogistica: fileURLToPath(new URL('./portal/registro-logistica.html', import.meta.url)),
        logisticaPanel: fileURLToPath(new URL('./portal/logistica-panel.html', import.meta.url)),
      },
    },
  },
})
