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
import { verifyPassword } from '../../src/modules/auth/password.js';

const config = loadEnvironment();
const suffix = randomUUID().slice(0, 12);
const emailSuffix = '@registration-' + suffix + '.example.test';
const password = 'Registration-2026!';

/** @type {ReturnType<typeof createApp>} */
let app;
/** @type {Buffer} */
let png;
/** @type {string} */
let typeId;

/** @param {string} name */
function personal(name) {
  return {
    name: 'Ana',
    lastName: 'Prueba',
    phone: '8095550123',
    email: name + emailSuffix,
    username: name + '-' + suffix,
    role: 'Client',
    password,
    confirmPassword: password,
  };
}

/** @param {string} name */
function commerce(name) {
  return {
    name: 'Comercio QA',
    phone: '8095550123',
    email: name + emailSuffix,
    commerceType: typeId,
    openingTime: '08:00',
    closingTime: '22:00',
    password,
    confirmPassword: password,
  };
}

/** @param {string} html */
function token(html) {
  const match = /name="_csrf" value="([a-f0-9]{64})"/.exec(html);
  assert.ok(match);
  return match[1];
}

/**
 * @param {string} path
 * @param {Record<string, string>} data
 * @param {Buffer | null} [image]
 */
async function submit(path, data, image = png) {
  const agent = request.agent(app);
  const form = await agent.get(path).expect(200);
  const post = agent.post(path).field('_csrf', token(form.text));

  for (const [key, value] of Object.entries(data)) post.field(key, value);
  if (image) post.attach('image', image, { filename: 'photo.png', contentType: 'image/png' });
  return await post;
}

beforeAll(async () => {
  assert.equal(config.environment, 'qa');
  const connection = await connectDatabase(config);
  await Promise.all([User.init(), CommerceType.init()]);
  png = await sharp({ create: { width: 40, height: 30, channels: 3, background: '#20543d' } })
    .png()
    .toBuffer();
  const type = await CommerceType.create({
    name: 'Registration QA ' + suffix,
    description: 'Tipo temporal',
    icon: await sharp(png).webp().toBuffer(),
  });
  typeId = String(type._id);
  app = createApp({
    config,
    accountMailer: { sendActivation: async () => {}, sendReset: async () => {} },
    logger: createLogger(config),
    sessionStore: createSessionStore(connection),
    isReady: async () => true,
  });
}, 20_000);

afterAll(async () => {
  try {
    if (User.db.readyState === 1) {
      await User.deleteMany({ email: { $regex: emailSuffix.replaceAll('.', '\\.') + '$' } });
      if (typeId) await CommerceType.deleteOne({ _id: typeId });
    }
  } finally {
    await disconnectDatabase();
  }
});

test('registra clientes y deliveries inactivos y guarda una imagen WebP', async () => {
  for (const role of ['Client', 'Delivery']) {
    const data = { ...personal(role.toLowerCase()), role, active: 'true' };
    const response = await submit('/register', data);
    assert.equal(response.status, 303);
    assert.equal(response.headers.location, '/register/complete');

    const user = await User.findOne({ email: data.email }).select('+passwordHash +image').exec();
    assert.ok(user?.image);
    assert.equal(user.role, role);
    assert.equal(user.active, false);
    assert.equal(user.activationPending, true);
    assert.equal(user.lastName, 'Prueba');
    assert.equal(user.phone, data.phone);
    assert.equal(await verifyPassword(password, user.passwordHash), true);
    assert.equal((await sharp(user.image).metadata()).format, 'webp');
    assert.equal((await User.findById(user._id).exec())?.image, undefined);
  }
}, 15_000);

test('registra comercio con tipo persistido, horario y usuario interno', async () => {
  const data = commerce('shop');
  const response = await submit('/register/commerce', { ...data, role: 'Admin' });
  assert.equal(response.status, 303);
  const user = await User.findOne({ email: data.email }).select('+image').exec();
  assert.ok(user?.image);
  assert.equal(user.active, false);
  assert.equal(user.role, 'Commerce');
  assert.match(user.username, /^commerce-/);
  assert.equal(String(user.commerceType), typeId);
  assert.equal(user.openingTime, '08:00');
  assert.equal(user.closingTime, '22:00');
});

test('rechaza roles privilegiados, campos ausentes, contraseñas distintas e imágenes falsas', async () => {
  /** @type {Array<[Record<string, string>, Buffer | null]>} */
  const cases = [
    [{ ...personal('admin'), role: 'Admin' }, png],
    [{ ...personal('missing'), lastName: '' }, png],
    [{ ...personal('mismatch'), confirmPassword: 'other' }, png],
    [personal('no-image'), null],
    [personal('fake-image'), Buffer.from('not a real image')],
  ];
  for (const [data, image] of cases) {
    const response = await submit('/register', data, image);
    assert.equal(response.status, 422);
    assert.doesNotMatch(response.text, /Registration-2026!/);
    assert.equal(await User.exists({ email: data.email }), null);
  }
});

test('rechaza un tipo de comercio inexistente y una hora inválida', async () => {
  const data = commerce('bad-type');
  const missing = await submit('/register/commerce', {
    ...data,
    commerceType: '0123456789abcdef01234567',
  });
  assert.equal(missing.status, 422);
  assert.match(missing.text, /tipo de comercio existente/);
  const badTime = await submit('/register/commerce', { ...data, openingTime: '25:00' });
  assert.equal(badTime.status, 422);
  assert.equal(await User.exists({ email: data.email }), null);
});

test('los índices impiden repetir nombre de usuario o correo', async () => {
  const data = personal('duplicate');
  const first = await submit('/register', data);
  assert.equal(first.status, 303);
  const sameUser = await submit('/register', {
    ...data,
    email: 'other' + emailSuffix,
    username: data.username.toUpperCase(),
  });
  assert.equal(sameUser.status, 422);
  assert.match(sameUser.text, /ya está registrado/);
  const sameEmail = await submit('/register', {
    ...data,
    email: data.email.toUpperCase(),
    username: 'other-' + suffix,
  });
  assert.equal(sameEmail.status, 422);
  assert.equal(await User.countDocuments({ email: data.email }), 1);
}, 15_000);

test('rechaza multipart sin CSRF y limita el tamaño de archivo', async () => {
  const data = personal('csrf');
  const response = await request(app)
    .post('/register')
    .field('email', data.email)
    .attach('image', png, 'photo.png');
  assert.equal(response.status, 403);
  const oversized = await submit('/register', data, Buffer.alloc(2 * 1024 * 1024 + 1));
  assert.equal(oversized.status, 400);
  assert.equal(await User.exists({ email: data.email }), null);
});

test('un registro nuevo no inicia sesión hasta activarse; la foto es privada', async () => {
  const data = personal('activation');
  const registration = await submit('/register', data);
  assert.equal(registration.status, 303);
  const agent = request.agent(app);
  const page = await agent.get('/').expect(200);
  await agent
    .post('/login')
    .type('form')
    .send({ identifier: data.username, password, _csrf: token(page.text) })
    .expect(403);
  await agent.get('/account/image').expect(303);
  await User.updateOne({ email: data.email }, { active: true });
  const login = await agent.get('/').expect(200);
  await agent
    .post('/login')
    .type('form')
    .send({ identifier: data.email, password, _csrf: token(login.text) })
    .expect(303);
  const image = await agent
    .get('/account/image')
    .expect(200)
    .expect('Content-Type', /image\/webp/);
  assert.equal((await sharp(image.body).metadata()).format, 'webp');
}, 15_000);
