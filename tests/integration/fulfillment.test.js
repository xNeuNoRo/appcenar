import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import request from 'supertest';
import sharp from 'sharp';
import { afterAll, beforeAll, test } from 'vitest';
import { createApp } from '../../src/app.js';
import { loadEnvironment } from '../../src/config/environment.js';
import { createLogger } from '../../src/infrastructure/logger/logger.js';
import { createSessionStore } from '../../src/infrastructure/session/session.js';
import { User } from '../../src/modules/users/user.model.js';
import { USER_ROLE } from '../../src/modules/users/user.constants.js';
import { hashPassword } from '../../src/modules/auth/password.js';
import { Order, ORDER_STATUS } from '../../src/modules/orders/order.model.js';
import { FulfillmentService } from '../../src/modules/orders/fulfillment.service.js';
import { AdminService } from '../../src/modules/admin/admin.service.js';

const config = loadEnvironment();
const dbName = 'appcenar_qa_delivery_' + randomUUID().replaceAll('-', '');
const password = 'Delivery-Testing-2026!';
/** @type {ReturnType<typeof createApp>} */
let app;
/** @type {Record<string, string>} */
const ids = {};
/** @type {Record<string, ReturnType<typeof request.agent>>} */
const agents = {};
/** @type {Record<string, string>} */
const tokens = {};
/** @type {Buffer} */
let image;
const productId = new mongoose.Types.ObjectId();
/** @type {string} */
let first;
/** @type {string} */
let second;

/** @param {string} html */
function csrf(html) {
  const match = /name="_csrf" value="([a-f0-9]{64})"/.exec(html);
  assert.ok(match);
  return match[1];
}

/** @param {string} label @param {string} path */
async function login(label, path) {
  const agent = request.agent(app);
  const page = await agent.get('/').expect(200);
  await agent
    .post('/login')
    .type('form')
    .send({ identifier: label, password, _csrf: csrf(page.text) })
    .expect(303);
  agents[label] = agent;
  tokens[label] = csrf((await agent.get(path).expect(200)).text);
}

/** @param {string} commerceId */
function orderData(commerceId) {
  return {
    clientId: ids.client,
    commerceId,
    commerceName: 'Comercio QA',
    commerceLogo: image,
    address: {
      addressId: new mongoose.Types.ObjectId(),
      name: 'Casa QA',
      description: 'Dirección privada de entrega',
    },
    lines: [{ productId, name: 'Producto QA', priceCents: 10000, image }],
    itemCount: 1,
    subtotalCents: 10000,
    itbisBasisPoints: 1800,
    itbisAmountCents: 1800,
    totalCents: 11800,
    status: ORDER_STATUS.PENDING,
  };
}

/** @param {string} label @param {string} path */
function post(label, path) {
  return agents[label].post(path).type('form').send({ _csrf: tokens[label] });
}

beforeAll(async () => {
  assert.equal(config.environment, 'qa');
  // La disponibilidad es global; esta suite no debe asignar repartidores de otros tests paralelos.
  mongoose.set('bufferCommands', false);
  await mongoose.connect(config.mongodbUri, { dbName, serverSelectionTimeoutMS: 5000 });
  await Promise.all([User.init(), Order.init()]);
  image = await sharp({ create: { width: 32, height: 32, channels: 3, background: '#20543d' } })
    .webp()
    .toBuffer();
  const passwordHash = await hashPassword(password);
  for (const { label, role, active } of [
    { label: 'client', role: USER_ROLE.CLIENT, active: true },
    { label: 'shop', role: USER_ROLE.COMMERCE, active: true },
    { label: 'foreign', role: USER_ROLE.COMMERCE, active: true },
    { label: 'rider', role: USER_ROLE.DELIVERY, active: true },
    { label: 'inactive', role: USER_ROLE.DELIVERY, active: false },
    { label: 'admin', role: USER_ROLE.ADMIN, active: true },
  ]) {
    const user = await User.create({
      username: label,
      email: label + '@example.test',
      name: label,
      lastName: 'QA',
      phone: '8095550100',
      role,
      active,
      passwordHash,
      image,
    });
    ids[label] = String(user._id);
  }
  first = String((await Order.create(orderData(ids.shop)))._id);
  second = String((await Order.create(orderData(ids.foreign)))._id);
  app = createApp({
    config,
    logger: createLogger(config),
    sessionStore: createSessionStore(mongoose.connection),
    isReady: async () => true,
  });
  await login('client', '/client');
  await login('shop', '/commerce');
  await login('foreign', '/commerce');
  await login('rider', '/delivery');
  await login('admin', '/admin');
}, 20_000);

afterAll(async () => {
  try {
    if (mongoose.connection.readyState === 1 && mongoose.connection.name === dbName) {
      await mongoose.connection.dropDatabase();
    }
  } finally {
    await mongoose.disconnect();
  }
});

test('asignación simultánea de dos comercios respeta un único delivery activo y CSRF', async () => {
  await agents.shop.post('/commerce/orders/' + first + '/assign').expect(403);
  await post('client', '/commerce/orders/' + first + '/assign').expect(403);
  await post('foreign', '/commerce/orders/' + first + '/assign').expect(404);
  const results = await Promise.all([
    post('shop', '/commerce/orders/' + first + '/assign?status=pending'),
    post('foreign', '/commerce/orders/' + second + '/assign?status=pending'),
  ]);
  assert.deepEqual(results.map((response) => response.status).sort(), [303, 409]);
  assert.match(
    results.find((response) => response.status === 409)?.text ?? '',
    /No hay delivery disponible/,
  );
  const busy = await Order.findOne({ status: ORDER_STATUS.IN_PROGRESS }).lean().exec();
  assert.ok(busy?.deliveryId);
  assert.equal(String(busy.deliveryId), ids.rider);
  assert.ok(busy.assignedAt);
  assert.equal(await Order.countDocuments({ status: ORDER_STATUS.IN_PROGRESS }), 1);
  assert.equal(await Order.countDocuments({ status: ORDER_STATUS.PENDING }), 1);
  const winner = String(busy.commerceId) === ids.shop ? 'shop' : 'foreign';
  const loser = winner === 'shop' ? 'foreign' : 'shop';
  const path = '/commerce/orders/' + busy._id;
  const redirect = results.find((response) => response.status === 303);
  assert.equal(redirect?.headers.location, path + '?status=pending');
  const confirmation = await agents[winner].get(path).expect(200);
  assert.match(confirmation.text, /Delivery asignado correctamente/);
  assert.doesNotMatch(confirmation.text, /Asignar delivery|Dirección privada de entrega/);
  assert.doesNotMatch(
    (await agents[winner].get(path).expect(200)).text,
    /Delivery asignado correctamente/,
  );
  const rejected = results.find((response) => response.status === 409);
  const html = (rejected?.text ?? '').replaceAll('&#x3D;', '=').replaceAll('&amp;', '&');
  assert.ok(html.includes('/commerce?status=pending'));
  assert.match(html, /Asignar delivery/);
  await agents[loser].get(path).expect(404);
  await post(winner, path + '/assign?status=pending').expect(409);
  await assert.rejects(
    Order.create({
      ...orderData(ids.shop),
      status: ORDER_STATUS.IN_PROGRESS,
      deliveryId: ids.rider,
    }),
    { code: 11000 },
  );
});

test('solo el delivery asignado consulta y completa; la dirección deja de proyectarse', async () => {
  const busy = await Order.findOne({ status: ORDER_STATUS.IN_PROGRESS }).lean().exec();
  const pending = await Order.findOne({ status: ORDER_STATUS.PENDING }).lean().exec();
  assert.ok(busy && pending);
  const path = '/delivery/orders/' + busy._id;
  assert.match(
    (await agents.rider.get('/delivery').expect(200)).text,
    new RegExp(String(busy._id)),
  );
  await agents.rider.get('/delivery/orders/' + pending._id).expect(404);
  const pendingPath = '/delivery/orders/' + pending._id;
  await agents.rider.get(pendingPath + '/complete').expect(404);
  await agents.client.get(path + '/complete').expect(403);
  await post('rider', '/delivery/orders/' + pending._id + '/complete').expect(404);
  await agents.client.get(path).expect(403);
  const detail = await agents.rider.get(path).expect(200);
  assert.match(detail.text, /Dirección privada de entrega/);
  assert.match(detail.text, /Completar pedido/);
  const review = await agents.rider.get(path + '/complete').expect(200);
  assert.match(review.text, /Confirmar entrega/);
  assert.doesNotMatch(review.text, /Dirección privada de entrega/);
  const reviewed = await Order.findById(busy._id);
  assert.equal(reviewed?.status, ORDER_STATUS.IN_PROGRESS);
  const history = await Order.insertMany(
    Array.from({ length: 25 }, (_, index) => ({
      ...orderData(ids.shop),
      commerceName: 'Histórico QA ' + index,
      deliveryId: ids.rider,
      status: ORDER_STATUS.COMPLETED,
      createdAt: new Date(Date.now() + 1000 + index),
    })),
  );
  try {
    const page = await agents.rider.get('/delivery').expect(200);
    assert.match(page.text, /Tienes una entrega en proceso/);
    assert.doesNotMatch(page.text, /Dirección privada de entrega/);
    const last = history[1];
    const cursor = last.createdAt.toISOString() + '~' + String(last._id);
    const secondPage = await agents.rider.get('/delivery').query({ cursor }).expect(200);
    assert.match(secondPage.text, /Tienes una entrega en proceso/);
    assert.match(secondPage.text, new RegExp(String(busy._id)));
    assert.match(secondPage.text, /Histórico QA 0/);
    assert.doesNotMatch(secondPage.text, /Histórico QA 24/);
  } finally {
    const historicalIds = history.map((row) => row._id);
    await Order.deleteMany({ _id: { $in: historicalIds } });
  }
  const photo = await agents.rider.get(path + '/products/' + productId + '/image').expect(200);
  assert.equal(Buffer.compare(photo.body, image), 0);
  await agents.rider.post(path + '/complete').expect(403);
  await agents.admin
    .post('/admin/deliveries/' + ids.rider + '/state')
    .type('form')
    .send({ _csrf: tokens.admin, active: 'false' })
    .expect(409);
  assert.equal((await User.findById(ids.rider))?.active, true);
  await assert.rejects(
    AdminService.setActive(ids.admin, USER_ROLE.COMMERCE, String(pending.commerceId), false),
    /pedidos pendientes/,
  );
  const complete = await Promise.all([
    post('rider', path + '/complete'),
    post('rider', path + '/complete'),
  ]);
  assert.deepEqual(
    complete.map((response) => response.status),
    [303, 303],
  );
  const completed = await Order.findById(busy._id).select('+address').exec();
  assert.equal(completed?.status, ORDER_STATUS.COMPLETED);
  assert.ok(completed?.completedAt);
  assert.equal(completed?.address.description, 'Dirección privada de entrega');
  const historical = await agents.rider.get(path).expect(200);
  assert.doesNotMatch(historical.text, /Dirección privada de entrega|Completar pedido/);
  assert.match(historical.text, /Completado/);
  assert.match(historical.text, /Entrega confirmada correctamente/);
  const completedReview = await agents.rider.get(path + '/complete').expect(303);
  assert.equal(completedReview.headers.location, path);
  const refreshed = await agents.rider.get(path).expect(200);
  assert.doesNotMatch(refreshed.text, /Entrega confirmada correctamente/);
  assert.equal(
    await FulfillmentService.assign(String(pending.commerceId), String(pending._id)),
    'success',
  );
  assert.equal(String((await Order.findById(pending._id))?.deliveryId), ids.rider);
  assert.equal(
    await FulfillmentService.assign(String(pending.commerceId), String(pending._id)),
    'invalid_state',
  );
});

test('el perfil del delivery comparte validación y conserva campos protegidos', async () => {
  const profile = await agents.rider.get('/delivery/profile').expect(200);
  assert.match(profile.text, /Foto de perfil/);
  await agents.client.get('/delivery/profile').expect(403);
  const fields = { name: 'Repartidor QA', lastName: 'Apellido QA', phone: '8095550123' };
  const invalid = agents.rider
    .post('/delivery/profile')
    .field('_csrf', tokens.rider)
    .field('name', fields.name)
    .field('lastName', '')
    .field('phone', fields.phone);
  await invalid.expect(422);
  const save = agents.rider.post('/delivery/profile').field('_csrf', tokens.rider);
  for (const [key, value] of Object.entries({
    ...fields,
    role: 'Admin',
    email: 'changed@example.test',
    active: 'false',
  }))
    save.field(key, value);
  await save.expect(303);
  const user = await User.findById(ids.rider).select('+image').exec();
  assert.ok(user?.image);
  assert.equal(user.name, fields.name);
  assert.equal(user.role, USER_ROLE.DELIVERY);
  assert.equal(user.email, 'rider@example.test');
  assert.equal(user.active, true);
  assert.equal(Buffer.compare(user.image, image), 0);
});

test('la inactivación concurrente no deja un pedido asignado a un delivery inactivo', async () => {
  const busy = await Order.findOne({ status: ORDER_STATUS.IN_PROGRESS }).lean().exec();
  assert.ok(busy);
  await FulfillmentService.complete(ids.rider, String(busy._id));
  const fresh = await Order.create(orderData(ids.shop));
  const results = await Promise.allSettled([
    FulfillmentService.assign(ids.shop, String(fresh._id)),
    AdminService.setActive(ids.admin, USER_ROLE.DELIVERY, ids.rider, false),
  ]);
  const rider = await User.findById(ids.rider);
  const order = await Order.findById(fresh._id);
  assert.ok(rider && order);
  if (rider.active) {
    assert.equal(order.status, ORDER_STATUS.IN_PROGRESS);
    assert.equal(results[1].status, 'rejected');
  } else {
    assert.equal(order.status, ORDER_STATUS.PENDING);
    assert.deepEqual(results[0], { status: 'fulfilled', value: 'unavailable' });
  }
});
