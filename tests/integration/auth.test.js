import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, test } from 'vitest';

import { createApp } from '../../src/app.js';
import { loadEnvironment } from '../../src/config/environment.js';
import { connectDatabase, disconnectDatabase } from '../../src/infrastructure/database/mongoose.js';
import { createLogger } from '../../src/infrastructure/logger/logger.js';
import { createSessionStore } from '../../src/infrastructure/session/session.js';
import { User } from '../../src/modules/users/user.model.js';
import { USER_ROLE } from '../../src/modules/users/user.constants.js';
import { hashPassword } from '../../src/modules/auth/password.js';

const config = loadEnvironment();
const suffix = randomUUID().slice(0, 12);
const password = 'Testing-Password-2026';
const roles = Object.values(USER_ROLE);
const fixtureRoles = /** @type {const} */ ([...roles, 'Inactive']);
const paths = { Admin: '/admin', Client: '/client', Delivery: '/delivery', Commerce: '/commerce' };
/** @type {ReturnType<typeof createApp>} */
let app;
/** @type {string} */
let passwordHash;

/** @param {string} role */
function username(role) {
  return 'qa-' + role.toLowerCase() + '-' + suffix;
}

/** @param {ReturnType<typeof request.agent>} agent */
async function loginForm(agent) {
  const page = await agent.get('/login').expect(200);
  assert.match(page.text, /Inicia sesión/);
  return { token: csrf(page.text), cookie: String(page.headers['set-cookie']) };
}

/** @param {string} html */
function csrf(html) {
  const match = /name="_csrf" value="([a-f0-9]{64})"/.exec(html);
  assert.ok(match);
  return match[1];
}

/** @param {ReturnType<typeof request.agent>} agent @param {string} identifier @param {string} token */
function login(agent, identifier, token) {
  return agent.post('/login').type('form').send({ identifier, password, _csrf: token });
}

beforeAll(async () => {
  assert.equal(config.environment, 'qa');
  const connection = await connectDatabase(config);
  await User.init();
  passwordHash = await hashPassword(password);

  for (const role of fixtureRoles) {
    const handle = username(role);
    await User.create({
      username: handle,
      email: handle + '@example.test',
      name: 'Prueba ' + role,
      passwordHash,
      role: role === 'Inactive' ? USER_ROLE.CLIENT : role,
      active: role !== 'Inactive',
    });
  }

  app = createApp({
    config,
    logger: createLogger(config),
    sessionStore: createSessionStore(connection),
    isReady: async () => true,
  });
}, 20_000);

afterAll(async () => {
  try {
    if (User.db.readyState === 1) {
      await User.deleteMany({ username: { $in: fixtureRoles.map(username) } });
    }
  } finally {
    await disconnectDatabase();
  }
});

test('los índices únicos impiden usuarios y correos duplicados', async () => {
  const handle = username('Client');
  await assert.rejects(
    User.create({
      name: 'Duplicate',
      username: handle.toUpperCase(),
      email: 'different-' + suffix + '@example.test',
      passwordHash,
      role: USER_ROLE.CLIENT,
    }),
    /duplicate key/i,
  );
  await assert.rejects(
    User.create({
      name: 'Duplicate',
      username: 'different-' + suffix,
      email: handle.toUpperCase() + '@EXAMPLE.TEST',
      passwordHash,
      role: USER_ROLE.CLIENT,
    }),
    /duplicate key/i,
  );
  const user = await User.findOne({ username: handle }).lean().exec();
  assert.ok(user);
  assert.equal(user.passwordHash, undefined);
});

test('cada rol inicia sesión, renueva la sesión y no puede acceder a otros espacios', async () => {
  for (const role of roles) {
    const agent = request.agent(app);
    const { token, cookie } = await loginForm(agent);
    const handle = username(role);
    const identifier = role === USER_ROLE.CLIENT ? handle.toUpperCase() + '@EXAMPLE.TEST' : handle;
    const response = await login(agent, identifier, token)
      .expect(303)
      .expect('Location', paths[role]);

    assert.ok(response.headers['set-cookie']);
    assert.notEqual(String(response.headers['set-cookie']).split(';')[0], cookie.split(';')[0]);
    await agent.get('/').expect(303).expect('Location', paths[role]);
    await agent.get('/login').expect(303).expect('Location', paths[role]);
    const home = await agent.get(paths[role]).expect(200);
    assert.match(home.text, /Hola, Prueba/);
    for (const other of roles.filter((value) => value !== role)) {
      await agent.get(paths[other]).expect(403);
    }
    await agent.post('/logout').type('form').send({ _csrf: token }).expect(403);
    const newToken = csrf(home.text);
    assert.notEqual(newToken, token);
    await agent.post('/logout').type('form').send({ _csrf: newToken }).expect(303);
    await agent.get(paths[role]).expect(303).expect('Location', '/');
  }
}, 20_000);

test('credenciales incorrectas no revelan si existe el usuario ni su estado', async () => {
  const agent = request.agent(app);
  const { token } = await loginForm(agent);
  for (const identifier of [username('Client'), username('Inactive'), 'unknown-' + suffix]) {
    const response = await agent
      .post('/login')
      .type('form')
      .send({
        identifier,
        password: 'wrong-password',
        _csrf: token,
      })
      .expect(401);
    assert.match(response.text, /son incorrectos/);
    assert.doesNotMatch(response.text, /cuenta está inactiva/);
    assert.doesNotMatch(response.text, /wrong-password/);
  }
});

test('una cuenta inactiva con credenciales válidas recibe el aviso requerido', async () => {
  const agent = request.agent(app);
  const { token } = await loginForm(agent);
  const response = await login(agent, username('Inactive'), token).expect(403);
  assert.match(response.text, /Tu cuenta está inactiva/);
  await agent.get('/client').expect(303);
});

test('la inactivación revoca una sesión anterior', async () => {
  const agent = request.agent(app);
  const { token } = await loginForm(agent);
  const handle = username('Delivery');
  await login(agent, handle, token).expect(303);
  await User.updateOne({ username: handle }, { active: false });
  try {
    await agent.get('/delivery').expect(303).expect('Location', '/');
    await agent.get('/login').expect(200);
  } finally {
    await User.updateOne({ username: handle }, { active: true });
  }
});

test('limita intentos repetidos de autenticación', async () => {
  const agent = request.agent(app);
  let limited = false;
  for (let i = 0; i < 16; i++) {
    const response = await agent.post('/login').type('form').send({});
    if (response.status === 429) {
      assert.match(response.text, /Demasiados intentos/);
      limited = true;
      break;
    }
    assert.equal(response.status, 403);
  }
  assert.equal(limited, true);
});
