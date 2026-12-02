import assert from 'node:assert/strict';
import test from 'node:test';
import { errorMessage, escapeHtml, formatEntityAddress, statusMeta } from './formatters.js';
import { extractGoogleEmail } from './google.js';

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

test('formatEntityAddress handles both nested and flat backend shapes', () => {
  assert.equal(formatEntityAddress({
    calle1: 'Av. Medrano',
    altura: 951,
    ciudad: { nombre: 'CABA', provincia: { nombre: 'Buenos Aires', pais: { nombre: 'Argentina' } } },
  }), 'Av. Medrano 951, CABA, Buenos Aires, Argentina');

  assert.equal(formatEntityAddress({
    calle: 'Rivadavia',
    altura: 4500,
    ciudadNombre: 'CABA',
    provinciaNombre: 'Buenos Aires',
    paisNombre: 'Argentina',
  }), 'Rivadavia 4500, CABA, Buenos Aires, Argentina');

  assert.equal(formatEntityAddress(null), '');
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
