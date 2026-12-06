import assert from 'node:assert/strict';
import { randomUUID, randomInt } from 'node:crypto';
import request from 'supertest';
import sharp from 'sharp';
import { beforeAll, afterAll, test } from 'vitest';
import { createApp } from '../../src/app.js';
import { loadEnvironment } from '../../src/config/environment.js';
import { connectDatabase, disconnectDatabase } from '../../src/infrastructure/database/mongoose.js';
import { createLogger } from '../../src/infrastructure/logger/logger.js';
import { createSessionStore } from '../../src/infrastructure/session/session.js';
import { User } from '../../src/modules/users/user.model.js';
import { CommerceType } from '../../src/modules/commerce-types/commerce-type.model.js';
import { Settings } from '../../src/modules/settings/settings.model.js';
import { SettingsService } from '../../src/modules/settings/settings.service.js';
import { hashPassword, verifyPassword } from '../../src/modules/auth/password.js';
import { issueToken } from '../../src/modules/auth/account-token.js';
import { AccountLifecycleService } from '../../src/modules/auth/account-lifecycle.service.js';
import { USER_ROLE } from '../../src/modules/users/user.constants.js';

const config = loadEnvironment();
const suffix = randomUUID().slice(0, 12);
const password = 'Admin-Testing-2026!';
const updatedPassword = 'Updated-Admin-2026!';
/** @type {ReturnType<typeof createApp>} */
let app;
/** @type {string} */
let passwordHash;
/** @type {string} */
let actorId;
/** @type {number | undefined} */
let previousItbis;
/** @type {ReturnType<typeof request.agent>} */
let admin;
/** @type {string} */
let adminToken;

/** @param {string} label */
function handle(label) {
  return label + '-' + suffix;
}

/** @param {string} label */
function profile(label) {
  const username = handle(label);
  return {
    name: 'QA ' + label,
    lastName: 'Prueba',
    username,
    email: username + '@example.test',
    nationalId: String(randomInt(10000000000, 99999999999)),
    password,
    confirmPassword: password,
  };
}

/** @param {string} html */
function csrf(html) {
  const match = /name="_csrf" value="([a-f0-9]{64})"/.exec(html);
  assert.ok(match);
  return match[1];
}

/** @param {string} identifier @param {string} [secret] */
async function login(identifier, secret = password) {
  const agent = request.agent(app);
  const page = await agent.get('/').expect(200);
  await agent
    .post('/login')
    .type('form')
    .send({ identifier, password: secret, _csrf: csrf(page.text) })
    .expect(303);
  return agent;
}

/** @param {string} path @param {Record<string, string>} data */
function post(path, data) {
  return admin
    .post(path)
    .type('form')
    .send({ ...data, _csrf: adminToken });
}

beforeAll(async () => {
  assert.equal(config.environment, 'qa');
  const connection = await connectDatabase(config);
  await Promise.all([User.init(), CommerceType.init(), Settings.init()]);
  previousItbis = (await Settings.findById('global').lean().exec())?.itbisBasisPoints;
  passwordHash = await hashPassword(password);
  const initial = await User.create({
    ...profile('actor'),
    passwordHash,
    role: USER_ROLE.ADMIN,
    active: true,
  });
  actorId = String(initial._id);
  for (const role of [USER_ROLE.CLIENT, USER_ROLE.DELIVERY, USER_ROLE.COMMERCE]) {
    const username = handle(role.toLowerCase());
    const image = await sharp({
      create: { width: 24, height: 24, channels: 3, background: '#20543d' },
    })
      .webp()
      .toBuffer();
    await User.create({
      name: 'QA ' + role,
      lastName: 'Prueba',
      username,
      email: username + '@example.test',
      phone: '8095550123',
      passwordHash,
      role,
      active: true,
      image,
      openingTime: '08:00',
      closingTime: '22:00',
    });
  }
  app = createApp({
    config,
    logger: createLogger(config),
    sessionStore: createSessionStore(connection),
    isReady: async () => true,
  });
  admin = await login(handle('actor'));
  adminToken = csrf((await admin.get('/admin').expect(200)).text);
}, 20_000);

afterAll(async () => {
  try {
    if (User.db.readyState === 1) {
      await User.deleteMany({ username: { $regex: suffix + '$' } });
      if (previousItbis === undefined) await Settings.deleteOne({ _id: 'global' });
      else
        await Settings.updateOne({ _id: 'global' }, { $set: { itbisBasisPoints: previousItbis } });
    }
  } finally {
    await disconnectDatabase();
  }
});

test('listados por rol, datos de comercio y autorización de imagen', async () => {
  for (const [path, role] of [
    ['clients', 'Client'],
    ['deliveries', 'Delivery'],
    ['commerces', 'Commerce'],
  ]) {
    const page = await admin.get('/admin/' + path).expect(200);
    assert.match(page.text, new RegExp('QA ' + role));
    assert.doesNotMatch(page.text, /passwordHash|activationHash|resetHash/);
  }
  const commerce = await User.findOne({ username: handle('commerce') });
  assert.ok(commerce);
  await admin
    .get('/admin/commerces/' + commerce._id + '/logo')
    .expect(200)
    .expect('Content-Type', /image\/webp/);
  const client = await login(handle('client'));
  await client.get('/admin/clients').expect(403);
  await client.get('/admin/commerces/' + commerce._id + '/logo').expect(403);
  await client.post('/admin/settings/edit').type('form').send({ itbis: '10' }).expect(403);
});

test('crea administradores activos, valida todos los campos y rechaza duplicados', async () => {
  const data = profile('newadmin');
  await post('/admin/administrators/new', { ...data, lastName: '' }).expect(422);
  await post('/admin/administrators/new', { ...data, confirmPassword: 'different' }).expect(422);
  await post('/admin/administrators/new', data)
    .expect(303)
    .expect('Location', '/admin/administrators');
  const listing = await admin.get('/admin/administrators').expect(200);
  assert.match(listing.text, /Administrador creado/);
  const refreshed = await admin.get('/admin/administrators').expect(200);
  assert.doesNotMatch(refreshed.text, /Administrador creado/);
  const user = await User.findOne({ username: data.username }).select('+passwordHash').exec();
  assert.ok(user);
  assert.equal(user.role, 'Admin');
  assert.equal(user.active, true);
  assert.equal(await verifyPassword(password, user.passwordHash), true);
  await post('/admin/administrators/new', {
    ...profile('duplicate'),
    nationalId: data.nationalId,
  }).expect(409);
  await post('/admin/administrators/new', {
    ...profile('duplicate'),
    username: data.username,
  }).expect(409);
  await post('/admin/administrators/new', { ...profile('duplicate'), email: data.email }).expect(
    409,
  );
}, 20_000);

test('no puede editar ni inactivar al propio administrador, incluso con URL manual', async () => {
  await admin.get('/admin/administrators/' + actorId + '/edit').expect(403);
  await post('/admin/administrators/' + actorId + '/edit', profile('self')).expect(403);
  await admin.get('/admin/administrators/' + actorId + '/state').expect(403);
  await post('/admin/administrators/' + actorId + '/state', { active: 'false' }).expect(403);
  assert.equal((await User.findById(actorId))?.active, true);
});

test('edición de otro administrador revoca sesiones y enlaces de recuperación', async () => {
  const data = profile('editadmin');
  const issued = issueToken(60_000);
  const user = await User.create({
    ...data,
    passwordHash,
    role: USER_ROLE.ADMIN,
    active: true,
    resetHash: issued.hash,
    resetExpiresAt: issued.expiresAt,
  });
  const oldSession = await login(data.username);
  const path = '/admin/administrators/' + user._id + '/edit';
  const form = await admin.get(path).expect(200);
  assert.match(form.text, new RegExp(data.username));
  assert.doesNotMatch(form.text, new RegExp(password));
  await post(path, { ...data, password: '', confirmPassword: '' }).expect(422);
  await post(path, {
    ...data,
    name: 'Editado',
    password: updatedPassword,
    confirmPassword: updatedPassword,
  }).expect(303);
  await oldSession.get('/admin').expect(303).expect('Location', '/');
  assert.equal(await AccountLifecycleService.canReset(issued.token), false);
  const updated = await User.findById(user._id).select('+passwordHash +credentialVersion').exec();
  assert.ok(updated);
  assert.equal(updated.name, 'Editado');
  assert.equal(updated.credentialVersion, 1);
  assert.equal(await verifyPassword(updatedPassword, updated.passwordHash), true);
  await login(data.username, updatedPassword);
}, 20_000);

test('cambia estados explícitos y revoca sesiones aun si se reactiva antes de otra petición', async () => {
  const user = await User.findOne({ username: handle('delivery') });
  assert.ok(user);
  const session = await login(user.username);
  const path = '/admin/deliveries/' + user._id + '/state';
  const confirm = await admin.get(path).expect(200);
  assert.match(confirm.text, /Cancelar/);
  assert.equal((await User.findById(user._id))?.active, true);
  await admin.post(path).type('form').send({ active: 'false' }).expect(403);
  const context = '?q=' + handle('delivery') + '&state=active';
  const review = await admin.get(path + context).expect(200);
  const html = review.text.replaceAll('&#x3D;', '=').replaceAll('&amp;', '&');
  assert.ok(html.includes('/admin/deliveries' + context));
  const changed = await post(path + context, { active: 'false' }).expect(303);
  assert.equal(changed.headers.location, '/admin/deliveries' + context);
  await post(path, { active: 'false' }).expect(303);
  await post(path, { active: 'true' }).expect(303);
  await session.get('/delivery').expect(303).expect('Location', '/');
  assert.equal((await User.findById(user._id))?.active, true);
  await post('/admin/clients/' + user._id + '/state', { active: 'false' }).expect(404);
});

test('activación administrativa elimina el token anterior y no permite reactivación por correo', async () => {
  const data = profile('pending');
  const issued = issueToken(60_000);
  const user = await User.create({
    name: data.name,
    username: data.username,
    email: data.email,
    passwordHash,
    role: USER_ROLE.CLIENT,
    active: false,
    activationPending: true,
    activationHash: issued.hash,
    activationExpiresAt: issued.expiresAt,
  });
  const path = '/admin/clients/' + user._id + '/state';
  await post(path, { active: 'true' }).expect(303);
  await post(path, { active: 'false' }).expect(303);
  assert.equal(await AccountLifecycleService.activate(issued.token), false);
  const record = await User.findById(user._id).select('+activationHash').exec();
  assert.equal(record?.activationPending, false);
  assert.equal(record?.activationHash, undefined);
});

test('ITBIS singleton, validación, valor guardado y CSRF', async () => {
  await admin.get('/admin/settings').expect(200);
  await admin.get('/admin/settings/edit').expect(200);
  await admin.post('/admin/settings/edit').type('form').send({ itbis: '5' }).expect(403);
  for (const itbis of ['', '-1', '100.01', '18.123', '1e1'])
    await post('/admin/settings/edit', { itbis }).expect(422);
  await post('/admin/settings/edit', { itbis: '18.29' })
    .expect(303)
    .expect('Location', '/admin/settings');
  const saved = await admin.get('/admin/settings').expect(200);
  assert.match(saved.text, /Configuración guardada correctamente/);
  const refreshed = await admin.get('/admin/settings').expect(200);
  assert.doesNotMatch(refreshed.text, /Configuración guardada correctamente/);
  assert.equal((await SettingsService.get()).itbisBasisPoints, 1829);
  assert.equal(await Settings.countDocuments({ _id: 'global' }), 1);
  assert.match((await admin.get('/admin/settings/edit').expect(200)).text, /value="18.29"/);
});
