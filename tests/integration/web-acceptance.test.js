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
import { CommerceType } from '../../src/modules/commerce-types/commerce-type.model.js';
import { Category } from '../../src/modules/commerce/category.model.js';
import { Product } from '../../src/modules/commerce/product.model.js';
import { Address } from '../../src/modules/client/address.model.js';
import { Favorite } from '../../src/modules/client/favorite.model.js';
import { Cart } from '../../src/modules/orders/cart.model.js';
import { Order, ORDER_STATUS } from '../../src/modules/orders/order.model.js';
import { Settings } from '../../src/modules/settings/settings.model.js';

const config = loadEnvironment();
const dbName = 'appcenar_qa_acceptance_' + randomUUID().replaceAll('-', '');
const password = 'Acceptance-QA-2026!';
/** @type {ReturnType<typeof createApp>} */
let app;
/** @type {Buffer} */
let image;
/** @type {Record<string, string>} */
const ids = {};

/** @param {string} html @param {string} field */
function hidden(html, field) {
  const match = new RegExp('name="' + field + '" value="([^"]+)"').exec(html);
  assert.ok(match, 'Campo ausente: ' + field);
  return match[1];
}

/** @param {string} username @param {string} home */
async function login(username, home) {
  const agent = request.agent(app);
  const loginPage = await agent.get('/').expect(200);
  await agent
    .post('/login')
    .type('form')
    .send({ identifier: username, password, _csrf: hidden(loginPage.text, '_csrf') })
    .expect(303)
    .expect('Location', home);
  await agent.get('/').expect(303).expect('Location', home);
  const page = await agent.get(home).expect(200);
  return { agent, token: hidden(page.text, '_csrf') };
}

/** @typedef {Awaited<ReturnType<typeof login>>} Actor */

/** @param {Actor} actor @param {string} path @param {Record<string, string>} fields */
function post(actor, path, fields) {
  return actor.agent
    .post(path)
    .type('form')
    .send({ _csrf: actor.token, ...fields });
}

/** @param {Actor} client @param {string} path */
async function checkoutFields(client, path) {
  const page = await client.agent.get(path).expect(200);
  return {
    cartId: hidden(page.text, 'cartId'),
    quote: hidden(page.text, 'quote'),
  };
}

beforeAll(async () => {
  assert.equal(config.environment, 'qa');
  // Disponibilidad global e ITBIS se prueban sin interferir con otras suites.
  mongoose.set('bufferCommands', false);
  await mongoose.connect(config.mongodbUri, { dbName, serverSelectionTimeoutMS: 5000 });
  await Promise.all([
    User.init(),
    CommerceType.init(),
    Category.init(),
    Product.init(),
    Address.init(),
    Favorite.init(),
    Cart.init(),
    Order.init(),
    Settings.init(),
  ]);
  image = await sharp({ create: { width: 32, height: 32, channels: 3, background: '#20543d' } })
    .webp()
    .toBuffer();
  const passwordHash = await hashPassword(password);
  for (const { username, role } of [
    { username: 'admin', role: USER_ROLE.ADMIN },
    { username: 'client', role: USER_ROLE.CLIENT },
    { username: 'shop', role: USER_ROLE.COMMERCE },
    { username: 'rider', role: USER_ROLE.DELIVERY },
  ]) {
    const user = await User.create({
      username,
      name: username,
      lastName: 'QA',
      phone: '8095550100',
      email: username + '@example.test',
      role,
      active: true,
      passwordHash,
      image,
      openingTime: '08:00',
      closingTime: '22:00',
    });
    ids[username] = String(user._id);
  }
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

test('ciclo integral de pedido real entre administrador, comercio, cliente y delivery', async () => {
  const admin = await login('admin', '/admin');
  const shop = await login('shop', '/commerce');
  const client = await login('client', '/client');
  const rider = await login('rider', '/delivery');

  await admin.agent
    .post('/admin/commerce-types/new')
    .field('_csrf', admin.token)
    .field('name', 'Restaurante QA')
    .field('description', 'Comidas')
    .attach('icon', image, { filename: 'icon.webp', contentType: 'image/webp' })
    .expect(303);
  const type = await CommerceType.findOne({ name: 'Restaurante QA' });
  assert.ok(type);
  // La asociación de registro ya se prueba en registration.test.js.
  await User.updateOne({ _id: ids.shop }, { commerceType: type._id });
  await post(admin, '/admin/settings/edit', { itbis: '18' }).expect(303);

  await post(shop, '/commerce/categories/new', {
    name: 'Platos QA',
    description: 'Catálogo',
  }).expect(303);
  const category = await Category.findOne({ commerceId: ids.shop });
  assert.ok(category);
  await shop.agent
    .post('/commerce/products/new')
    .field('_csrf', shop.token)
    .field('name', 'Plato integral QA')
    .field('description', 'Descripción QA')
    .field('categoryId', String(category._id))
    .field('price', '100.00')
    .attach('image', image, { filename: 'product.webp', contentType: 'image/webp' })
    .expect(303);
  const product = await Product.findOne({ commerceId: ids.shop });
  assert.ok(product);

  const marketplace = '/client/types/' + type._id;
  assert.match((await client.agent.get(marketplace).expect(200)).text, /shop/);
  await post(client, marketplace + '/commerces/' + ids.shop + '/favorite', {}).expect(303);
  assert.equal(await Favorite.countDocuments({ clientId: ids.client }), 1);
  const catalog = '/client/commerces/' + ids.shop;
  assert.match((await client.agent.get(catalog).expect(200)).text, /Plato integral QA/);
  await post(client, catalog + '/cart/add', { productId: String(product._id) }).expect(303);
  const path = catalog + '/checkout';
  const noAddress = await client.agent.get(path).expect(200);
  assert.match(noAddress.text, /Debes crear una dirección/);
  assert.equal(await Order.countDocuments(), 0);
  await post(client, '/client/addresses/new', {
    name: 'Casa QA',
    description: 'Destino privado QA',
  }).expect(303);
  const address = await Address.findOne({ clientId: ids.client });
  assert.ok(address);
  const stale = await checkoutFields(client, path);
  await post(admin, '/admin/settings/edit', { itbis: '12.50' }).expect(303);
  await post(client, path, { ...stale, addressId: String(address._id) }).expect(409);
  assert.equal(await Order.countDocuments(), 0);
  const quote = await checkoutFields(client, path);
  assert.notEqual(quote.quote, stale.quote);
  await post(client, path, {
    ...quote,
    addressId: String(address._id),
    totalCents: '1',
    status: 'completed',
  })
    .expect(303)
    .expect('Location', '/client?placed=' + quote.cartId);
  const order = await Order.findById(quote.cartId).select('+address +lines');
  assert.ok(order);
  assert.equal(order.status, ORDER_STATUS.PENDING);
  assert.equal(order.subtotalCents, 10000);
  assert.equal(order.itbisBasisPoints, 1250);
  assert.equal(order.itbisAmountCents, 1250);
  assert.equal(order.totalCents, 11250);
  assert.equal(await Cart.countDocuments(), 0);
  const clientPath = '/client/orders/' + order._id;
  const shopPath = '/commerce/orders/' + order._id;
  const riderPath = '/delivery/orders/' + order._id;
  assert.match((await client.agent.get(clientPath).expect(200)).text, /Pendiente/);
  await rider.agent.get(riderPath).expect(404);
  await post(client, shopPath + '/assign', {}).expect(403);
  await post(shop, shopPath + '/assign', {}).expect(303);
  assert.match((await shop.agent.get(shopPath).expect(200)).text, /En proceso/);
  const delivery = await rider.agent.get(riderPath).expect(200);
  assert.match(delivery.text, /Destino privado QA/);
  assert.equal(delivery.headers['cache-control'], 'no-store');
  await post(rider, riderPath + '/complete', {}).expect(303);
  const finished = await rider.agent.get(riderPath).expect(200);
  assert.match(finished.text, /Completado/);
  assert.doesNotMatch(finished.text, /Destino privado QA|Completar pedido/);
  assert.match((await client.agent.get(clientPath).expect(200)).text, /Completado/);
  assert.equal((await Order.findById(order._id))?.status, ORDER_STATUS.COMPLETED);
  const dashboard = await admin.agent.get('/admin').expect(200);
  assert.match(dashboard.text, /data-metric="orders">1<\/p>/);
  assert.match(dashboard.text, /data-metric="products">1<\/p>/);
  for (const directory of ['clients', 'commerces', 'deliveries']) {
    const page = await admin.agent.get('/admin/' + directory).expect(200);
    assert.match(page.text, /data-order-count>1<\/td>/);
  }

  const remove = '/admin/commerce-types/' + type._id + '/delete';
  await admin.agent.get(remove).expect(200);
  await post(admin, remove, { confirm: 'true' }).expect(303);
  assert.equal(await User.exists({ _id: ids.shop }), null);
  assert.equal(await Product.countDocuments(), 0);
  assert.equal(await Favorite.countDocuments(), 0);
  await shop.agent.get('/commerce').expect(303).expect('Location', '/');
  const history = await client.agent.get(clientPath).expect(200);
  assert.match(history.text, /Plato integral QA/);
  assert.match(history.text, /112\.50/);
  await client.agent.get(clientPath + '/products/' + product._id + '/image').expect(200);
  for (const actor of [admin, client, rider]) {
    await post(actor, '/logout', {}).expect(303).expect('Location', '/');
    await actor.agent.get('/admin').expect(303).expect('Location', '/');
  }
}, 30_000);
