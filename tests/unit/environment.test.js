import assert from 'node:assert/strict';
import { test } from 'vitest';

import { parseEnvironment } from '../../src/config/environment.js';

const valid = {
  APP_BASE_URL: 'https://appcenar.example.test',
  SMTP_HOST: 'smtp.example.test',
  SMTP_PORT: '587',
  SMTP_USER: 'test',
  SMTP_PASSWORD: 'test-only',
  MAIL_FROM: 'appcenar@example.test',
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

test('producción rechaza correo sin configuración segura y URLs no confiables', () => {
  assert.throws(
    () => parseEnvironment({ ...valid, NODE_ENV: 'production', SMTP_USER: undefined }),
    /Configuración inválida/,
  );
  assert.throws(
    () =>
      parseEnvironment({ ...valid, NODE_ENV: 'production', APP_BASE_URL: 'http://example.test' }),
    /Configuración inválida/,
  );
  assert.throws(
    () => parseEnvironment({ ...valid, APP_BASE_URL: 'https://example.test/path' }),
    /Configuración inválida/,
  );
  assert.equal(parseEnvironment({ ...valid, NODE_ENV: 'production' }).mail.requireTLS, true);
});

test('producción permite Resend sin credenciales SMTP y exige clave y remitente', () => {
  const source = {
    ...valid,
    NODE_ENV: 'production',
    MAIL_TRANSPORT: 'resend',
    RESEND_API_KEY: 'test-key',
    SMTP_HOST: undefined,
    SMTP_PORT: undefined,
    SMTP_USER: undefined,
    SMTP_PASSWORD: undefined,
  };
  assert.equal(parseEnvironment(source).mail.transport, 'resend');
  assert.throws(
    () => parseEnvironment({ ...source, RESEND_API_KEY: undefined }),
    /RESEND_API_KEY/,
  );
  assert.throws(() => parseEnvironment({ ...source, MAIL_FROM: undefined }), /MAIL_FROM/);
});
