import assert from 'node:assert/strict';
import { test } from 'vitest';
import { getRoleHome } from '../../src/modules/auth/auth.constants.js';

test('cada rol tiene una ruta de inicio independiente', () => {
  assert.equal(getRoleHome('Client').path, '/client');
  assert.equal(getRoleHome('Commerce').path, '/commerce');
  assert.equal(getRoleHome('Delivery').path, '/delivery');
  assert.equal(getRoleHome('Admin').path, '/admin');
  assert.throws(() => getRoleHome('__proto__'));
});
