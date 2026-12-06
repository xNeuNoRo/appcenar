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
import { Product } from '../../src/modules/commerce/product.model.js';
import { Category } from '../../src/modules/commerce/category.model.js';
import { AdminMetricsService } from '../../src/modules/admin/admin-metrics.service.js';
import { AdminService } from '../../src/modules/admin/admin.service.js';
import { directoryFilters } from '../../src/modules/admin/directory.query.js';

const config = loadEnvironment();
const dbName = 'appcenar_qa_metrics_' + randomUUID().replaceAll('-', '');
const password = 'Admin-Metrics-Testing-2026!';
/** @type {Record<string, mongoose.Types.ObjectId>} */
const ids = {};
/** @type {ReturnType<typeof createApp>} */
let app;
/** @type {Buffer} */
let image;

/** @param {string} name */
async function login(name) {
  const agent = request.agent(app);
  const page = await agent.get('/').expect(200);
  const token = /name="_csrf" value="([a-f0-9]{64})"/.exec(page.text);
  assert.ok(token);
  await agent
    .post('/login')
    .type('form')
    .send({ identifier: name, password, _csrf: token[1] })
    .expect(303);
  return agent;
}

/** @param {string} client @param {string} commerce @param {import('../../src/modules/orders/order.constants.js').OrderStatus} status @param {string} date @param {string} [delivery] */
async function seedOrder(client, commerce, status, date, delivery) {
  await Order.create({
    clientId: ids[client],
    commerceId: ids[commerce],
    commerceName: commerce,
    ...(delivery ? { deliveryId: ids[delivery] } : {}),
    address: { addressId: new mongoose.Types.ObjectId(), name: 'Casa', description: 'Privada QA' },
    lines: [
      { productId: new mongoose.Types.ObjectId(), name: 'Producto QA', priceCents: 100, image },
    ],
    itemCount: 1,
    subtotalCents: 100,
    itbisBasisPoints: 1800,
    itbisAmountCents: 18,
    totalCents: 118,
    status,
    createdAt: new Date(date),
  });
}

beforeAll(async () => {
  assert.equal(config.environment, 'qa');
  // Los indicadores globales requieren datos aislados de las demás suites.
  mongoose.set('bufferCommands', false);
  await mongoose.connect(config.mongodbUri, { dbName, serverSelectionTimeoutMS: 5000 });
  await Promise.all([User.init(), Order.init(), Category.init(), Product.init()]);
  image = await sharp({
    create: { width: 24, height: 24, channels: 3, background: '#20543d' },
  })
    .webp()
    .toBuffer();
  const passwordHash = await hashPassword(password);
  for (const { name, role, active } of [
    { name: 'client-a', role: USER_ROLE.CLIENT, active: true },
    { name: 'client-b', role: USER_ROLE.CLIENT, active: false },
    { name: 'client-zero', role: USER_ROLE.CLIENT, active: true },
    { name: 'shop-a', role: USER_ROLE.COMMERCE, active: true },
    { name: 'shop-b', role: USER_ROLE.COMMERCE, active: false },
    { name: 'rider-a', role: USER_ROLE.DELIVERY, active: true },
    { name: 'rider-b', role: USER_ROLE.DELIVERY, active: false },
    { name: 'rider-zero', role: USER_ROLE.DELIVERY, active: true },
    { name: 'admin', role: USER_ROLE.ADMIN, active: true },
  ]) {
    const user = await User.create({
      name,
      username: name,
      email: name + '@example.test',
      role,
      active,
      passwordHash,
      image,
      phone: '8095550100',
      openingTime: '08:00',
      closingTime: '22:00',
    });
    ids[name] = user._id;
  }
  for (const shop of ['shop-a', 'shop-b']) {
    const category = await Category.create({
      commerceId: ids[shop],
      name: 'Platos',
      description: 'QA',
    });
    await Product.create({
      commerceId: ids[shop],
      categoryId: category._id,
      name: 'Producto QA',
      description: 'QA',
      priceCents: 100,
      image,
    });
  }
  await seedOrder('client-a', 'shop-a', ORDER_STATUS.PENDING, '2026-12-05T03:59:59.999Z');
  await seedOrder(
    'client-a',
    'shop-a',
    ORDER_STATUS.IN_PROGRESS,
    '2026-12-05T04:00:00.000Z',
    'rider-a',
  );
  await seedOrder(
    'client-a',
    'shop-b',
    ORDER_STATUS.COMPLETED,
    '2026-12-06T03:59:59.999Z',
    'rider-a',
  );
  await seedOrder(
    'client-b',
    'shop-a',
    ORDER_STATUS.COMPLETED,
    '2026-12-06T04:00:00.000Z',
    'rider-b',
  );
  await seedOrder('client-b', 'shop-b', ORDER_STATUS.PENDING, '2026-12-06T12:00:00.000Z');
  app = createApp({
    config,
    logger: createLogger(config),
    sessionStore: createSessionStore(mongoose.connection),
    isReady: async () => true,
  });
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

test('dashboard cuenta todos los estados y aplica los límites del día dominicano', async () => {
  const metrics = await AdminMetricsService.dashboard(new Date('2026-12-06T03:00:00.000Z'));
  assert.deepEqual(metrics, {
    date: '2026-12-05',
    orders: 5,
    today: 2,
    products: 2,
    commerces: { active: 1, inactive: 1 },
    clients: { active: 2, inactive: 1 },
    deliveries: { active: 2, inactive: 1 },
  });
  const next = await AdminMetricsService.dashboard(new Date('2026-12-06T04:00:00.000Z'));
  assert.equal(next.date, '2026-12-06');
  assert.equal(next.today, 2);
});

test('directorios cuentan pedidos propios y solo entregas completadas del delivery', async () => {
  for (const { role, expected } of [
    { role: USER_ROLE.CLIENT, expected: { 'client-a': 3, 'client-b': 2, 'client-zero': 0 } },
    { role: USER_ROLE.COMMERCE, expected: { 'shop-a': 3, 'shop-b': 2 } },
    { role: USER_ROLE.DELIVERY, expected: { 'rider-a': 1, 'rider-b': 1, 'rider-zero': 0 } },
  ]) {
    const { rows } = await AdminService.list(role, undefined);
    assert.deepEqual(
      Object.fromEntries(rows.map((row) => [row.username, row.orderCount])),
      expected,
    );
  }
  const empty = await AdminMetricsService.countsForDirectory(USER_ROLE.CLIENT, []);
  assert.equal(empty.size, 0);
});

test('dashboard y directorios renderizan datos reales y exigen rol administrador', async () => {
  const admin = await login('admin');
  const page = await admin.get('/admin').expect(200);
  assert.match(page.text, /data-metric="orders">5<\/p>/);
  assert.match(page.text, /data-metric="products">2<\/p>/);
  assert.match(page.text, /data-metric="deliveries-inactive">1<\/dd>/);
  assert.match(page.text, /href="\/admin\/deliveries\?state=inactive"/);
  const filtered = await admin.get('/admin/clients').query({ state: 'inactive' }).expect(200);
  assert.match(filtered.text, /client-b@example.test/);
  assert.doesNotMatch(filtered.text, /client-a@example.test|shop-b@example.test/);
  const literal = await admin.get('/admin/clients').query({ q: '.*' }).expect(200);
  assert.match(literal.text, /No hay cuentas en este listado/);
  const email = await admin.get('/admin/commerces').query({ q: 'SHOP-A@EXAMPLE.TEST' }).expect(200);
  assert.match(email.text, /shop-a@example.test/);
  assert.doesNotMatch(email.text, /shop-b@example.test/);
  const delivery = await admin.get('/admin/deliveries').expect(200);
  assert.match(delivery.text, /Entregados/);
  assert.match(delivery.text, /data-order-count>0<\/td>/);
  assert.match(delivery.text, /data-order-count>1<\/td>/);
  assert.doesNotMatch(delivery.text, /Privada QA|passwordHash/);
  await request(app).get('/admin').expect(303);
  const client = await login('client-a');
  for (const path of ['/admin', '/admin/clients', '/admin/commerces', '/admin/deliveries']) {
    await client.get(path).expect(403);
  }
});

test('los conteos se mantienen al paginar sin perder cuentas ni duplicar resultados', async () => {
  const passwordHash = await hashPassword(password);
  await User.insertMany(
    Array.from({ length: 32 }, (_, index) => ({
      name: 'Cliente adicional',
      username: 'extra-' + index,
      email: 'extra-' + index + '@example.test',
      role: USER_ROLE.CLIENT,
      active: true,
      passwordHash,
    })),
  );
  const first = await AdminService.list(USER_ROLE.CLIENT, undefined);
  assert.equal(first.rows.length, 30);
  assert.ok(first.nextCursor);
  const second = await AdminService.list(USER_ROLE.CLIENT, first.nextCursor);
  const rows = [...first.rows, ...second.rows];
  assert.equal(rows.length, 35);
  assert.equal(new Set(rows.map((row) => String(row._id))).size, 35);
  assert.equal(
    rows.reduce((sum, row) => sum + row.orderCount, 0),
    5,
  );
  assert.equal(second.nextCursor, null);
  const filters = directoryFilters({ q: 'Cliente adicional', state: 'active' });
  const filteredFirst = await AdminService.list(USER_ROLE.CLIENT, undefined, filters);
  assert.equal(filteredFirst.rows.length, 30);
  assert.ok(filteredFirst.nextCursor);
  const filteredSecond = await AdminService.list(
    USER_ROLE.CLIENT,
    filteredFirst.nextCursor,
    filters,
  );
  const filteredRows = [...filteredFirst.rows, ...filteredSecond.rows];
  assert.equal(filteredRows.length, 32);
  assert.equal(new Set(filteredRows.map((row) => String(row._id))).size, 32);
  assert.ok(filteredRows.every((row) => row.active && row.name === 'Cliente adicional'));
  assert.equal(filteredSecond.nextCursor, null);
});
