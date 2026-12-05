import assert from 'node:assert/strict';
import { test } from 'vitest';

import { parseEnvironment } from '../../src/config/environment.js';

const valid = {
  MONGODB_URI: 'mongodb://127.0.0.1:27017/ignored',
  SESSION_SECRET: 'a'.repeat(32),
};

test('development, qa y production utilizan bases diferentes', () => {
  const names = ['development', 'qa', 'production'].map(
    (NODE_ENV) => parseEnvironment({ ...valid, NODE_ENV }).databaseName,
  );

  assert.equal(new Set(names).size, 3);
  assert.deepEqual(names, ['appcenar_development', 'appcenar_qa', 'appcenar_production']);
});

test('aplica defaults y convierte los valores de entorno', () => {
  const config = parseEnvironment({ ...valid, PORT: '4000', TRUST_PROXY: 'false' });
  assert.equal(config.port, 4000);
  assert.equal(config.environment, 'development');
  assert.equal(config.trustProxy, false);
  assert.equal(config.secureCookies, false);
});

test('producción requiere cookies seguras y permite configurar el proxy', () => {
  const config = parseEnvironment({ ...valid, NODE_ENV: 'production', TRUST_PROXY: 'true' });
  assert.equal(config.secureCookies, true);
  assert.equal(config.trustProxy, true);
});

test('rechaza entornos, puertos, URIs y secretos inválidos sin filtrar valores', () => {
  for (const invalid of [
    { NODE_ENV: 'test' },
    { PORT: '0' },
    { PORT: '65536' },
    { MONGODB_URI: 'https://secret.example' },
    { SESSION_SECRET: 'too-short' },
    { TRUST_PROXY: 'yes' },
  ]) {
    assert.throws(() => parseEnvironment({ ...valid, ...invalid }), /Configuración inválida/);
  }
  assert.throws(
    () => parseEnvironment({ ...valid, SESSION_SECRET: 'private' }),
    (error) => {
      return error instanceof Error && !error.message.includes('private');
    },
  );
});
