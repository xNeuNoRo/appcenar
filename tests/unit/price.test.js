import assert from 'node:assert/strict';
import { test } from 'vitest';
import { formatPrice, MAX_PRICE_CENTS, parsePriceCents } from '../../src/modules/commerce/price.js';

test('convierte importes decimales a centavos sin pérdida de precisión', () => {
  assert.equal(parsePriceCents('0.01'), 1);
  assert.equal(parsePriceCents('12.3'), 1230);
  assert.equal(parsePriceCents('199.99'), 19999);
  assert.equal(parsePriceCents('9999999.99'), MAX_PRICE_CENTS);
  assert.equal(formatPrice(19999), '199.99');
});

test('rechaza precios inválidos, no positivos y fuera del límite', () => {
  for (const input of ['', '0', '-1', '1e2', '1.001', '10000000', '1,25', 1, null]) {
    assert.equal(parsePriceCents(input), null);
  }
});
