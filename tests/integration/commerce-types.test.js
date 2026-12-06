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
import { CommerceType } from '../../src/modules/commerce-types/commerce-type.model.js';
import { CommerceTypeService } from '../../src/modules/commerce-types/commerce-type.service.js';
import { RegistrationService } from '../../src/modules/auth/registration.service.js';
import { hashPassword } from '../../src/modules/auth/password.js';
import { User } from '../../src/modules/users/user.model.js';
import { USER_ROLE } from '../../src/modules/users/user.constants.js';

const config = loadEnvironment();
const suffix = randomUUID().slice(0, 12);
const password = 'Commerce-Type-QA-2026!';
const base = '/admin/commerce-types';

/** @type {ReturnType<typeof createApp>} */
let app;
/** @type {ReturnType<typeof request.agent>} */
let admin;
/** @type {string} */
let csrf;
/** @type {string} */
let passwordHash;
/** @type {Buffer} */
let png;
/** @type {Buffer} */
let webp;

/** @param {string} label */
function name(label) {
  return 'QA ' + label + ' ' + suffix;
}

/** @param {string} html */
function token(html) {
  const match = /name="_csrf" value="([a-f0-9]{64})"/.exec(html);
  assert.ok(match);
  return match[1];
}

/** @param {string} username */
async function login(username) {
  const agent = request.agent(app);
  const page = await agent.get('/').expect(200);
  await agent
    .post('/login')
    .type('form')
    .send({ identifier: username, password, _csrf: token(page.text) })
    .expect(303);
  return agent;
}

/** @param {string} label */
async function createType(label) {
  return CommerceType.create({ name: name(label), description: 'Descripción QA', icon: webp });
}

/** @param {string} label @param {string} typeId */
async function createCommerce(label, typeId) {
  const username = label + '-' + suffix;
  return User.create({
    name: name(label),
    username,
    email: username + '@example.test',
    passwordHash,
    role: 'Commerce',
    active: true,
    commerceType: typeId,
  });
}

/** @param {string} path @param {string} label @param {Buffer | null} [image] */
function save(path, label, image = png) {
  const post = admin
    .post(path)
    .field('_csrf', csrf)
    .field('name', name(label))
    .field('description', 'Descripción QA');
  if (image) post.attach('icon', image, 'icon.png');
  return post;
}

beforeAll(async () => {
  assert.equal(config.environment, 'qa');
  const connection = await connectDatabase(config);
  await Promise.all([User.init(), CommerceType.init()]);
  passwordHash = await hashPassword(password);
  png = await sharp({ create: { width: 32, height: 32, channels: 3, background: '#20543d' } })
    .png()
    .toBuffer();
  webp = await sharp(png).webp().toBuffer();

  for (const role of [USER_ROLE.ADMIN, USER_ROLE.CLIENT]) {
    const username = role.toLowerCase() + '-types-' + suffix;
    await User.create({
      name: name(role),
      username,
      email: username + '@example.test',
      passwordHash,
      role,
      active: true,
    });
  }

  app = createApp({
    config,
    logger: createLogger(config),
    sessionStore: createSessionStore(connection),
    isReady: async () => true,
  });
  admin = await login('admin-types-' + suffix);
  csrf = token((await admin.get(base).expect(200)).text);
}, 20_000);

afterAll(async () => {
  try {
    if (User.db.readyState === 1) {
      await User.deleteMany({ email: { $regex: suffix + '@example\\.test$' } });
      await CommerceType.deleteMany({ name: { $regex: suffix + '$' } });
    }
  } finally {
    await disconnectDatabase();
  }
});

test('crea, lista y edita tipos conservando el icono cuando no se reemplaza', async () => {
  await save(base + '/new', 'created', null).expect(422);
  await save(base + '/new', 'created', Buffer.from('invalid')).expect(422);
  await admin
    .post(base + '/new')
    .field('_csrf', csrf)
    .field('name', '   ')
    .field('description', '')
    .attach('icon', png, 'icon.png')
    .expect(422);
  await save(base + '/new', 'created')
    .expect(303)
    .expect('Location', base);

  const type = await CommerceType.findOne({ name: name('created') })
    .select('+icon')
    .exec();
  assert.ok(type);
  const search = { q: name('created') };
  const list = await admin.get(base).query(search).expect(200);
  assert.match(list.text, /Tipo de comercio creado/);
  assert.ok(list.text.includes(name('created')));
  const literal = await admin.get(base).query({ q: '.*' }).expect(200);
  assert.match(literal.text, /No hay tipos de comercio/);
  assert.equal((await sharp(type.icon).metadata()).format, 'webp');
  const path = base + '/' + type._id;
  await admin
    .get(path + '/icon')
    .expect(200)
    .expect('Content-Type', /image\/webp/);
  const form = await admin.get(path + '/edit').expect(200);
  assert.ok(form.text.includes(name('created')));
  assert.ok(form.text.includes(path + '/icon'));
  await save(base + '/new', 'created').expect(409);
  const context = '?q=' + suffix;
  const editPath = path + '/edit' + context;
  const editedResponse = await save(editPath, 'edited', null).expect(303);
  assert.equal(editedResponse.headers.location, base + context);
  const saved = await admin.get(base + context).expect(200);
  assert.match(saved.text, /Tipo de comercio actualizado/);
  const edited = await CommerceType.findById(type._id).select('+icon').exec();
  assert.ok(edited);
  assert.equal(edited.name, name('edited'));
  assert.equal(Buffer.compare(edited.icon, type.icon), 0);
  const replacement = await sharp({
    create: { width: 48, height: 48, channels: 3, background: '#9c432b' },
  })
    .png()
    .toBuffer();
  await save(path + '/edit', 'edited', replacement).expect(303);
  const updated = await CommerceType.findById(type._id).select('+icon').exec();
  assert.ok(updated);
  assert.notEqual(Buffer.compare(updated.icon, type.icon), 0);
});

test('cuenta comercios asociados y elimina en cascada sin afectar otros tipos', async () => {
  const type = await createType('cascade');
  const other = await createType('other');
  const shop = await createCommerce('shop', String(type._id));
  const second = await createCommerce('second', String(type._id));
  await User.updateOne({ _id: second._id }, { active: false });
  const unrelated = await createCommerce('unrelated', String(other._id));
  const shopSession = await login(shop.username);
  const path = base + '/' + type._id + '/delete';
  const listing = await CommerceTypeService.list(undefined);
  assert.equal(listing.rows.find((row) => row.id === String(type._id))?.commerceCount, 2);
  const confirmation = await admin.get(path).expect(200);
  assert.match(confirmation.text, /2 comercios asociados/);
  assert.match(confirmation.text, /categorías, productos, carritos y favoritos/);
  assert.match(confirmation.text, /pedidos pendientes o en proceso/);
  assert.ok(await CommerceType.exists({ _id: type._id }));
  await admin.post(path).type('form').send({ confirm: 'true' }).expect(403);
  await admin.post(path).type('form').send({ _csrf: csrf }).expect(422);
  await admin.post(path).type('form').send({ _csrf: csrf, confirm: 'true' }).expect(303);
  assert.equal(await CommerceType.exists({ _id: type._id }), null);
  assert.equal(await User.countDocuments({ commerceType: type._id }), 0);
  assert.ok(await User.exists({ _id: unrelated._id }));
  assert.ok(await CommerceType.exists({ _id: other._id }));
  await shopSession.get('/commerce').expect(303).expect('Location', '/');
  await admin.get(path).expect(404);
});

test('protege rutas, imágenes y mutaciones administrativas', async () => {
  const type = await createType('protected');
  const path = base + '/' + type._id;
  const client = await login('client-types-' + suffix);
  await request(app).get(base).expect(303);
  await client.get(base).expect(403);
  await client.get(path + '/icon').expect(403);
  await client
    .post(path + '/delete')
    .type('form')
    .send({ confirm: 'true' })
    .expect(403);
  await admin
    .post(base + '/new')
    .field('name', name('no-csrf'))
    .field('description', 'QA')
    .attach('icon', png, 'icon.png')
    .expect(403);
  await admin.get(base + '/invalid/edit').expect(404);
  await admin.get(base + '/invalid/icon').expect(404);
  assert.ok(await CommerceType.exists({ _id: type._id }));
});

test('el registro concurrente con la eliminación no deja comercios huérfanos', async () => {
  const type = await createType('race');
  const id = String(type._id);
  const input = {
    name: name('race-shop'),
    phone: '8095550123',
    email: 'race-' + suffix + '@example.test',
    commerceType: id,
    openingTime: '08:00',
    closingTime: '22:00',
    password,
  };

  const [registration, removal] = await Promise.allSettled([
    RegistrationService.registerCommerce(input, png),
    CommerceTypeService.remove(id),
  ]);
  assert.equal(removal.status, 'fulfilled');
  assert.equal(removal.value, true);
  if (registration.status === 'rejected') {
    assert.match(String(registration.reason), /tipo de comercio existente/);
  }
  assert.equal(await CommerceType.exists({ _id: id }), null);
  assert.equal(await User.countDocuments({ commerceType: id }), 0);
});
