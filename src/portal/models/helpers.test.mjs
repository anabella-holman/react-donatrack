import assert from 'node:assert/strict';
import test from 'node:test';
import { errorMessage, escapeHtml, formatEntidadBeneficiariaAddress, statusMeta } from './formatters.js';
import { extractGoogleEmail } from './google.js';
import {
  addSubcategoryToCache,
  clearSubcategoryCache,
  collectSubcategories,
  filterSubcategories,
  hasCachedSubcategories,
  isAbortError,
  searchSubcategories,
  seedSubcategories,
} from './subcategorias.js';
import { createDebouncedSearch } from '../controllers/autocomplete.js';
import {
  buildPageNumbers,
  buildPageUrl,
  buildPaginationModel,
  parsePaginatedResponse,
} from './pagination.js';

test('statusMeta maps official enunciado donation states to distinct classes', () => {
  assert.deepEqual(statusMeta('EN_DEPOSITO'), { statusLabel: 'EN DEPOSITO', statusClass: 'status-depot' });
  assert.deepEqual(statusMeta('ASIGNACION_REALIZADA'), { statusLabel: 'ASIGNACION REALIZADA', statusClass: 'status-assigned' });
  assert.deepEqual(statusMeta('LISTA_PARA_ENTREGAR'), { statusLabel: 'LISTA PARA ENTREGAR', statusClass: 'status-ready' });
  assert.deepEqual(statusMeta('EN_TRASLADO'), { statusLabel: 'EN TRASLADO', statusClass: 'status-transit' });
  assert.deepEqual(statusMeta('ENTREGADA'), { statusLabel: 'ENTREGADA', statusClass: 'status-delivered' });
  assert.deepEqual(statusMeta('ENTREGA_FALLIDA'), { statusLabel: 'ENTREGA FALLIDA', statusClass: 'status-danger' });
  assert.deepEqual(statusMeta('NO_RECIBIDA'), { statusLabel: 'NO RECIBIDA', statusClass: 'status-danger' });
  assert.deepEqual(statusMeta('VENCIDA'), { statusLabel: 'VENCIDA', statusClass: 'status-danger' });
  assert.deepEqual(statusMeta('PENDIENTE'), { statusLabel: 'PENDIENTE', statusClass: 'status-pending' });
});

test('formatEntidadBeneficiariaAddress handles both nested and flat backend shapes', () => {
  assert.equal(formatEntidadBeneficiariaAddress({
    calle1: 'Av. Medrano',
    altura: 951,
    ciudad: { nombre: 'CABA', provincia: { nombre: 'Buenos Aires', pais: { nombre: 'Argentina' } } },
  }), 'Av. Medrano 951, CABA, Buenos Aires, Argentina');

  assert.equal(formatEntidadBeneficiariaAddress({
    calle: 'Rivadavia',
    altura: 4500,
    ciudadNombre: 'CABA',
    provinciaNombre: 'Buenos Aires',
    paisNombre: 'Argentina',
  }), 'Rivadavia 4500, CABA, Buenos Aires, Argentina');

  assert.equal(formatEntidadBeneficiariaAddress(null), '');
});

test('extractGoogleEmail decodes base64url JWT payload safely', () => {
  const payload = Buffer.from(JSON.stringify({ email: 'donante@ejemplo.com', name: 'Ana' })).toString('base64url');
  const fakeJwt = `eyJhbGciOiJSUzI1NiJ9.${payload}.signature`;
  assert.equal(extractGoogleEmail(fakeJwt), 'donante@ejemplo.com');
  assert.equal(extractGoogleEmail('not-a-jwt'), '');
  assert.equal(extractGoogleEmail(''), '');
});

test('errorMessage and escapeHtml handle edge cases safely', () => {
  assert.equal(errorMessage({ response: { data: 'Error plano' } }, 'Fallback'), 'Error plano');
  assert.equal(errorMessage({ response: { data: { detail: 'Detalle' } } }, 'Fallback'), 'Detalle');
  assert.equal(errorMessage({}, 'Fallback'), 'Fallback');
  assert.equal(escapeHtml('<script>"a\'&</script>'), '&lt;script&gt;&quot;a&#39;&amp;&lt;/script&gt;');
});

test('collectSubcategories and filterSubcategories deduplicate, match accents, and detect new values', () => {
  const catalog = collectSubcategories({
    donations: [
      {
        donacionesSegmentadas: [
          { subCategoria: 'Leche larga vida', categoria: 'ALIMENTOS' },
          { subCategoria: 'leche larga vida', categoria: 'ALIMENTOS' },
          { subCategoria: 'Azúcar', categoria: 'ALIMENTOS' },
          { subCategoria: 'Jabón neutro', categoria: 'HIGIENE' },
        ],
      },
    ],
    needs: [{ subCategoriaNombre: 'Fideos secos' }],
  });

  assert.equal(catalog.length, 4);

  const byAccent = filterSubcategories(catalog, 'azucar', { category: 'ALIMENTOS' });
  assert.equal(byAccent.hasExactMatch, true);
  assert.deepEqual(byAccent.suggestions.map((item) => item.name), ['Azúcar']);

  const partial = filterSubcategories(catalog, 'leche', { category: 'ALIMENTOS' });
  assert.equal(partial.hasExactMatch, false);
  assert.deepEqual(partial.suggestions.map((item) => item.name), ['Leche larga vida']);

  const newSubcat = filterSubcategories(catalog, 'Yerba mate', { category: 'ALIMENTOS' });
  assert.equal(newSubcat.hasExactMatch, false);
  assert.deepEqual(newSubcat.suggestions, []);
});

test('isAbortError detects Axios and native AbortController cancellations', () => {
  assert.equal(isAbortError({ code: 'ERR_CANCELED' }), true);
  assert.equal(isAbortError({ name: 'CanceledError' }), true);
  assert.equal(isAbortError({ name: 'AbortError' }), true);
  assert.equal(isAbortError(new Error('Network error')), false);
});

test('createDebouncedSearch debounces rapid input and aborts in-flight requests', async () => {
  const calls = [];
  const signals = [];
  let errorCount = 0;

  const searcher = createDebouncedSearch({
    delay: 25,
    onSearch: async (query, signal) => {
      calls.push(query);
      signals.push(signal);
      await new Promise((resolve) => setTimeout(resolve, 60));
    },
    onError: () => { errorCount += 1; },
  });

  searcher.run('l');
  searcher.run('le');
  searcher.run('lec');

  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.deepEqual(calls, ['lec']);
  assert.equal(signals[0].aborted, false);

  searcher.run('leche');
  assert.equal(signals[0].aborted, true);

  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.deepEqual(calls, ['lec', 'leche']);
  assert.equal(errorCount, 0);
  searcher.cancel();
});

test('searchSubcategories resolves instantly from seeded cache without hitting network', async () => {
  clearSubcategoryCache('ADMIN');
  assert.equal(hasCachedSubcategories('ADMIN'), false);

  seedSubcategories('ADMIN', {
    donations: [{ donacionesSegmentadas: [{ subCategoria: 'Leche entera', categoria: 'ALIMENTOS' }] }],
  });
  addSubcategoryToCache('ADMIN', 'Arroz integral', 'ALIMENTOS');
  assert.equal(hasCachedSubcategories('ADMIN'), true);

  const result = await searchSubcategories('arroz', { role: 'ADMIN', category: 'ALIMENTOS' });
  assert.deepEqual(result.suggestions.map((item) => item.name), ['Arroz integral']);
  assert.equal(result.hasExactMatch, false);

  seedSubcategories('ADMIN', { needs: [{ subCategoriaNombre: 'Leche' }] });
  const fromNeed = await searchSubcategories('leche', { role: 'ADMIN', category: 'ALIMENTOS' });
  assert.equal(fromNeed.hasExactMatch, true);
  assert.equal(fromNeed.suggestions[0].name, 'Leche');

  const abortedController = new AbortController();
  abortedController.abort();
  await assert.rejects(
    () => searchSubcategories('leche', { role: 'ADMIN', signal: abortedController.signal }),
    (error) => isAbortError(error),
  );

  clearSubcategoryCache('ADMIN');
});

test('parsePaginatedResponse normalizes backend paginated payload and legacy arrays', () => {
  const backendPayload = {
    contenido: [{ id: 1 }, { id: 2 }],
    paginaActual: 1,
    tamanioPagina: 50,
    totalElementos: 20045,
    totalPaginas: 401,
    tieneSiguiente: true,
  };
  const parsed = parsePaginatedResponse(backendPayload);
  assert.equal(parsed.items.length, 2);
  assert.equal(parsed.paginaActual, 1);
  assert.equal(parsed.tamanioPagina, 50);
  assert.equal(parsed.totalElementos, 20045);
  assert.equal(parsed.totalPaginas, 401);
  assert.equal(parsed.tieneSiguiente, true);
  assert.equal(parsed.tieneAnterior, false);

  const legacy = parsePaginatedResponse([{ id: 9 }], 2);
  assert.equal(legacy.items.length, 1);
  assert.equal(legacy.paginaActual, 2);
  assert.equal(legacy.tieneSiguiente, false);
  assert.equal(legacy.tieneAnterior, true);
});

test('buildPageNumbers, buildPageUrl, and buildPaginationModel generate reusable pagination state', () => {
  assert.deepEqual(buildPageNumbers(1, 401), [1, 2, 3, 4, 5, '...', 401]);
  assert.deepEqual(buildPageNumbers(200, 401), [1, '...', 198, 199, 200, 201, 202, '...', 401]);
  assert.deepEqual(buildPageNumbers(4, 5), [1, 2, 3, 4, 5]);

  assert.equal(buildPageUrl(3, '?filtro=nombre&termino=Ana'), '?filtro=nombre&termino=Ana&pagina=3');

  const model = buildPaginationModel({
    items: new Array(50).fill({}),
    paginaActual: 2,
    tamanioPagina: 50,
    totalElementos: 20045,
    totalPaginas: 401,
    tieneSiguiente: true,
    tieneAnterior: true,
  }, { search: '?pagina=2', ariaLabel: 'Paginación de donantes' });

  assert.equal(model.showPagination, true);
  assert.equal(model.hasPrev, true);
  assert.equal(model.hasNext, true);
  assert.equal(model.prevPage, 1);
  assert.equal(model.nextPage, 3);
  assert.equal(model.prevUrl, '?pagina=1');
  assert.equal(model.nextUrl, '?pagina=3');
  assert.equal(model.pages.find((p) => p.active)?.page, 2);
  assert.deepEqual(model.sizeOptions.map((o) => o.value), [10, 20, 50]);
  assert.equal(model.sizeOptions.find((o) => o.selected)?.value, 50);
  assert.equal(buildPageUrl(1, '?pagina=3', 'pagina', { tamanio: 10 }), '?pagina=1&tamanio=10');
});
