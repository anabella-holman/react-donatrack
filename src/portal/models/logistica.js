const ETAPAS = ['Ruta preparada', 'En traslado', 'En destino', 'Entrega confirmada'];

export function esEntregaConfirmada(segmento) {
  return String(segmento?.estado || '').trim().toUpperCase() === 'ENTREGADA';
}

function esEntregaFallida(segmento) {
  return String(segmento?.estado || '').trim().toUpperCase() === 'ENTREGA_FALLIDA';
}

function esSegmentoFinalizado(segmento) {
  return esEntregaConfirmada(segmento) || esEntregaFallida(segmento);
}

function pasoActual(segmento) {
  if (esSegmentoFinalizado(segmento)) return 3;
  if (segmento.llegada) return 2;
  if (segmento.estado === 'EN_TRASLADO') return 1;
  return 0;
}

function prepararEnvio(segmento, enHistorial = false) {
  const actual = enHistorial && !esSegmentoFinalizado(segmento)
    ? Math.max(pasoActual(segmento), 1)
    : pasoActual(segmento);
  const entregaFallida = esEntregaFallida(segmento);
  return {
    ...segmento,
    estadoEntrega: entregaFallida ? 'Entrega fallida' : (esEntregaConfirmada(segmento) ? 'Entrega confirmada' : String(segmento.estado || '').replaceAll('_', ' ')),
    entregaFallida,
    pasos: ETAPAS.map((etapa, indice) => ({
      nombre: indice === 3 && entregaFallida ? 'Entrega fallida' : etapa,
      clase: indice <= actual ? `is-complete${indice === actual ? ' is-current' : ''}` : '',
      actual: indice === actual,
    })),
    recepcionReclamada: segmento.estado === 'NO_RECIBIDA',
    registrarLlegada: segmento.estado === 'EN_TRASLADO' && !segmento.llegada,
    esperandoConfirmacion: segmento.estado === 'EN_TRASLADO' && Boolean(segmento.llegada),
    puedeFallar: segmento.estado === 'EN_TRASLADO' && !segmento.llegada,
  };
}

function deduplicarRecorridos(activos = [], historial = []) {
  const historialPorId = new Map(historial.map((item) => [item?.ruta?.id, item]));
  const vistos = new Set();
  const resultado = [];
  for (const item of [...activos, ...historial]) {
    const id = item?.ruta?.id;
    if (id != null) {
      if (vistos.has(id)) continue;
      vistos.add(id);
      resultado.push(historialPorId.get(id) || item);
      continue;
    }
    resultado.push(item);
  }
  return resultado;
}

function mapearParadas(ruta, segmentos, predicado, enHistorial = false) {
  return (ruta.paradas || [])
    .map((parada) => ({
      ...parada,
      envios: segmentos
        .filter((segmento) => parada.enviosIds?.includes(`${ruta.id}-${segmento.id}`) && predicado(segmento))
        .map((segmento) => prepararEnvio(segmento, enHistorial)),
    }))
    .filter((parada) => parada.envios.length > 0);
}

export function clasificarRecorridos(recorridosActivos = [], recorridosHistorial = []) {
  const idsHistorial = new Set(recorridosHistorial.map((item) => item?.ruta?.id).filter((id) => id != null));
  const combinados = deduplicarRecorridos(recorridosActivos, recorridosHistorial);
  const recorridosActuales = [];
  const recorridosCompletados = [];

  for (const { ruta, segmentos = [] } of combinados) {
    if (!ruta) continue;

    const enHistorial = idsHistorial.has(ruta.id);
    const completada = segmentos.length > 0 && segmentos.every(esEntregaConfirmada);
    const segmentosActivos = segmentos.filter((segmento) => !esSegmentoFinalizado(segmento));
    const paradasActivas = mapearParadas(ruta, segmentos, (segmento) => !esSegmentoFinalizado(segmento));
    const paradasEntregadas = mapearParadas(ruta, segmentos, enHistorial ? () => true : esSegmentoFinalizado, enHistorial);

    if (!enHistorial && (paradasActivas.length > 0 || (segmentos.length === 0 && !completada))) {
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
        estadoEtiqueta: completada ? 'Completada' : (segmentos.some(esEntregaFallida) ? 'Finalizada con entregas fallidas' : (enHistorial ? 'Recorrido finalizado' : 'Entrega parcial')),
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
