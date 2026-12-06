import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import sharp from 'sharp';
import { afterAll, beforeAll, test } from 'vitest';
import { createApp } from '../../src/app.js';
import { loadEnvironment } from '../../src/config/environment.js';
import { connectDatabase, disconnectDatabase } from '../../src/infrastructure/database/mongoose.js';
import { createLogger } from '../../src/infrastructure/logger/logger.js';
import { createSessionStore } from '../../src/infrastructure/session/session.js';
import { User } from '../../src/modules/users/user.model.js';
import { CommerceType } from '../../src/modules/commerce-types/commerce-type.model.js';
import { hashPassword, verifyPassword } from '../../src/modules/auth/password.js';
import { digestToken } from '../../src/modules/auth/account-token.js';
import { AccountLifecycleService } from '../../src/modules/auth/account-lifecycle.service.js';
import { latestAccountLink } from '../support/mailpit.js';

const environment = loadEnvironment();
const config = {
  ...environment,
  baseUrl: 'http://127.0.0.1:3001',
  mail: {
    ...environment.mail,
    host: '127.0.0.1',
    port: 1025,
    secure: false,
    requireTLS: false,
    user: undefined,
    password: undefined,
    from: 'appcenar@example.test',
  },
};
const suffix = randomUUID().slice(0, 12);
const password = 'Lifecycle-2026!';
const nextPassword = 'New-Lifecycle-2026!';

/** @type {ReturnType<typeof createApp>} */
let app;
/** @type {string} */
let passwordHash;

/** @param {string} label */
function email(label) {
  return label + '-' + suffix + '@example.test';
}

/** @param {string} html */
function csrf(html) {
  const match = /name="_csrf" value="([a-f0-9]{64})"/.exec(html);
  assert.ok(match);
  return match[1];
}

/** @param {ReturnType<typeof request.agent>} agent @param {string} path @param {Record<string, string>} data @param {string} [formPath] */
async function submit(agent, path, data, formPath = path) {
  const form = await agent.get(formPath).expect(200);
  return await agent
    .post(path)
    .type('form')
    .send({ ...data, _csrf: csrf(form.text) });
}

/** @param {string} label @param {boolean} active @param {boolean} [activationPending] */
async function createUser(label, active, activationPending = false) {
  return await User.create({
    name: label,
    username: label + '-' + suffix,
    email: email(label),
    role: 'Client',
    active,
    activationPending,
    passwordHash,
  });
}

beforeAll(async () => {
  assert.equal(config.environment, 'qa');
  const connection = await connectDatabase(config);
  await Promise.all([User.init(), CommerceType.init()]);
  passwordHash = await hashPassword(password);
  app = createApp({
    config,
    logger: createLogger(config),
    sessionStore: createSessionStore(connection),
    isReady: async () => true,
  });
}, 20_000);

afterAll(async () => {
  try {
    if (User.db.readyState === 1)
      await User.deleteMany({ email: { $regex: suffix + '@example\\.test$' } });
  } finally {
    await disconnectDatabase();
  }
});

test('registro envía correo SMTP real y el enlace se consume una vez', async () => {
  const address = email('registration');
  const agent = request.agent(app);
  const form = await agent.get('/register').expect(200);
  const png = await sharp({ create: { width: 20, height: 20, channels: 3, background: '#20543d' } })
    .png()
    .toBuffer();
  const post = agent.post('/register').field('_csrf', csrf(form.text));
  for (const [key, value] of Object.entries({
    name: 'Ana',
    lastName: 'QA',
    phone: '8095550123',
    email: address,
    username: 'registration-' + suffix,
    role: 'Client',
    password,
    confirmPassword: password,
  }))
    post.field(key, value);
  await post.attach('image', png, 'photo.png').expect(303);
  const link = await latestAccountLink(address, 'activate');
  assert.equal(link.origin, config.baseUrl);
  const token = link.searchParams.get('token') ?? '';
  const user = await User.findOne({ email: address }).select('+activationHash').exec();
  assert.equal(user?.activationHash, digestToken(token));
  assert.notEqual(user?.activationHash, token);

  const path = link.pathname + link.search;
  const preview = await agent.get(path).expect(200);
  assert.equal((await User.findOne({ email: address }))?.active, false);
  await agent
    .post('/activate')
    .type('form')
    .send({ token, _csrf: csrf(preview.text) })
    .expect(200);
  assert.equal((await User.findOne({ email: address }))?.active, true);
  await agent.get(path).expect(400);
  await agent
    .post('/activate')
    .type('form')
    .send({ token, _csrf: csrf(preview.text) })
    .expect(400);
}, 20_000);

test('reenvío invalida el enlace anterior y no reactiva una cuenta suspendida', async () => {
  const user = await createUser('pending', false, true);
  const agent = request.agent(app);
  await submit(agent, '/resend-activation', { identifier: user.email });
  const first = await latestAccountLink(user.email, 'activate');
  await submit(agent, '/resend-activation', { identifier: user.username });
  const second = await latestAccountLink(user.email, 'activate');
  assert.notEqual(first.search, second.search);
  await agent.get(first.pathname + first.search).expect(400);
  await User.updateOne({ _id: user._id }, { activationExpiresAt: new Date(0) });
  await agent.get(second.pathname + second.search).expect(400);

  const suspended = await createUser('suspended', false);
  const response = await submit(agent, '/resend-activation', { identifier: suspended.email });
  assert.match(response.text, /Si la cuenta existe/);
  const record = await User.findById(suspended._id).select('+activationHash').exec();
  assert.equal(record?.activationHash, undefined);
  assert.equal(record?.active, false);
}, 20_000);

test('recuperación revoca sesiones, valida confirmación y consume el token', async () => {
  const user = await createUser('reset', true);
  const authenticated = request.agent(app);
  const guest = request.agent(app);
  const login = await submit(authenticated, '/login', { identifier: user.username, password }, '/');
  assert.equal(login.status, 303);
  await authenticated.get('/client').expect(200);

  const sent = await submit(guest, '/forgot-password', { identifier: user.email });
  assert.match(sent.text, /Si la cuenta existe/);
  const link = await latestAccountLink(user.email, 'reset-password');
  const token = link.searchParams.get('token') ?? '';
  const path = link.pathname + link.search;
  const invalid = await submit(
    guest,
    '/reset-password',
    { token, password: nextPassword, confirmPassword: 'different' },
    path,
  );
  assert.equal(invalid.status, 422);
  assert.doesNotMatch(invalid.text, /New-Lifecycle-2026!/);
  const success = await submit(
    guest,
    '/reset-password',
    { token, password: nextPassword, confirmPassword: nextPassword },
    path,
  );
  assert.equal(success.status, 200);
  assert.match(success.text, /Contraseña actualizada/);
  await authenticated.get('/client').expect(303).expect('Location', '/');
  await guest.get(path).expect(400);
  assert.equal(
    (await submit(guest, '/login', { identifier: user.username, password }, '/')).status,
    401,
  );
  assert.equal(
    (await submit(guest, '/login', { identifier: user.username, password: nextPassword }, '/'))
      .status,
    303,
  );
  const record = await User.findById(user._id)
    .select('+resetHash +credentialVersion +passwordHash')
    .exec();
  assert.equal(record?.resetHash, undefined);
  assert.equal(record?.credentialVersion, 1);
  assert.ok(record && (await verifyPassword(nextPassword, record.passwordHash)));
}, 20_000);

test('dos consumidores concurrentes solo pueden cambiar la contraseña una vez y no activan una cuenta', async () => {
  const user = await createUser('concurrent', false, true);
  const guest = request.agent(app);
  await submit(guest, '/forgot-password', { identifier: user.username });
  const link = await latestAccountLink(user.email, 'reset-password');
  const token = link.searchParams.get('token');
  const results = await Promise.all([
    AccountLifecycleService.resetPassword(token, nextPassword),
    AccountLifecycleService.resetPassword(token, 'Another-Lifecycle-2026!'),
  ]);
  assert.equal(results.filter(Boolean).length, 1);
  const record = await User.findById(user._id).select('+credentialVersion').exec();
  assert.equal(record?.active, false);
  assert.equal(record?.activationPending, true);
  assert.equal(record?.credentialVersion, 1);
}, 20_000);

test('solicitud desconocida no confirma existencia y un token caducado no se consume', async () => {
  const guest = request.agent(app);
  const missing = await submit(guest, '/forgot-password', { identifier: email('missing') });
  assert.equal(missing.status, 200);
  assert.match(missing.text, /Si la cuenta existe/);
  const user = await createUser('expired', true);
  await submit(guest, '/forgot-password', { identifier: user.email });
  const link = await latestAccountLink(user.email, 'reset-password');
  await User.updateOne({ _id: user._id }, { resetExpiresAt: new Date(0) });
  await guest.get(link.pathname + link.search).expect(400);
  assert.equal(
    await AccountLifecycleService.resetPassword(link.searchParams.get('token'), nextPassword),
    false,
  );
}, 20_000);
