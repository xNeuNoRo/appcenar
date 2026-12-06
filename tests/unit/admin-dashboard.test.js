import assert from 'node:assert/strict';
import { test } from 'vitest';
import { dashboardAccounts } from '../../src/modules/admin/admin.presenter.js';
import * as directory from '../../src/modules/admin/directory.query.js';

test('el dashboard deriva proporciones y totales de las cuentas registradas', () => {
  const groups = dashboardAccounts({
    date: '2026-12-06',
    orders: 0,
    today: 0,
    products: 0,
    commerces: { active: 2, inactive: 1 },
    clients: { active: 0, inactive: 0 },
    deliveries: { active: 1, inactive: 3 },
  });
  const totals = groups.map((group) => group.total);
  const percentages = groups.map((group) => group.percent);
  assert.deepEqual(totals, [3, 0, 4]);
  assert.deepEqual(percentages, [67, 0, 25]);
});

test('los filtros de directorio se normalizan y la búsqueda es literal', () => {
  const filters = directory.directoryFilters({ q: ' .* ', state: 'active', cursor: 'invalid' });
  assert.equal(directory.directorySuffix(filters), '?q=.*&state=active');
  const match = directory.directoryMatch(filters);
  assert.equal(match.active, true);
  assert.ok(match.$or?.every((field) => Object.values(field)[0].test('.*')));
  assert.ok(match.$or?.every((field) => !Object.values(field)[0].test('cualquier nombre')));
  const invalid = directory.directoryFilters({ q: ['x'], state: 'https://example.test' });
  assert.equal(directory.directorySuffix(invalid), '');
});
