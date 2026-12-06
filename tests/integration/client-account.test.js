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
import { USER_ROLE } from '../../src/modules/users/user.constants.js';
import { hashPassword } from '../../src/modules/auth/password.js';
import { Address } from '../../src/modules/client/address.model.js';
import { Favorite } from '../../src/modules/client/favorite.model.js';

const config = loadEnvironment();
const suffix = randomUUID().slice(0, 12);
const password = 'Client-Account-QA-2026!';
/** @type {ReturnType<typeof createApp>} */
let app;
/** @type {ReturnType<typeof request.agent>} */
let client;
/** @type {ReturnType<typeof request.agent>} */
let other;
/** @type {string} */
let clientId;
/** @type {string} */
let otherId;
/** @type {string} */
let commerceId;
/** @type {string} */
let token;
/** @type {string} */
let otherToken;
/** @type {Buffer} */
let photo;

/** @param {string} html */
function csrf(html) {
  const match = /name="_csrf" value="([a-f0-9]{64})"/.exec(html);
  assert.ok(match);
  return match[1];
}

/** @param {string} label */
async function login(label) {
  const agent = request.agent(app);
  const page = await agent.get('/').expect(200);
  await agent
    .post('/login')
    .type('form')
    .send({
      identifier: label + '-' + suffix,
      password,
      _csrf: csrf(page.text),
    })
    .expect(303);
  return agent;
}

/** @param {Record<string, string>} fields @param {Buffer} [file] */
function saveProfile(fields, file) {
  const req = client.post('/client/profile').field('_csrf', token);
  for (const [key, value] of Object.entries(fields)) req.field(key, value);
  if (file) req.attach('image', file, 'photo.png');
  return req;
}

beforeAll(async () => {
  assert.equal(config.environment, 'qa');
  const connection = await connectDatabase(config);
  await Promise.all([User.init(), Address.init(), Favorite.init()]);
  photo = await sharp({ create: { width: 32, height: 32, channels: 3, background: '#20543d' } })
    .webp()
    .toBuffer();
  const passwordHash = await hashPassword(password);
  for (const { label, role } of [
    { label: 'client', role: USER_ROLE.CLIENT },
    { label: 'other', role: USER_ROLE.CLIENT },
    { label: 'shop', role: USER_ROLE.COMMERCE },
  ]) {
    const username = label + '-' + suffix;
    const user = await User.create({
      username,
      email: username + '@example.test',
      name: label === 'shop' ? 'Comercio favorito QA' : 'Cliente QA',
      lastName: 'Apellido QA',
      phone: '8095550100',
      role,
      active: true,
      passwordHash,
      image: photo,
    });
    if (label === 'client') clientId = String(user._id);
    else if (label === 'other') otherId = String(user._id);
    else commerceId = String(user._id);
  }
  app = createApp({
    config,
    logger: createLogger(config),
    sessionStore: createSessionStore(connection),
    isReady: async () => true,
  });
  client = await login('client');
  other = await login('other');
  token = csrf((await client.get('/client').expect(200)).text);
  otherToken = csrf((await other.get('/client').expect(200)).text);
}, 20_000);

afterAll(async () => {
  try {
    if (User.db.readyState === 1) {
      const ids = [clientId, otherId].filter(Boolean);
      await Address.deleteMany({ clientId: { $in: ids } });
      await Favorite.deleteMany({ clientId: { $in: ids } });
      await User.deleteMany({ username: { $regex: suffix + '$' } });
    }
  } finally {
    await disconnectDatabase();
  }
});

test('edita el perfil propio y conserva credenciales y foto cuando no se reemplaza', async () => {
  const fields = { name: 'Nombre editado', lastName: 'Apellido editado', phone: '8095550123' };
  const form = await client.get('/client/profile').expect(200);
  assert.match(form.text, /Apellido QA/);
  await saveProfile({ ...fields, lastName: '' }).expect(422);
  await saveProfile({ ...fields, phone: '-------' }).expect(422);
  await saveProfile(fields, Buffer.from('invalid')).expect(422);
  await saveProfile({
    ...fields,
    email: 'altered@example.test',
    role: 'Admin',
    active: 'false',
  }).expect(303);
  const saved = await client.get('/client/profile').expect(200);
  assert.match(saved.text, /Tus datos se guardaron correctamente/);
  const refreshed = await client.get('/client/profile').expect(200);
  assert.doesNotMatch(refreshed.text, /Tus datos se guardaron correctamente/);
  const user = await User.findById(clientId).select('+image').exec();
  assert.ok(user?.image);
  assert.equal(user.name, fields.name);
  assert.equal(user.lastName, fields.lastName);
  assert.equal(user.phone, fields.phone);
  assert.equal(user.role, USER_ROLE.CLIENT);
  assert.equal(user.active, true);
  assert.equal(user.email, 'client-' + suffix + '@example.test');
  assert.equal(Buffer.compare(user.image, photo), 0);
  const replacement = await sharp({
    create: { width: 48, height: 48, channels: 3, background: '#9c432b' },
  })
    .png()
    .toBuffer();
  await saveProfile(fields, replacement).expect(303);
  const image = await client.get('/account/image').expect(200);
  const metadata = await sharp(image.body).metadata();
  assert.equal(metadata.width, 48);
  assert.equal(metadata.format, 'webp');
  assert.match((await client.get('/client').expect(200)).text, /Hola, Nombre editado/);
});

test('crea y edita direcciones, valida datos y restringe el acceso por propietario', async () => {
  const base = '/client/addresses';
  const foreign = await Address.create({
    clientId: otherId,
    name: 'Privada ajena',
    description: 'No visible',
  });
  const fields = {
    _csrf: token,
    name: 'Casa QA',
    description: 'Calle de prueba',
    clientId: otherId,
  };
  await client.get(base + '/new').expect(200);
  await client
    .post(base + '/new')
    .type('form')
    .send({ ...fields, name: ' ' })
    .expect(422);
  await client
    .post(base + '/new')
    .type('form')
    .send({ ...fields, description: '' })
    .expect(422);
  await client
    .post(base + '/new')
    .type('form')
    .send(fields)
    .expect(303)
    .expect('Location', base);
  const own = await Address.findOne({ clientId, name: fields.name }).exec();
  assert.ok(own);
  const created = await client.get(base).expect(200);
  assert.match(created.text, /Dirección creada/);
  assert.doesNotMatch(created.text, /Privada ajena/);
  assert.doesNotMatch((await client.get(base).expect(200)).text, /Dirección creada/);
  assert.doesNotMatch((await other.get(base).expect(200)).text, /Casa QA/);
  await client.get(base + '/' + foreign._id + '/edit').expect(404);
  await client
    .post(base + '/' + foreign._id + '/edit')
    .type('form')
    .send(fields)
    .expect(404);
  await client.get(base + '/invalid/edit').expect(404);
  const path = base + '/' + own._id;
  assert.match((await client.get(path + '/edit').expect(200)).text, /Calle de prueba/);
  await client
    .post(path + '/edit')
    .type('form')
    .send({ ...fields, name: 'Trabajo QA' })
    .expect(303);
  assert.equal((await Address.findById(own._id))?.name, 'Trabajo QA');
  await client.get(path + '/delete').expect(200);
  assert.ok(await Address.exists({ _id: own._id }));
  await other.get(path + '/delete').expect(404);
  await other
    .post(path + '/delete')
    .type('form')
    .send({ _csrf: otherToken, confirm: 'true' })
    .expect(404);
  await client
    .post(path + '/delete')
    .type('form')
    .send({ _csrf: token })
    .expect(422);
  await client
    .post(path + '/delete')
    .type('form')
    .send({ confirm: 'true' })
    .expect(403);
  await client
    .post(path + '/delete')
    .type('form')
    .send({ _csrf: token, confirm: 'true' })
    .expect(303);
  assert.equal(await Address.exists({ _id: own._id }), null);
  assert.ok(await Address.exists({ _id: foreign._id }));
});

test('gestiona favoritos propios incluso cuando el comercio está suspendido', async () => {
  const base = '/client/favorites';
  const path = base + '/' + commerceId + '/delete';
  await Favorite.create({ clientId, commerceId });
  const listing = await client.get(base).expect(200);
  assert.match(listing.text, /Comercio favorito QA/);
  assert.ok(listing.text.includes('/client/commerces/' + commerceId));
  assert.doesNotMatch((await other.get(base).expect(200)).text, /Comercio favorito QA/);
  await other.get(path).expect(404);
  await other.post(path).type('form').send({ _csrf: otherToken, confirm: 'true' }).expect(404);
  await Favorite.create({ clientId: otherId, commerceId });
  await User.updateOne({ _id: commerceId }, { active: false });
  const suspended = await client.get(base).expect(200);
  assert.match(suspended.text, /Comercio no disponible actualmente/);
  assert.ok(!suspended.text.includes('/client/commerces/' + commerceId));
  await client.get(path).expect(200);
  await client.post(path).type('form').send({ _csrf: token }).expect(422);
  await client.post(path).type('form').send({ confirm: 'true' }).expect(403);
  await client.post(path).type('form').send({ _csrf: token, confirm: 'true' }).expect(303);
  assert.equal(await Favorite.countDocuments({ clientId, commerceId }), 0);
  assert.equal(await Favorite.countDocuments({ clientId: otherId, commerceId }), 1);
  assert.match((await client.get(base).expect(200)).text, /No hay favoritos/);
  await User.updateOne({ _id: commerceId }, { active: true });
});

test('protege todos los mantenimientos por sesión, rol y CSRF', async () => {
  const commerce = await login('shop');
  for (const path of ['/client/profile', '/client/addresses', '/client/favorites']) {
    await request(app).get(path).expect(303);
    await commerce.get(path).expect(403);
  }
  await client.post('/client/profile').field('name', 'Sin CSRF').expect(403);
  await client
    .post('/client/addresses/new')
    .type('form')
    .send({ name: 'Sin CSRF', description: 'QA' })
    .expect(403);
});
