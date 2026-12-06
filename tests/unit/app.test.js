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
  assert.match(response.text, /<h1[^>]*>Inicia sesión<\/h1>/);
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
  const library = await request(app).get('/ui/components').expect(200);
  assert.match(library.text, /Design system/);
  assert.match(library.text, /aria-describedby="library-email-error library-email-hint"/);
  await request(app).get('/ui/unknown').expect(404);
  const production = makeApp(true, true);
  const home = await request(production).get('/').expect(200);
  assert.doesNotMatch(home.text, /href="\/ui\//);
  await request(production).get('/ui/admin').expect(404);
  await request(production).get('/ui/components').expect(404);
});

test('sirve los recursos de diseño locales', async () => {
  const app = makeApp(true);
  for (const path of [
    '/assets/css/tokens.css',
    '/assets/css/library.css',
    '/assets/images/brand-mark.svg',
    '/assets/icons/utensils.svg',
    '/assets/icons/circle-alert.svg',
    '/assets/motion/motion.js',
    '/assets/js/navigation.js',
  ]) {
    await request(app).get(path).expect(200);
  }
});

test('rechaza un POST sin CSRF antes de consultar la base', async () => {
  const response = await request(makeApp(true))
    .post('/login')
    .type('form')
    .send({
      identifier: 'user',
      password: 'password',
    })
    .expect(403);
  assert.match(response.text, /Formulario expirado/);
});

test('valida ambos campos de login sin acceder a MongoDB', async () => {
  const agent = request.agent(makeApp(true));
  const page = await agent.get('/').expect(200);
  const match = /name="_csrf" value="([a-f0-9]{64})"/.exec(page.text);
  assert.ok(match);
  const response = await agent
    .post('/login')
    .type('form')
    .send({
      _csrf: match[1],
      identifier: ' ',
      password: '',
    })
    .expect(422);
  assert.match(response.text, /Ingresa tu correo o nombre de usuario/);
  assert.match(response.text, /Ingresa tu contraseña/);
});

test('los cuatro espacios requieren autenticación', async () => {
  const app = makeApp(true);
  for (const path of ['/client', '/commerce', '/delivery', '/admin']) {
    await request(app).get(path).expect(303).expect('Location', '/');
  }
  await request(app).post('/logout').expect(303).expect('Location', '/');
});

test('el login ofrece ambos registros y el registro personal es accesible', async () => {
  const app = makeApp(true);
  const login = await request(app).get('/').expect(200);
  assert.match(login.text, /href="\/register"/);
  assert.match(login.text, /href="\/register\/commerce"/);
  const form = await request(app).get('/register').expect(200);
  assert.match(form.text, /multipart\/form-data/);
  assert.match(form.text, /name="lastName"/);
  assert.match(form.text, /value="Delivery"/);
  assert.doesNotMatch(form.text, /value="Admin"/);
  assert.doesNotMatch(form.text, /value="Commerce"/);
  await request(app).get('/account/image').expect(303).expect('Location', '/');
});

test('la confirmación de registro no puede presentarse sin un registro previo', async () => {
  await request(makeApp(true)).get('/register/complete').expect(303).expect('Location', '/');
});

test('ofrece recuperación y reenvío, sin consumir tokens por GET inválido', async () => {
  const app = makeApp(true);
  const login = await request(app).get('/').expect(200);
  assert.match(login.text, /href="\/forgot-password"/);
  assert.match(login.text, /href="\/resend-activation"/);
  await request(app).get('/forgot-password').expect(200);
  await request(app).get('/resend-activation').expect(200);
  await request(app).get('/activate?token=invalid').expect(400);
  await request(app).get('/reset-password?token=invalid').expect(400);
  await request(app).post('/reset-password').type('form').send({ token: 'invalid' }).expect(403);
  await request(app).post('/activate').type('form').send({ token: 'invalid' }).expect(403);
});

test('ningún directorio o mantenimiento administrativo es público', async () => {
  const app = makeApp(true);
  for (const path of [
    '/admin/clients',
    '/admin/deliveries',
    '/admin/commerces',
    '/admin/administrators',
    '/admin/settings',
    '/admin/administrators/new',
    '/admin/settings/edit',
  ]) {
    await request(app).get(path).expect(303).expect('Location', '/');
    await request(app).post(path).expect(303).expect('Location', '/');
  }
});
