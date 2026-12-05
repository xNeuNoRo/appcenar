import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  hashPassword,
  verifyPassword,
  DUMMY_PASSWORD_HASH,
} from '../../src/modules/auth/password.js';

test('utiliza sal aleatoria y verifica la contraseña sin almacenar texto plano', async () => {
  const first = await hashPassword('Clave de prueba 2026');
  const second = await hashPassword('Clave de prueba 2026');
  assert.notEqual(first, second);
  assert.doesNotMatch(first, /Clave de prueba/);
  assert.equal(await verifyPassword('Clave de prueba 2026', first), true);
  assert.equal(await verifyPassword('otra contraseña', first), false);
});

test('rechaza hashes corruptos y entradas fuera de límite', async () => {
  assert.equal(await verifyPassword('abc', 'invalid'), false);
  assert.equal(await verifyPassword('abc', DUMMY_PASSWORD_HASH), false);
  assert.equal(await verifyPassword('a'.repeat(129), DUMMY_PASSWORD_HASH), false);
  await assert.rejects(hashPassword(''), RangeError);
});
