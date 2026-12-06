import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  clientHistorySuffix,
  clientOrderProgress,
  parseOrderHistoryQuery,
} from '../../src/modules/orders/order-history.query.js';

test('seguimiento refleja el estado real sin inventar fechas de hitos', () => {
  const created = new Date('2026-12-05T14:00:00Z');
  const assigned = new Date('2026-12-05T14:10:00Z');
  const pending = clientOrderProgress('pending', created);
  assert.deepEqual(pending.map((step) => step.reached), [true, false, false]);
  assert.equal(pending[0].current, true);
  assert.equal(pending[1].timestamp, null);
  const active = clientOrderProgress('in_progress', created, assigned);
  assert.equal(active[1].current, true);
  assert.equal(active[1].timestamp, assigned.toISOString());
  const completed = clientOrderProgress('completed', created, assigned);
  assert.ok(completed.every((step) => step.reached));
  assert.equal(completed[2].current, true);
  assert.equal(completed[2].timestamp, null);
});

test('contexto de historial serializa exclusivamente filtros validados', () => {
  const filters = parseOrderHistoryQuery({ status: 'pending', date: '2026-12-05' });
  assert.equal(clientHistorySuffix(filters), '?status=pending&date=2026-12-05');
  assert.throws(() => parseOrderHistoryQuery({ cursor: 'https://example.test' }), RangeError);
});
