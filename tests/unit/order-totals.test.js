import assert from 'node:assert/strict';
import { test } from 'node:test';

import { calculateOrderTotals } from '../../src/modules/orders/order-totals.js';

test('aplica el ejemplo oficial de ITBIS: RD$100 + 18 %', () => {
  assert.deepEqual(calculateOrderTotals([10_000], 1800), {
    subtotalCents: 10_000,
    itbisAmountCents: 1800,
    totalCents: 11_800,
  });
});

test('suma cada producto una vez antes de calcular el ITBIS', () => {
  assert.deepEqual(calculateOrderTotals([23_500, 23_500, 35_500], 1800), {
    subtotalCents: 82_500,
    itbisAmountCents: 14_850,
    totalCents: 97_350,
  });
});

test('redondea el impuesto sobre el subtotal, no por producto', () => {
  assert.equal(calculateOrderTotals([1, 1, 1], 1800).itbisAmountCents, 1);
});

test('admite ITBIS cero y precios de cero centavos', () => {
  assert.deepEqual(calculateOrderTotals([0, 999], 0), {
    subtotalCents: 999,
    itbisAmountCents: 0,
    totalCents: 999,
  });
});

test('admite tasas con dos decimales', () => {
  assert.equal(calculateOrderTotals([10_000], 1850).itbisAmountCents, 1850);
});

test('rechaza pedidos vacíos', () => {
  assert.throws(() => calculateOrderTotals([], 1800), RangeError);
});

test('rechaza precios negativos, fraccionarios o no finitos', () => {
  for (const price of [-1, 1.5, NaN, Infinity]) {
    assert.throws(() => calculateOrderTotals([price], 1800), RangeError);
  }
});

test('rechaza tasas inválidas', () => {
  for (const rate of [-1, 10_001, 1800.5, NaN]) {
    assert.throws(() => calculateOrderTotals([100], rate), RangeError);
  }
});

test('rechaza un subtotal o total fuera de la representación exacta', () => {
  assert.throws(() => calculateOrderTotals([Number.MAX_SAFE_INTEGER, 1], 0), RangeError);
  assert.throws(() => calculateOrderTotals([Number.MAX_SAFE_INTEGER], 10_000), RangeError);
});
