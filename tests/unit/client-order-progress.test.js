import assert from 'node:assert/strict';
import { test } from 'vitest';
import * as history from '../../src/modules/orders/order-history.query.js';

test('seguimiento refleja el estado real sin inventar fechas de hitos', () => {
  const created = new Date('2026-12-05T14:00:00Z');
  const assigned = new Date('2026-12-05T14:10:00Z');
  const pending = history.clientOrderProgress('pending', created);
  const reached = pending.map((step) => step.reached);
  assert.deepEqual(reached, [true, false, false]);
  assert.equal(pending[0].current, true);
  assert.equal(pending[1].timestamp, null);
  const active = history.clientOrderProgress('in_progress', created, assigned);
  assert.equal(active[1].current, true);
  assert.equal(active[1].timestamp, assigned.toISOString());
  const completed = history.clientOrderProgress('completed', created, assigned);
  assert.ok(completed.every((step) => step.reached));
  assert.equal(completed[2].current, true);
  assert.equal(completed[2].timestamp, null);
});

test('contexto de historial serializa exclusivamente filtros validados', () => {
  const filters = history.parseOrderHistoryQuery({ status: 'pending', date: '2026-12-05' });
  assert.equal(history.clientHistorySuffix(filters), '?status=pending&date=2026-12-05');
  const invalid = { cursor: 'https://example.test' };
  assert.throws(() => history.parseOrderHistoryQuery(invalid), RangeError);
});
