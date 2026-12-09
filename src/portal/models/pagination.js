export const DEFAULT_PAGE_SIZE = 10;
export const DEFAULT_PAGE_SIZE_OPTIONS = [10, 20, 50];

export function buildPageUrl(page, search = '', pageParam = 'pagina', extraParams = {}) {
  const params = new URLSearchParams(search);
  params.set(pageParam, String(page));
  Object.entries(extraParams).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      params.set(key, String(value));
    }
  });
  return `?${params.toString()}`;
}

export function parsePaginatedResponse(data, fallbackPage = 1, fallbackSize = DEFAULT_PAGE_SIZE) {
  const safePage = Math.max(1, Number.parseInt(String(fallbackPage), 10) || 1);
  const safeSize = Math.max(1, Number.parseInt(String(fallbackSize), 10) || DEFAULT_PAGE_SIZE);

  if (Array.isArray(data)) {
    const total = data.length;
    return {
      items: data,
      paginaActual: safePage,
      tamanioPagina: total > 0 ? total : safeSize,
      totalElementos: total,
      totalPaginas: total > 0 ? 1 : 0,
      tieneSiguiente: false,
      tieneAnterior: safePage > 1,
    };
  }

  if (data && typeof data === 'object') {
    const items = Array.isArray(data.contenido)
      ? data.contenido
      : Array.isArray(data.content)
        ? data.content
        : [];
    const paginaActual = Math.max(1, Number(data.paginaActual) || safePage);
    const tamanioPagina = Math.max(1, Number(data.tamanioPagina) || safeSize);
    const rawTotal = Number(data.totalElementos);
    const totalElementos = Math.max(0, Number.isFinite(rawTotal) ? rawTotal : items.length);
    const totalPaginas = Math.max(
      0,
      Number(data.totalPaginas) || (totalElementos > 0 ? Math.ceil(totalElementos / tamanioPagina) : 0),
    );
    const tieneSiguiente = typeof data.tieneSiguiente === 'boolean'
      ? data.tieneSiguiente
      : paginaActual < totalPaginas;
    const tieneAnterior = typeof data.tieneAnterior === 'boolean'
      ? data.tieneAnterior
      : paginaActual > 1;

    return {
      items,
      paginaActual,
      tamanioPagina,
      totalElementos,
      totalPaginas,
      tieneSiguiente,
      tieneAnterior,
    };
  }

  return {
    items: [],
    paginaActual: safePage,
    tamanioPagina: safeSize,
    totalElementos: 0,
    totalPaginas: 0,
    tieneSiguiente: false,
    tieneAnterior: false,
  };
}

export function buildPageNumbers(current, total, maxVisible = 5) {
  if (total <= 0) return [];
  if (total <= maxVisible + 2) {
    return Array.from({ length: total }, (_, idx) => idx + 1);
  }

  const half = Math.floor(maxVisible / 2);
  let start = Math.max(2, current - half);
  let end = Math.min(total - 1, current + half);

  if (current <= half + 2) {
    start = 2;
    end = Math.min(total - 1, maxVisible);
  } else if (current >= total - half - 1) {
    start = Math.max(2, total - maxVisible + 1);
    end = total - 1;
  }

  const pages = [1];
  if (start > 2) pages.push('...');
  for (let page = start; page <= end; page += 1) {
    pages.push(page);
  }
  if (end < total - 1) pages.push('...');
  pages.push(total);

  return pages;
}

export function buildPaginationModel(paginated, options = {}) {
  const {
    search = '',
    pageParam = 'pagina',
    sizeParam = 'tamanio',
    ariaLabel = 'Paginación',
    maxVisible = 5,
    pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
  } = options;

  const {
    items = [],
    paginaActual = 1,
    tamanioPagina = DEFAULT_PAGE_SIZE,
    totalElementos = 0,
    totalPaginas = 0,
    tieneSiguiente = false,
    tieneAnterior = paginaActual > 1,
  } = paginated || {};

  const hasPrev = Boolean(tieneAnterior) && paginaActual > 1;
  const hasNext = Boolean(tieneSiguiente) && (totalPaginas === 0 || paginaActual < totalPaginas);
  const prevPage = Math.max(1, paginaActual - 1);
  const nextPage = paginaActual + 1;

  const fromItem = items.length > 0 ? (paginaActual - 1) * tamanioPagina + 1 : 0;
  const toItem = items.length > 0 ? (paginaActual - 1) * tamanioPagina + items.length : 0;
  const effectiveTotalPages = Math.max(totalPaginas, hasNext ? paginaActual + 1 : paginaActual);

  const uniqueSizes = Array.from(new Set([...pageSizeOptions, tamanioPagina])).sort((a, b) => a - b);
  const sizeOptions = uniqueSizes.map((value) => ({
    value,
    selected: value === tamanioPagina,
  }));

  const pages = buildPageNumbers(paginaActual, totalPaginas, maxVisible).map((entry) => {
    if (entry === '...') {
      return { isEllipsis: true };
    }
    return {
      page: entry,
      url: buildPageUrl(entry, search, pageParam),
      active: entry === paginaActual,
      isEllipsis: false,
    };
  });

  return {
    showPagination: totalElementos > 0,
    ariaLabel,
    pageParam,
    sizeParam,
    paginaActual,
    tamanioPagina,
    totalPaginas: effectiveTotalPages,
    totalElementos,
    fromFormatted: fromItem.toLocaleString('es-AR'),
    toFormatted: toItem.toLocaleString('es-AR'),
    totalElementosFormatted: totalElementos.toLocaleString('es-AR'),
    hasPrev,
    hasNext,
    prevPage,
    nextPage,
    prevUrl: buildPageUrl(prevPage, search, pageParam),
    nextUrl: buildPageUrl(nextPage, search, pageParam),
    pages,
    sizeOptions,
  };
}

export function bindPaginationControls(
  container,
  { onPageChange, onSizeChange, search = '', pageParam = 'pagina', sizeParam = 'tamanio' } = {},
) {
  if (!container) return;

  container.querySelectorAll('[data-pagination-link][data-page]').forEach((link) => {
    link.addEventListener('click', (event) => {
      if (!onPageChange) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const page = Number.parseInt(link.dataset.page || '', 10);
      if (!Number.isFinite(page) || page < 1) return;
      event.preventDefault();
      onPageChange(page);
    });
  });

  const sizeSelect = container.querySelector('[data-pagination-size]');
  sizeSelect?.addEventListener('change', () => {
    const size = Number.parseInt(sizeSelect.value || '', 10);
    if (!Number.isFinite(size) || size < 1) return;
    if (onSizeChange) {
      onSizeChange(size);
    } else {
      location.assign(buildPageUrl(1, search, pageParam, { [sizeParam]: size }));
    }
  });
}
