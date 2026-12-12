const ETAPAS = ['Ruta preparada', 'En traslado', 'En destino', 'Entrega confirmada'];

export function esEntregaConfirmada(segmento) {
  return String(segmento?.estado || '').trim().toUpperCase() === 'ENTREGADA';
}

function pasoActual(segmento) {
  if (esEntregaConfirmada(segmento)) return 3;
  if (segmento.llegada) return 2;
  if (segmento.estado === 'EN_TRASLADO') return 1;
  return 0;
}

function prepararEnvio(segmento) {
  const actual = pasoActual(segmento);
  return {
    ...segmento,
    pasos: ETAPAS.map((etapa, indice) => ({
      nombre: etapa,
      clase: indice <= actual ? `is-complete${indice === actual ? ' is-current' : ''}` : '',
      actual: indice === actual,
    })),
    recepcionReclamada: segmento.estado === 'NO_RECIBIDA',
    registrarLlegada: segmento.estado === 'EN_TRASLADO' && !segmento.llegada,
    esperandoConfirmacion: segmento.estado === 'EN_TRASLADO' && Boolean(segmento.llegada),
    puedeFallar: ['EN_TRASLADO', 'EN_DESTINO'].includes(segmento.estado),
  };
}

function deduplicarRecorridos(activos = [], historial = []) {
  const vistos = new Set();
  const resultado = [];
  for (const item of [...activos, ...historial]) {
    const id = item?.ruta?.id;
    if (id != null) {
      if (vistos.has(id)) continue;
      vistos.add(id);
    }
    resultado.push(item);
  }
  return resultado;
}

function mapearParadas(ruta, segmentos, predicado) {
  return (ruta.paradas || [])
    .map((parada) => ({
      ...parada,
      envios: segmentos
        .filter((segmento) => parada.enviosIds?.includes(`${ruta.id}-${segmento.id}`) && predicado(segmento))
        .map(prepararEnvio),
    }))
    .filter((parada) => parada.envios.length > 0);
}

export function clasificarRecorridos(recorridosActivos = [], recorridosHistorial = []) {
  const combinados = deduplicarRecorridos(recorridosActivos, recorridosHistorial);
  const recorridosActuales = [];
  const recorridosCompletados = [];

  for (const { ruta, segmentos = [] } of combinados) {
    if (!ruta) continue;

    const completada = segmentos.length > 0 && segmentos.every(esEntregaConfirmada);
    const segmentosActivos = segmentos.filter((segmento) => !esEntregaConfirmada(segmento));
    const paradasActivas = mapearParadas(ruta, segmentos, (segmento) => !esEntregaConfirmada(segmento));
    const paradasEntregadas = mapearParadas(ruta, segmentos, esEntregaConfirmada);

    if (paradasActivas.length > 0 || (segmentos.length === 0 && !completada)) {
      recorridosActuales.push({
        completada: false,
        ruta: {
          ...ruta,
          tieneSegmentosPendientes: segmentosActivos.some((segmento) => segmento.estado === 'EN_PLANIFICACION'),
          paradas: paradasActivas.length > 0 ? paradasActivas : (ruta.paradas || []).map((parada) => ({ ...parada, envios: [] })),
        },
      });
    }

    if (paradasEntregadas.length > 0) {
      recorridosCompletados.push({
        completada,
        estadoEtiqueta: completada ? 'Completada' : 'Entrega parcial',
        ruta: {
          ...ruta,
          tieneSegmentosPendientes: false,
          paradas: paradasEntregadas,
        },
      });
    }
  }

  return { recorridosActuales, recorridosCompletados };
}
