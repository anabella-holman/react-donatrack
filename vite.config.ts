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
        donanteActividad: fileURLToPath(new URL('./portal/donante-actividad.html', import.meta.url)),
        donanteDonaciones: fileURLToPath(new URL('./portal/donante-donaciones.html', import.meta.url)),
        donanteMisiones: fileURLToPath(new URL('./portal/donante-misiones.html', import.meta.url)),
        donanteAvisos: fileURLToPath(new URL('./portal/donante-avisos.html', import.meta.url)),
        entidadBeneficiariaNecesidades: fileURLToPath(new URL('./portal/entidad-necesidades.html', import.meta.url)),
        entidadBeneficiariaAvisos: fileURLToPath(new URL('./portal/entidad-avisos.html', import.meta.url)),
        adminDonaciones: fileURLToPath(new URL('./portal/admin-donaciones.html', import.meta.url)),
        adminDonacionNueva: fileURLToPath(new URL('./portal/admin-donacion-nueva.html', import.meta.url)),
        adminDonacionDetalle: fileURLToPath(new URL('./portal/admin-donacion-detalle.html', import.meta.url)),
        adminDonacionEditar: fileURLToPath(new URL('./portal/admin-donacion-editar.html', import.meta.url)),
        adminDonantes: fileURLToPath(new URL('./portal/admin-donantes.html', import.meta.url)),
        adminDonantesLista: fileURLToPath(new URL('./portal/admin-donantes-lista.html', import.meta.url)),
        adminDonanteNuevo: fileURLToPath(new URL('./portal/admin-donantes-nuevo.html', import.meta.url)),
        adminDonantesImportar: fileURLToPath(new URL('./portal/admin-donantes-importar.html', import.meta.url)),
        adminEntidadesBeneficiarias: fileURLToPath(new URL('./portal/admin-entidades.html', import.meta.url)),
        adminSupervisors: fileURLToPath(new URL('./portal/admin-supervisores.html', import.meta.url)),
        adminSupervisorNew: fileURLToPath(new URL('./portal/admin-supervisores-nuevo.html', import.meta.url)),
        adminLogistica: fileURLToPath(new URL('./portal/admin-logistica.html', import.meta.url)),
        adminRankings: fileURLToPath(new URL('./portal/admin-rankings.html', import.meta.url)),
        registroLogistica: fileURLToPath(new URL('./portal/registro-logistica.html', import.meta.url)),
        logisticaPanel: fileURLToPath(new URL('./portal/logistica-panel.html', import.meta.url)),
      },
    },
  },
})
