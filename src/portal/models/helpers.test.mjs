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
