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
import { Product } from '../../src/modules/commerce/product.model.js';
import { Category } from '../../src/modules/commerce/category.model.js';
import { CommerceType } from '../../src/modules/commerce-types/commerce-type.model.js';
import { CommerceTypeService } from '../../src/modules/commerce-types/commerce-type.service.js';
import { Cart } from '../../src/modules/orders/cart.model.js';
import { Order, ORDER_STATUS } from '../../src/modules/orders/order.model.js';
import { OrderService } from '../../src/modules/orders/order.service.js';
import { Settings } from '../../src/modules/settings/settings.model.js';

const config = loadEnvironment();
const suffix = randomUUID().slice(0, 12);
const password = 'Checkout-QA-2026!';
/** @type {ReturnType<typeof createApp>} */
let app;
/** @type {ReturnType<typeof request.agent>} */
let client;
/** @type {string} */
let clientId;
/** @type {string} */
let otherId;
/** @type {string} */
let shopId;
/** @type {string} */
let otherShopId;
/** @type {string} */
let productId;
/** @type {string} */
let secondProductId;
/** @type {string} */
let foreignProductId;
/** @type {string} */
let addressId;
/** @type {string} */
let foreignAddressId;
/** @type {string} */
let typeId;
/** @type {string} */
let token;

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
    .send({ identifier: label + '-' + suffix, password, _csrf: csrf(page.text) })
    .expect(303);
  return agent;
}
/** @param {string} path @param {Record<string, string>} fields */
function post(path, fields) {
  return client
    .post('/client/commerces/' + shopId + path)
    .type('form')
    .send({ _csrf: token, ...fields });
}

beforeAll(async () => {
  assert.equal(config.environment, 'qa');
  const connection = await connectDatabase(config);
  await Promise.all([
    User.init(),
    Address.init(),
    Product.init(),
    Category.init(),
    CommerceType.init(),
    Cart.init(),
    Order.init(),
    Settings.init(),
  ]);
  const image = await sharp({
    create: { width: 32, height: 32, channels: 3, background: '#20543d' },
  })
    .webp()
    .toBuffer();
  const type = await CommerceType.create({
    name: 'Pedidos ' + suffix,
    description: 'QA',
    icon: image,
  });
  typeId = String(type._id);
  const passwordHash = await hashPassword(password);
  for (const { label, role } of [
    { label: 'client', role: USER_ROLE.CLIENT },
    { label: 'other', role: USER_ROLE.CLIENT },
    { label: 'shop', role: USER_ROLE.COMMERCE },
    { label: 'foreign', role: USER_ROLE.COMMERCE },
  ]) {
    const username = label + '-' + suffix;
    const user = await User.create({
      username,
      email: username + '@example.test',
      name: label,
      role,
      active: true,
      passwordHash,
      ...(role === USER_ROLE.COMMERCE ? { commerceType: typeId, image } : {}),
    });
    if (label === 'client') clientId = String(user._id);
    else if (label === 'other') otherId = String(user._id);
    else if (label === 'shop') shopId = String(user._id);
    else otherShopId = String(user._id);
  }
  const category = await Category.create({ commerceId: shopId, name: 'Platos', description: 'QA' });
  const foreignCategory = await Category.create({
    commerceId: otherShopId,
    name: 'Otro',
    description: 'QA',
  });
  const product = await Product.create({
    commerceId: shopId,
    categoryId: category._id,
    name: 'Plato QA',
    description: 'QA',
    priceCents: 10000,
    image,
  });
  const second = await Product.create({
    commerceId: shopId,
    categoryId: category._id,
    name: 'Bebida QA',
    description: 'QA',
    priceCents: 5050,
    image,
  });
  const foreign = await Product.create({
    commerceId: otherShopId,
    categoryId: foreignCategory._id,
    name: 'Otro plato',
    description: 'QA',
    priceCents: 100,
    image,
  });
  productId = String(product._id);
  secondProductId = String(second._id);
  foreignProductId = String(foreign._id);
  addressId = String(
    (await Address.create({ clientId, name: 'Casa QA', description: 'Calle QA' }))._id,
  );
  foreignAddressId = String(
    (await Address.create({ clientId: otherId, name: 'Ajena', description: 'Privada' }))._id,
  );
  app = createApp({
    config,
    logger: createLogger(config),
    sessionStore: createSessionStore(connection),
    isReady: async () => true,
  });
  client = await login('client');
  token = csrf((await client.get('/client').expect(200)).text);
}, 20_000);

afterAll(async () => {
  try {
    if (User.db.readyState === 1) {
      await Order.deleteMany({ clientId });
      await Cart.deleteMany({ clientId });
      await Address.deleteMany({ clientId: { $in: [clientId, otherId].filter(Boolean) } });
      await Product.deleteMany({ commerceId: { $in: [shopId, otherShopId].filter(Boolean) } });
      await Category.deleteMany({ commerceId: { $in: [shopId, otherShopId].filter(Boolean) } });
      await User.deleteMany({ username: { $regex: suffix + '$' } });
      if (typeId) await CommerceType.deleteOne({ _id: typeId });
    }
  } finally {
    await disconnectDatabase();
  }
});

test('carrito único por cliente y comercio, con adición idempotente y retiro', async () => {
  await post('/cart/add', { productId: foreignProductId }).expect(409);
  await Promise.all([
    OrderService.add(clientId, shopId, productId),
    OrderService.add(clientId, shopId, productId),
  ]);
  await post('/cart/add', { productId: secondProductId }).expect(303);
  const cart = await Cart.findOne({ clientId }).exec();
  assert.ok(cart);
  assert.equal(cart.productIds.length, 2);
  await assert.rejects(
    OrderService.add(clientId, otherShopId, foreignProductId),
    /Vacía el carrito/,
  );
  const html = await client.get('/client/commerces/' + shopId).expect(200);
  assert.match(html.text, /Agregado al carrito/);
  assert.match(html.text, /150\.50/);
  await post('/cart/remove', { productId: secondProductId }).expect(303);
  assert.equal((await Cart.findOne({ clientId }))?.productIds.length, 1);
});

test('vaciar exige el carrito esperado y no elimina uno nuevo ni ajeno', async () => {
  const previous = await Cart.findOne({ clientId }).exec();
  assert.ok(previous);
  const previousId = String(previous._id);
  await post('/cart/clear', {}).expect(409);
  await post('/cart/clear', { cartId: previousId }).expect(303);
  await OrderService.add(clientId, otherShopId, foreignProductId);
  const replacement = await Cart.findOne({ clientId }).exec();
  assert.ok(replacement);
  await post('/cart/clear', { cartId: previousId }).expect(409);
  assert.ok(await Cart.exists({ _id: replacement._id, clientId }));
  const other = await login('other');
  const otherToken = csrf((await other.get('/client').expect(200)).text);
  await other
    .post('/client/commerces/' + shopId + '/cart/clear')
    .type('form')
    .send({ _csrf: otherToken, cartId: String(replacement._id) })
    .expect(409);
  assert.ok(await Cart.exists({ _id: replacement._id, clientId }));
  await post('/cart/clear', { cartId: String(replacement._id) }).expect(303);
  await OrderService.add(clientId, shopId, productId);
});

test('checkout exige dirección propia y protege contra CSRF y rol incorrecto', async () => {
  const quote = await OrderService.quote(clientId, shopId);
  const path = '/client/commerces/' + shopId + '/checkout';
  const page = await client.get(path).expect(200);
  assert.match(page.text, /Casa QA/);
  assert.doesNotMatch(page.text, /Privada/);
  await client.post(path).type('form').send({ cartId: quote.cartId }).expect(403);
  await post('/checkout', {
    cartId: quote.cartId,
    quote: quote.quote,
    addressId: foreignAddressId,
  }).expect(409);
  await post('/checkout', { cartId: quote.cartId, quote: quote.quote }).expect(409);
  assert.equal(await Order.countDocuments({ clientId }), 0);
  const other = await login('other');
  await other.get(path).expect(409);
  const commerce = await login('shop');
  await commerce.get(path).expect(403);
  await request(app).get(path).expect(303);
});

test('rechaza cotizaciones obsoletas y crea un solo pedido con importes y snapshots', async () => {
  const stale = await OrderService.quote(clientId, shopId);
  await Product.updateOne({ _id: productId }, { priceCents: 20000 });
  const changed = await post('/checkout', {
    cartId: stale.cartId,
    quote: stale.quote,
    addressId,
  }).expect(409);
  assert.match(changed.text, /Revisa tu pedido antes de confirmar/);
  assert.match(changed.text, /200\.00/);
  assert.match(changed.text, /Plato QA/);
  assert.equal(await Order.countDocuments({ clientId }), 0);
  const quote = await OrderService.quote(clientId, shopId);
  const payload = {
    cartId: quote.cartId,
    quote: quote.quote,
    addressId,
    totalCents: '1',
    status: 'completed',
  };
  const results = await Promise.all([post('/checkout', payload), post('/checkout', payload)]);
  for (const response of results) {
    assert.equal(response.status, 303);
    assert.equal(response.headers.location, '/client?placed=' + quote.cartId);
  }
  assert.equal(await Order.countDocuments({ clientId }), 1);
  assert.equal(await Cart.countDocuments({ clientId }), 0);
  const confirmation = await client.get('/client?placed=' + quote.cartId).expect(200);
  assert.match(confirmation.text, /¡Pedido registrado!/);
  const other = await login('other');
  const privateOrder = await other.get('/client?placed=' + quote.cartId).expect(200);
  assert.doesNotMatch(privateOrder.text, /¡Pedido registrado!/);
  const order = await Order.findById(quote.cartId).select('+address +lines +commerceLogo').exec();
  assert.ok(order);
  assert.equal(order.status, ORDER_STATUS.PENDING);
  assert.equal(order.subtotalCents, 20000);
  assert.equal(order.totalCents, order.subtotalCents + order.itbisAmountCents);
  assert.equal(order.address.name, 'Casa QA');
  assert.equal(order.lines[0].name, 'Plato QA');
  assert.ok(order.lines[0].image.length > 0);
  await Address.deleteOne({ _id: addressId });
  await Product.deleteOne({ _id: productId });
  const historical = await Order.findById(quote.cartId).select('+address +lines').exec();
  assert.equal(historical?.address.description, 'Calle QA');
  assert.equal(historical?.lines[0].priceCents, 20000);
});

test('no permite eliminar comercios con pedidos abiertos; conserva el historial completado', async () => {
  await assert.rejects(CommerceTypeService.remove(typeId), /pedidos pendientes o en proceso/);
  assert.ok(await User.exists({ _id: shopId }));
  assert.ok(await CommerceType.exists({ _id: typeId }));
  await Order.updateMany({ clientId }, { status: ORDER_STATUS.COMPLETED });
  await OrderService.add(clientId, shopId, secondProductId);
  assert.equal(await CommerceTypeService.remove(typeId), true);
  assert.equal(await Cart.countDocuments({ clientId }), 0);
  assert.equal(await User.exists({ _id: shopId }), null);
  assert.equal(await Order.countDocuments({ clientId, status: ORDER_STATUS.COMPLETED }), 1);
});
