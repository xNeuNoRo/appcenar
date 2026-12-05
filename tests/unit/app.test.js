import assert from 'node:assert/strict';
import session from 'express-session';
import request from 'supertest';
import { test } from 'vitest';

import { createApp } from '../../src/app.js';
import { parseEnvironment } from '../../src/config/environment.js';
import { createLogger } from '../../src/infrastructure/logger/logger.js';

const config = parseEnvironment({
  NODE_ENV: 'qa',
  MONGODB_URI: 'mongodb://127.0.0.1:27017',
  SESSION_SECRET: 'a'.repeat(32),
  LOG_LEVEL: 'silent',
});

/** @param {boolean} ready */
function makeApp(ready, production = false) {
  return createApp({
    config: production ? { ...config, environment: 'production', secureCookies: true } : config,
    logger: createLogger(config),
    sessionStore: new session.MemoryStore(),
    isReady: async () => ready,
  });
}

test('renderiza el home con el layout hbs y sirve Bootstrap local', async () => {
  const app = makeApp(true);
  const response = await request(app).get('/').expect(200);
  assert.match(response.text, /<html lang="es">/);
  assert.match(response.text, /<h1[^>]*>AppCenar<\/h1>/);
  await request(app).get('/assets/bootstrap/css/bootstrap.min.css').expect(200);
});

test('liveness y readiness no crean una sesión anónima', async () => {
  const app = makeApp(true);
  const live = await request(app).get('/health/live').expect(200, { status: 'ok' });
  const ready = await request(app).get('/health/ready').expect(200, { status: 'ready' });
  assert.equal(live.headers['set-cookie'], undefined);
  assert.equal(ready.headers['set-cookie'], undefined);
  assert.equal(ready.headers['cache-control'], 'no-store');
});

test('readiness retorna 503 si la base no está disponible', async () => {
  const app = makeApp(false);
  await request(app).get('/health/live').expect(200);
  await request(app).get('/health/ready').expect(503, { status: 'unavailable' });
});

test('renderiza 404 y aplica cabeceras de seguridad', async () => {
  const response = await request(makeApp(true)).get('/missing').expect(404);
  assert.match(response.text, /Página no encontrada/);
  assert.ok(response.headers['content-security-policy']);
  assert.equal(response.headers['x-powered-by'], undefined);
});

test('las referencias UI solo existen en development y QA', async () => {
  const app = makeApp(true);
  for (const role of ['client', 'commerce', 'delivery', 'admin']) {
    const response = await request(app)
      .get('/ui/' + role)
      .expect(200);
    assert.match(response.text, /Vista de referencia/);
    assert.match(response.text, /<label for="preview-search">/);
    assert.match(response.text, /id="preview-search"/);
  }
  await request(app).get('/ui/unknown').expect(404);
  const production = makeApp(true, true);
  const home = await request(production).get('/').expect(200);
  assert.doesNotMatch(home.text, /href="\/ui\//);
  await request(production).get('/ui/admin').expect(404);
});

test('sirve los recursos de diseño locales', async () => {
  const app = makeApp(true);
  for (const path of [
    '/assets/css/tokens.css',
    '/assets/icons/utensils.svg',
    '/assets/icons/circle-alert.svg',
    '/assets/motion/motion.js',
    '/assets/js/navigation.js',
  ]) {
    await request(app).get(path).expect(200);
  }
});
