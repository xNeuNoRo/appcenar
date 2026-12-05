import assert from 'node:assert/strict';
import { test } from 'vitest';
import { getDirectory } from '../../src/modules/admin/admin.constants.js';
import { parseItbis } from '../../src/modules/settings/settings.service.js';
import { parseBootstrapAdmin } from '../../src/modules/admin/bootstrap.service.js';

test('solo reconoce los cuatro directorios autorizados', () => {
  assert.equal(getDirectory('clients')?.role, 'Client');
  assert.equal(getDirectory('deliveries')?.role, 'Delivery');
  assert.equal(getDirectory('commerces')?.role, 'Commerce');
  assert.equal(getDirectory('administrators')?.role, 'Admin');
  assert.equal(getDirectory('__proto__'), null);
  assert.equal(getDirectory(['clients']), null);
});

test('convierte ITBIS a enteros sin redondeo de punto flotante', () => {
  for (const [value, expected] of [
    ['0', 0],
    ['18', 1800],
    ['18.09', 1809],
    ['0.29', 29],
    ['100.00', 10000],
  ]) {
    assert.equal(parseItbis(String(value)), expected);
  }
  for (const value of ['', '-1', '100.01', '18.001', '1e1', 'NaN'])
    assert.throws(() => parseItbis(value), RangeError);
});

test('valida las credenciales del aprovisionamiento sin revelar secretos', () => {
  const env = {
    ADMIN_NAME: 'Ana',
    ADMIN_LAST_NAME: 'QA',
    ADMIN_NATIONAL_ID: '001-0000000-1',
    ADMIN_EMAIL: 'ADMIN@example.test',
    ADMIN_USERNAME: 'Admin.QA',
    ADMIN_PASSWORD: 'Testing-2026!',
  };
  const result = parseBootstrapAdmin(env);
  assert.equal(result.nationalId, '00100000001');
  assert.equal(result.username, 'admin.qa');
  assert.equal(result.email, 'admin@example.test');
  assert.throws(
    () => parseBootstrapAdmin({ ...env, ADMIN_PASSWORD: 'secret' }),
    (error) => error instanceof Error && !error.message.includes('secret'),
  );
});
