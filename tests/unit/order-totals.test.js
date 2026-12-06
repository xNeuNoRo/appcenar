import assert from 'node:assert/strict';
import { test } from 'vitest';
import { calculateTotals } from '../../src/modules/orders/order-totals.js';

test('calcula el ITBIS vigente sobre el subtotal entero y redondea al centavo', () => {
  assert.deepEqual(calculateTotals([10000], 1800), {
    subtotalCents: 10000,
    taxCents: 1800,
    totalCents: 11800,
  });
  assert.deepEqual(calculateTotals([1, 2], 1800), { subtotalCents: 3, taxCents: 1, totalCents: 4 });
  assert.deepEqual(calculateTotals([100], 0), { subtotalCents: 100, taxCents: 0, totalCents: 100 });
  assert.deepEqual(calculateTotals([100], 1250), {
    subtotalCents: 100,
    taxCents: 13,
    totalCents: 113,
  });
});

test('rechaza importes y tasas fuera del contrato monetario', () => {
  for (const prices of [[], [0], [-1], [1.2], [NaN], [1000000000], Array(31).fill(1)]) {
    assert.throws(() => calculateTotals(prices, 1800), RangeError);
  }
  for (const rate of [-1, 10001, 1.5, NaN]) {
    assert.throws(() => calculateTotals([100], rate), RangeError);
  }
});
