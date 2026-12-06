import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  decodeOrderCursor,
  encodeOrderCursor,
  orderDateRange,
  parseOrderHistoryQuery,
  statusLabel,
} from '../../src/modules/orders/order-history.query.js';

test('interpreta la fecha civil dominicana como intervalo UTC semiabierto', () => {
  const range = orderDateRange('2026-12-05');
  assert.equal(range.$gte.toISOString(), '2026-12-05T04:00:00.000Z');
  assert.equal(range.$lt.toISOString(), '2026-12-06T04:00:00.000Z');
  assert.throws(() => orderDateRange('2026-02-30'), RangeError);
  assert.throws(() => orderDateRange('2026-2-1'), RangeError);
  assert.doesNotThrow(() => orderDateRange('2028-02-29'));
});

test('codifica un cursor estable por fecha e identificador', () => {
  const date = new Date('2026-12-05T15:00:00.000Z');
  const id = '0123456789abcdef01234567';
  assert.deepEqual(decodeOrderCursor(encodeOrderCursor(date, id)), { date, id });
  assert.throws(() => decodeOrderCursor('invalid~' + id), RangeError);
  assert.throws(() => decodeOrderCursor(date.toISOString() + '~bad'), RangeError);
});

test('valida filtros y presenta los tres estados oficiales', () => {
  const result = parseOrderHistoryQuery({ status: 'in_progress', date: '2026-12-05' });
  assert.equal(result.status, 'in_progress');
  assert.equal(result.statuses.filter((status) => status.selected).length, 1);
  assert.equal(statusLabel('pending'), 'Pendiente');
  assert.equal(statusLabel('in_progress'), 'En proceso');
  assert.equal(statusLabel('completed'), 'Completado');
  assert.throws(() => parseOrderHistoryQuery({ status: 'cancelled' }), RangeError);
  assert.throws(() => parseOrderHistoryQuery({ status: ['pending'] }), RangeError);
  assert.throws(() => parseOrderHistoryQuery({ cursor: { $ne: null } }), RangeError);
});
