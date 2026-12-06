import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  catalogContext,
  catalogUrl,
  checkoutUrl,
} from '../../src/modules/client/marketplace.query.js';

test('el contexto de catálogo conserva filtros normalizados y descarta destinos externos', () => {
  const id = '000000000000000000000001';
  assert.equal(
    catalogUrl(id, { from: 'all', q: ' Café ', cursor: id, p: ' frío ' }),
    '/client/commerces/' + id + '?from=all&q=Caf%C3%A9&cursor=' + id + '&p=fr%C3%ADo',
  );
  assert.equal(
    catalogUrl(id, { from: 'https://example.test', cursor: '../', q: ['a'], p: '' }),
    '/client/commerces/' + id,
  );
  assert.equal(catalogContext({ from: ['favorites'], p: 'x'.repeat(200) }).from, '');
  assert.equal(catalogContext({ p: 'x'.repeat(200) }).productSearch.length, 160);
});

test('checkout conserva filtros y no admite destinos arbitrarios', () => {
  const id = '000000000000000000000001';
  assert.equal(
    checkoutUrl(id, { from: 'favorites', p: 'Café', addressId: 'invalid' }),
    '/client/commerces/' + id + '/checkout?from=favorites&p=Caf%C3%A9',
  );
});
