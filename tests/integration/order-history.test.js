import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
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
import { Order, ORDER_STATUS } from '../../src/modules/orders/order.model.js';
import { OrderHistoryService } from '../../src/modules/orders/order-history.service.js';
import {
  parseOrderHistoryQuery,
  ORDER_PAGE_SIZE,
} from '../../src/modules/orders/order-history.query.js';

const config = loadEnvironment();
const suffix = randomUUID().slice(0, 12);
const password = 'History-QA-2026!';
/** @type {ReturnType<typeof createApp>} */
let app;
/** @type {Record<string, string>} */
const ids = {};
/** @type {Record<string, ReturnType<typeof request.agent>>} */
const agents = {};
/** @type {Buffer} */
let image;
const productId = new mongoose.Types.ObjectId();
/** @type {string} */
let ownOrder;
/** @type {string} */
let otherOrder;
/** @type {string} */
let outsideOrder;

/** @param {string} label */
async function login(label) {
  const agent = request.agent(app);
  const page = await agent.get('/').expect(200);
  const csrf = /name="_csrf" value="([a-f0-9]{64})"/.exec(page.text);
  assert.ok(csrf);
  await agent
    .post('/login')
    .type('form')
    .send({ identifier: label + '-' + suffix, password, _csrf: csrf[1] })
    .expect(303);
  return agent;
}

/** @param {string} clientId @param {string} commerceId @param {string} commerceName @param {import('../../src/modules/orders/order.constants.js').OrderStatus} status @param {string} date */
async function createOrder(clientId, commerceId, commerceName, status, date) {
  const order = await Order.create({
    clientId,
    commerceId,
    commerceName,
    commerceLogo: image,
    address: {
      addressId: new mongoose.Types.ObjectId(),
      name: 'Privada',
      description: 'Dirección confidencial QA',
    },
    lines: [{ productId, name: 'Producto histórico QA', priceCents: 10000, image }],
    itemCount: 1,
    subtotalCents: 10000,
    itbisBasisPoints: 1800,
    itbisAmountCents: 1800,
    totalCents: 11800,
    status,
    createdAt: new Date(date),
  });
  return String(order._id);
}

beforeAll(async () => {
  assert.equal(config.environment, 'qa');
  const connection = await connectDatabase(config);
  await Promise.all([User.init(), Order.init()]);
  image = await sharp({ create: { width: 32, height: 32, channels: 3, background: '#20543d' } })
    .webp()
    .toBuffer();
  const passwordHash = await hashPassword(password);
  for (const { label, role } of [
    { label: 'client', role: USER_ROLE.CLIENT },
    { label: 'other', role: USER_ROLE.CLIENT },
    { label: 'shop', role: USER_ROLE.COMMERCE },
    { label: 'foreign', role: USER_ROLE.COMMERCE },
    { label: 'delivery', role: USER_ROLE.DELIVERY },
  ]) {
    const username = label + '-' + suffix;
    const user = await User.create({
      username,
      email: username + '@example.test',
      name: label,
      role,
      active: true,
      passwordHash,
      image,
    });
    ids[label] = String(user._id);
  }
  ownOrder = await createOrder(
    ids.client,
    ids.shop,
    'Comercio histórico QA',
    ORDER_STATUS.PENDING,
    '2026-12-05T04:00:00.000Z',
  );
  otherOrder = await createOrder(
    ids.other,
    ids.shop,
    'Segundo pedido QA',
    ORDER_STATUS.IN_PROGRESS,
    '2026-12-06T03:59:59.999Z',
  );
  outsideOrder = await createOrder(
    ids.client,
    ids.foreign,
    'Comercio ajeno QA',
    ORDER_STATUS.COMPLETED,
    '2026-12-06T04:00:00.000Z',
  );
  await createOrder(
    ids.other,
    ids.shop,
    'Día siguiente QA',
    ORDER_STATUS.PENDING,
    '2026-12-06T04:00:00.000Z',
  );
  app = createApp({
    config,
    logger: createLogger(config),
    sessionStore: createSessionStore(connection),
    isReady: async () => true,
  });
  for (const label of Object.keys(ids)) agents[label] = await login(label);
}, 20_000);

afterAll(async () => {
  try {
    if (User.db.readyState === 1) {
      await Order.deleteMany({ clientId: { $in: Object.values(ids) } });
      await User.deleteMany({ _id: { $in: Object.values(ids) } });
    }
  } finally {
    await disconnectDatabase();
  }
});

test('historial del cliente muestra únicamente sus pedidos y sus datos históricos', async () => {
  const list = await agents.client.get('/client/orders').expect(200);
  assert.match(list.text, /Comercio histórico QA/);
  assert.match(list.text, /Comercio ajeno QA/);
  assert.doesNotMatch(list.text, /Segundo pedido QA|Dirección confidencial QA/);
  assert.ok(list.text.indexOf(outsideOrder) < list.text.indexOf(ownOrder));
  const path = '/client/orders/' + ownOrder;
  const detail = await agents.client.get(path).expect(200);
  assert.match(detail.text, /Producto histórico QA/);
  assert.match(detail.text, /118\.00/);
  assert.doesNotMatch(detail.text, /Dirección confidencial QA|Asignar delivery/);
  const logo = await agents.client
    .get(path + '/logo')
    .expect(200)
    .expect('Content-Type', /image\/webp/);
  assert.equal(Buffer.compare(logo.body, image), 0);
  const product = await agents.client.get(path + '/products/' + productId + '/image').expect(200);
  assert.equal(Buffer.compare(product.body, image), 0);
  await agents.client
    .get(path + '/products/' + new mongoose.Types.ObjectId() + '/image')
    .expect(404);
});

test('cliente filtra sus pedidos y conserva contexto del detalle', async () => {
  const filters = { status: 'pending', date: '2026-12-05' };
  const list = await agents.client.get('/client/orders').query(filters).expect(200);
  assert.match(list.text, /Comercio histórico QA/);
  assert.doesNotMatch(list.text, /Comercio ajeno QA|Segundo pedido QA/);
  const detail = await agents.client
    .get('/client/orders/' + ownOrder)
    .query(filters)
    .expect(200);
  const html = detail.text.replaceAll('&#x3D;', '=').replaceAll('&amp;', '&');
  assert.ok(html.includes('/client/orders?status=pending&date=2026-12-05'));
  assert.match(html, /aria-current="step"/);
  assert.match(html, /Aún no alcanzado/);
  await agents.client.get('/client/orders').query({ status: 'cancelled' }).expect(400);
  await agents.client.get('/client/orders').query({ date: '2026-02-30' }).expect(400);
});

test('comercio filtra por estado y día civil, sin pedidos de otros comercios', async () => {
  const list = await agents.shop.get('/commerce').expect(200);
  assert.match(list.text, /Segundo pedido QA/);
  assert.doesNotMatch(list.text, /Comercio ajeno QA/);
  const day = await agents.shop.get('/commerce').query({ date: '2026-12-05' }).expect(200);
  const counts = await OrderHistoryService.commerceCounts(
    ids.shop,
    parseOrderHistoryQuery({ date: '2026-12-05', status: 'pending' }),
  );
  assert.deepEqual(
    counts.map(({ value, count }) => ({ value, count })),
    [
      { value: 'pending', count: 1 },
      { value: 'in_progress', count: 1 },
      { value: 'completed', count: 0 },
    ],
  );
  assert.match(day.text, /Comercio histórico QA|Segundo pedido QA/);
  assert.doesNotMatch(day.text, /Día siguiente QA/);
  const filtered = await agents.shop
    .get('/commerce')
    .query({ date: '2026-12-05', status: 'in_progress' })
    .expect(200);
  assert.match(filtered.text, /Segundo pedido QA/);
  assert.doesNotMatch(filtered.text, /Comercio histórico QA|Día siguiente QA/);
  await agents.shop.get('/commerce').query({ date: '2026-02-30' }).expect(400);
  await agents.shop.get('/commerce').query({ status: 'cancelled' }).expect(400);
  const detail = await agents.shop.get('/commerce/orders/' + ownOrder).expect(200);
  assert.match(detail.text, /Asignar delivery/);
  const contextual = await agents.shop
    .get('/commerce/orders/' + ownOrder)
    .query({ status: 'pending', date: '2026-12-05' })
    .expect(200);
  const html = contextual.text.replaceAll('&#x3D;', '=').replaceAll('&amp;', '&');
  assert.ok(html.includes('/commerce?status=pending&date=2026-12-05'));
  assert.ok(html.includes('/assign?status=pending&date=2026-12-05'));
  assert.doesNotMatch(detail.text, /Dirección confidencial QA/);
});

test('protege detalles e imágenes de pedidos por propietario y rol', async () => {
  for (const suffix of ['', '/logo', '/products/' + productId + '/image']) {
    await agents.other.get('/client/orders/' + ownOrder + suffix).expect(404);
    await agents.foreign.get('/commerce/orders/' + ownOrder + suffix).expect(404);
    await agents.shop.get('/client/orders/' + ownOrder + suffix).expect(403);
    await agents.client.get('/commerce/orders/' + ownOrder + suffix).expect(403);
    await agents.delivery.get('/commerce/orders/' + ownOrder + suffix).expect(403);
    await request(app)
      .get('/client/orders/' + ownOrder + suffix)
      .expect(303);
  }
  await agents.client.get('/client/orders/invalid').expect(404);
  await agents.client.get('/client/orders/' + otherOrder).expect(404);
  await agents.client.get('/client/orders').query({ cursor: 'bad' }).expect(400);
});

test('pagina sin duplicados ni pérdidas cuando todos los pedidos comparten fecha', async () => {
  const date = '2026-12-08T12:00:00.000Z';
  const expected = [];
  for (let i = 0; i < ORDER_PAGE_SIZE + 3; i++) {
    expected.push(
      await createOrder(ids.client, ids.shop, 'Paginación QA', ORDER_STATUS.COMPLETED, date),
    );
  }
  const first = await OrderHistoryService.list(
    'commerce',
    ids.shop,
    parseOrderHistoryQuery({ date: '2026-12-08', status: 'completed' }),
  );
  assert.equal(first.rows.length, ORDER_PAGE_SIZE);
  assert.ok(first.nextUrl);
  const url = new URL(first.nextUrl, 'http://localhost');
  const second = await OrderHistoryService.list(
    'commerce',
    ids.shop,
    parseOrderHistoryQuery(Object.fromEntries(url.searchParams)),
  );
  const actual = [...first.rows, ...second.rows].map((row) => row.id);
  assert.deepEqual(actual, expected.sort().reverse());
  assert.equal(second.nextUrl, null);
  assert.equal(url.searchParams.get('date'), '2026-12-08');
  assert.equal(url.searchParams.get('status'), 'completed');
});
