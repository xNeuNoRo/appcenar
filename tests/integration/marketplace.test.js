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
import { CommerceType } from '../../src/modules/commerce-types/commerce-type.model.js';
import { CommerceTypeService } from '../../src/modules/commerce-types/commerce-type.service.js';
import { Category } from '../../src/modules/commerce/category.model.js';
import { Product } from '../../src/modules/commerce/product.model.js';
import { Favorite } from '../../src/modules/client/favorite.model.js';
import { MarketplaceService } from '../../src/modules/client/marketplace.service.js';

const config = loadEnvironment();
const suffix = randomUUID().slice(0, 12);
const password = 'Marketplace-QA-2026!';

/** @type {ReturnType<typeof createApp>} */
let app;
/** @type {ReturnType<typeof request.agent>} */
let client;
/** @type {ReturnType<typeof request.agent>} */
let other;
/** @type {string} */
let clientId;
/** @type {string} */
let typeId;
/** @type {string} */
let secondTypeId;
/** @type {string} */
let shopId;
/** @type {string} */
let hiddenId;
/** @type {string} */
let foreignId;
/** @type {string} */
let productId;
/** @type {string} */
let foreignProductId;
/** @type {string} */
let token;
/** @type {Buffer} */
let icon;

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

beforeAll(async () => {
  assert.equal(config.environment, 'qa');
  const connection = await connectDatabase(config);
  await Promise.all([
    User.init(),
    CommerceType.init(),
    Category.init(),
    Product.init(),
    Favorite.init(),
  ]);
  icon = await sharp({ create: { width: 32, height: 32, channels: 3, background: '#20543d' } })
    .webp()
    .toBuffer();
  const type = await CommerceType.create({
    name: 'Marketplace ' + suffix,
    description: 'QA',
    icon,
  });
  const second = await CommerceType.create({
    name: 'Otro tipo ' + suffix,
    description: 'QA',
    icon,
  });
  typeId = String(type._id);
  secondTypeId = String(second._id);
  const passwordHash = await hashPassword(password);
  for (const label of ['client', 'other']) {
    const username = label + '-' + suffix;
    const user = await User.create({
      name: 'Cliente QA',
      username,
      email: username + '@example.test',
      passwordHash,
      role: USER_ROLE.CLIENT,
      active: true,
    });
    if (label === 'client') clientId = String(user._id);
  }
  for (const item of [
    { label: 'shop', name: 'Café Central', active: true, commerceType: typeId },
    { label: 'hidden', name: 'Café Oculto', active: false, commerceType: typeId },
    { label: 'foreign', name: 'Café Externo', active: true, commerceType: secondTypeId },
    { label: 'literal', name: 'Tienda .*', active: true, commerceType: typeId },
  ]) {
    const username = item.label + '-' + suffix;
    const user = await User.create({
      name: item.name,
      username,
      email: username + '@example.test',
      passwordHash,
      role: USER_ROLE.COMMERCE,
      active: item.active,
      commerceType: item.commerceType,
      image: icon,
    });
    const category = await Category.create({
      commerceId: user._id,
      name: 'Bebidas',
      description: 'QA',
    });
    const product = await Product.create({
      commerceId: user._id,
      categoryId: category._id,
      name: 'Café caliente',
      description: 'Descripción QA',
      priceCents: 12550,
      image: icon,
    });
    if (item.label === 'shop') {
      shopId = String(user._id);
      productId = String(product._id);
    } else if (item.label === 'hidden') hiddenId = String(user._id);
    else if (item.label === 'foreign') {
      foreignId = String(user._id);
      foreignProductId = String(product._id);
    }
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
}, 20_000);

afterAll(async () => {
  try {
    if (User.db.readyState === 1) {
      const users = await User.find({ username: { $regex: suffix + '$' } })
        .select('_id')
        .lean()
        .exec();
      const ids = users.map((user) => user._id);
      await Favorite.deleteMany({ clientId: { $in: ids } });
      await Product.deleteMany({ commerceId: { $in: ids } });
      await Category.deleteMany({ commerceId: { $in: ids } });
      await User.deleteMany({ _id: { $in: ids } });
      await CommerceType.deleteMany({ _id: { $in: [typeId, secondTypeId].filter(Boolean) } });
    }
  } finally {
    await disconnectDatabase();
  }
});

test('presenta tipos reales y filtra comercios activos del tipo elegido', async () => {
  const home = await client.get('/client').expect(200);
  assert.ok(home.text.includes('/client/types/' + typeId));
  const path = '/client/types/' + typeId;
  const listing = await client.get(path).expect(200);
  assert.match(listing.text, /2 comercios disponibles/);
  assert.match(listing.text, /Café Central/);
  assert.doesNotMatch(listing.text, /Café Oculto|Café Externo|passwordHash|@example.test/);
  const search = await client.get(path).query({ q: 'CENTRAL' }).expect(200);
  assert.match(search.text, /1 resultado de búsqueda/);
  assert.doesNotMatch(search.text, /Tienda/);
  const literal = await client.get(path).query({ q: '.*' }).expect(200);
  assert.match(literal.text, /Tienda \.\*/);
  assert.doesNotMatch(literal.text, /Café Central/);
  await client.get('/client/types/invalid').expect(404);
  const global = await client.get('/client/commerces').query({ q: 'Café' }).expect(200);
  assert.match(global.text, /Café Central/);
  assert.match(global.text, /Café Externo/);
  assert.doesNotMatch(global.text, /Café Oculto|passwordHash|@example.test/);
  const globalLiteral = await client.get('/client/commerces').query({ q: '.*' }).expect(200);
  assert.match(globalLiteral.text, /Tienda \.\*/);
  assert.doesNotMatch(globalLiteral.text, /Café Central|Café Externo/);
});

test('agrupa productos reales y restringe imágenes y comercios inactivos', async () => {
  const path = '/client/commerces/' + shopId;
  const catalog = await client.get(path).expect(200);
  assert.match(catalog.text, /Bebidas/);
  assert.match(catalog.text, /Café caliente/);
  const filtered = await client.get(path).query({ p: 'CALIENTE' }).expect(200);
  assert.match(filtered.text, /Café caliente/);
  const empty = await client.get(path).query({ p: '.*' }).expect(200);
  assert.match(empty.text, /No hay productos/);
  assert.doesNotMatch(empty.text, /Café caliente/);
  const returnToSearch = await client
    .get(path)
    .query({ from: 'all', q: 'Café Central', cursor: '000000000000000000000001' })
    .expect(200);
  const html = returnToSearch.text.replaceAll('&#x3D;', '=').replaceAll('&amp;', '&');
  assert.ok(
    html.includes('/client/commerces?q=Caf%C3%A9+Central&cursor=000000000000000000000001'),
  );
  const unsafe = await client.get(path).query({ from: 'https://example.test' }).expect(200);
  assert.doesNotMatch(unsafe.text, /https:\/\/example\.test/);
  assert.match(catalog.text, /125\.50/);
  assert.ok(catalog.text.includes(path + '/products/' + productId + '/image'));
  await client
    .get('/client/types/' + typeId + '/icon')
    .expect(200)
    .expect('Content-Type', /image\/webp/);
  await client
    .get(path + '/logo')
    .expect(200)
    .expect('Content-Type', /image\/webp/);
  await client
    .get(path + '/products/' + productId + '/image')
    .expect(200)
    .expect('Content-Type', /image\/webp/);
  await client.get(path + '/products/' + foreignProductId + '/image').expect(404);
  await client.get('/client/commerces/' + hiddenId).expect(404);
  await client.get('/client/commerces/' + hiddenId + '/logo').expect(404);
  await request(app).get(path).expect(303);
  const commerce = await login('shop');
  await commerce.get(path).expect(403);
});

test('favoritos idempotentes, privados y protegidos por CSRF', async () => {
  const path = '/client/types/' + typeId + '/commerces/';
  const favorite = path + shopId + '/favorite';
  await client.post(favorite).type('form').send({}).expect(403);
  for (let i = 0; i < 2; i++) {
    await client.post(favorite).type('form').send({ _csrf: token, q: 'central' }).expect(303);
  }
  assert.equal(await Favorite.countDocuments({ clientId, commerceId: shopId }), 1);
  const cursor = '000000000000000000000001';
  const redirect = await client
    .post(favorite)
    .type('form')
    .send({ _csrf: token, q: 'central', scope: 'all', cursor })
    .expect(303);
  assert.equal(redirect.headers.location, '/client/commerces?q=central&cursor=' + cursor);
  const scoped = await client
    .post(favorite)
    .type('form')
    .send({ _csrf: token, q: 'central', cursor: 'https://example.test', scope: 'invalid' })
    .expect(303);
  assert.equal(scoped.headers.location, '/client/types/' + typeId + '?q=central');
  const listing = await client
    .get('/client/types/' + typeId)
    .query({ q: 'Central' })
    .expect(200);
  assert.match(listing.text, /Guardado en favoritos/);
  const independent = await other
    .get('/client/types/' + typeId)
    .query({ q: 'Central' })
    .expect(200);
  assert.doesNotMatch(independent.text, /Guardado en favoritos/);
  await client
    .post(path + foreignId + '/favorite')
    .type('form')
    .send({ _csrf: token })
    .expect(404);
  await client
    .post(path + hiddenId + '/favorite')
    .type('form')
    .send({ _csrf: token })
    .expect(404);
});

test('paginación mantiene búsqueda, tipo y favorito en la página siguiente', async () => {
  const type = await CommerceType.create({
    name: 'Paginación ' + suffix,
    description: 'QA',
    icon,
  });
  const id = String(type._id);
  try {
    const passwordHash = await hashPassword(password);
    await User.insertMany(
      Array.from({ length: 25 }, (_, index) => ({
        name: 'Paginado ' + index,
        username: 'page-' + index + '-' + suffix,
        email: 'page-' + index + '-' + suffix + '@example.test',
        passwordHash,
        role: USER_ROLE.COMMERCE,
        active: true,
        commerceType: id,
        image: icon,
      })),
    );
    const first = await MarketplaceService.commerces(clientId, id, 'Paginado', undefined);
    assert.ok(first?.nextCursor);
    assert.equal(first.total, 25);
    assert.equal(first.rows.length, 24);
    const second = await MarketplaceService.commerces(clientId, id, 'Paginado', first.nextCursor);
    assert.ok(second);
    assert.equal(second.rows.length, 1);
    assert.equal(second.nextCursor, null);
    assert.ok(!first.rows.some((row) => row.id === second.rows[0].id));

    const target = second.rows[0].id;
    const page = await client
      .get('/client/types/' + id)
      .query({ q: 'Paginado', cursor: first.nextCursor })
      .expect(200);
    assert.match(page.text, /Primera página/);
    const redirect = await client
      .post('/client/types/' + id + '/commerces/' + target + '/favorite')
      .type('form')
      .send({ _csrf: token, q: 'Paginado', cursor: first.nextCursor })
      .expect(303);
    assert.equal(
      redirect.headers.location,
      '/client/types/' + id + '?q=Paginado&cursor=' + first.nextCursor,
    );
    const saved = await client.get(redirect.headers.location).expect(200);
    assert.match(saved.text, /Guardado en favoritos/);
  } finally {
    await CommerceTypeService.remove(id);
  }
});

test('el borrado del tipo elimina favoritos aun con una creación concurrente', async () => {
  const results = await Promise.all([
    MarketplaceService.addFavorite(clientId, shopId, typeId),
    CommerceTypeService.remove(typeId),
  ]);
  assert.equal(results[1], true);
  assert.equal(await Favorite.countDocuments({ commerceId: shopId }), 0);
  assert.equal(await User.exists({ _id: shopId }), null);
  await client.get('/client/commerces/' + shopId).expect(404);
  assert.ok(await User.exists({ _id: foreignId }));
});
