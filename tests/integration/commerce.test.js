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
import { Category } from '../../src/modules/commerce/category.model.js';
import { Product } from '../../src/modules/commerce/product.model.js';
import { CatalogService } from '../../src/modules/commerce/catalog.service.js';
import { CommerceType } from '../../src/modules/commerce-types/commerce-type.model.js';
import { CommerceTypeService } from '../../src/modules/commerce-types/commerce-type.service.js';

const config = loadEnvironment();
const suffix = randomUUID().slice(0, 12);
const password = 'Commerce-Catalog-QA-2026!';
const base = '/commerce';

/** @type {ReturnType<typeof createApp>} */
let app;
/** @type {ReturnType<typeof request.agent>} */
let shop;
/** @type {ReturnType<typeof request.agent>} */
let other;
/** @type {string} */
let shopId;
/** @type {string} */
let otherId;
/** @type {string} */
let token;
/** @type {string} */
let otherToken;
/** @type {Buffer} */
let png;
/** @type {Buffer} */
let webp;
/** @type {string} */
let typeId;

/** @param {string} html */
function csrf(html) {
  const match = /name="_csrf" value="([a-f0-9]{64})"/.exec(html);
  assert.ok(match);
  return match[1];
}

/** @param {string} name */
async function login(name) {
  const agent = request.agent(app);
  const page = await agent.get('/').expect(200);
  await agent
    .post('/login')
    .type('form')
    .send({ identifier: name, password, _csrf: csrf(page.text) })
    .expect(303);
  return agent;
}

/** @param {string} path @param {Record<string, string>} data */
function post(path, data) {
  return shop
    .post(path)
    .type('form')
    .send({ _csrf: token, ...data });
}

/** @param {string} path @param {Record<string, string>} fields @param {Buffer | null} [image] */
function multipart(path, fields, image = png) {
  const req = shop.post(path).field('_csrf', token);
  for (const [key, value] of Object.entries(fields)) req.field(key, value);
  if (image) req.attach('image', image, 'image.png');
  return req;
}

/** @param {string} commerceId @param {string} name */
async function category(commerceId, name) {
  return Category.create({ commerceId, name, description: 'Descripción QA' });
}

beforeAll(async () => {
  assert.equal(config.environment, 'qa');
  const connection = await connectDatabase(config);
  await Promise.all([User.init(), Category.init(), Product.init(), CommerceType.init()]);
  const passwordHash = await hashPassword(password);
  png = await sharp({ create: { width: 32, height: 32, channels: 3, background: '#20543d' } })
    .png()
    .toBuffer();
  webp = await sharp(png).webp().toBuffer();
  const type = await CommerceType.create({
    name: 'Catalog QA ' + suffix,
    description: 'Tipo QA',
    icon: webp,
  });
  typeId = String(type._id);
  const shopUser = await User.create({
    username: 'shop-' + suffix,
    email: 'shop-' + suffix + '@example.test',
    name: 'Comercio QA',
    role: USER_ROLE.COMMERCE,
    active: true,
    passwordHash,
    commerceType: typeId,
    phone: '8095550101',
    openingTime: '08:00',
    closingTime: '22:00',
    image: webp,
  });
  const otherUser = await User.create({
    username: 'other-' + suffix,
    email: 'other-' + suffix + '@example.test',
    name: 'Otro comercio QA',
    role: USER_ROLE.COMMERCE,
    active: true,
    passwordHash,
  });
  await User.create({
    username: 'client-' + suffix,
    email: 'client-' + suffix + '@example.test',
    name: 'Cliente QA',
    role: USER_ROLE.CLIENT,
    active: true,
    passwordHash,
  });
  shopId = String(shopUser._id);
  otherId = String(otherUser._id);
  app = createApp({
    config,
    logger: createLogger(config),
    sessionStore: createSessionStore(connection),
    isReady: async () => true,
  });
  shop = await login(shopUser.username);
  other = await login(otherUser.username);
  token = csrf((await shop.get(base).expect(200)).text);
  otherToken = csrf((await other.get(base).expect(200)).text);
}, 20_000);

afterAll(async () => {
  try {
    if (User.db.readyState === 1) {
      await Product.deleteMany({ commerceId: { $in: [shopId, otherId].filter(Boolean) } });
      await Category.deleteMany({ commerceId: { $in: [shopId, otherId].filter(Boolean) } });
      await User.deleteMany({ username: { $regex: suffix + '$' } });
      if (typeId) await CommerceType.deleteOne({ _id: typeId });
    }
  } finally {
    await disconnectDatabase();
  }
});

test('edita únicamente el perfil propio, valida campos y conserva el logo', async () => {
  const fields = {
    email: 'updated-' + suffix + '@example.test',
    phone: '8095550123',
    openingTime: '09:00',
    closingTime: '01:00',
  };
  const before = await User.findById(shopId).select('+image').exec();
  assert.ok(before?.image);
  await shop.get(base + '/profile').expect(200);
  await multipart(base + '/profile', { ...fields, phone: '' }, null).expect(422);
  await multipart(base + '/profile', { ...fields, openingTime: '25:00' }, null).expect(422);
  await multipart(
    base + '/profile',
    { ...fields, email: 'other-' + suffix + '@example.test' },
    null,
  ).expect(409);
  await multipart(base + '/profile', fields, Buffer.from('invalid')).expect(422);
  await multipart(base + '/profile', { ...fields, role: 'Admin', name: 'Alterado' }, null).expect(
    303,
  );
  const saved = await shop.get(base + '/profile').expect(200);
  assert.match(saved.text, /Perfil comercial actualizado/);
  const refreshed = await shop.get(base + '/profile').expect(200);
  assert.doesNotMatch(refreshed.text, /Perfil comercial actualizado/);
  const updated = await User.findById(shopId).select('+image').exec();
  assert.ok(updated?.image);
  assert.equal(updated.email, fields.email);
  assert.equal(updated.closingTime, fields.closingTime);
  assert.equal(updated.role, USER_ROLE.COMMERCE);
  assert.equal(updated.name, before.name);
  assert.equal(Buffer.compare(updated.image, before.image), 0);
  const replacement = await sharp({
    create: { width: 48, height: 48, channels: 3, background: '#9c432b' },
  })
    .png()
    .toBuffer();
  await multipart(base + '/profile', fields, replacement).expect(303);
  const logo = await shop.get('/account/image').expect(200);
  assert.equal((await sharp(logo.body).metadata()).width, 48);
});

test('mantiene categorías propias con validación y confirmación', async () => {
  const path = base + '/categories';
  await post(path + '/new', { name: ' ', description: 'QA' }).expect(422);
  await post(path + '/new', { name: 'Entradas', description: 'QA' }).expect(303);
  const own = await Category.findOne({ commerceId: shopId, name: 'Entradas' }).exec();
  assert.ok(own);
  const foreign = await category(otherId, 'Privada');
  assert.doesNotMatch((await shop.get(path).expect(200)).text, /Privada/);
  await shop.get(path + '/' + foreign._id + '/edit').expect(404);
  await post(path + '/' + foreign._id + '/edit', { name: 'Ataque', description: 'QA' }).expect(404);
  await post(path + '/' + own._id + '/edit', { name: 'Entradas nuevas', description: 'QA' }).expect(
    303,
  );
  assert.equal((await Category.findById(own._id))?.name, 'Entradas nuevas');
  await shop.get(path + '/' + own._id + '/delete').expect(200);
  assert.ok(await Category.exists({ _id: own._id }));
  await post(path + '/' + own._id + '/delete', {}).expect(422);
  await post(path + '/' + own._id + '/delete', { confirm: 'true' }).expect(303);
  assert.equal(await Category.exists({ _id: own._id }), null);
  assert.ok(await Category.exists({ _id: foreign._id }));
});

test('valida propiedad de categoría, precio e imagen y permite editar y eliminar productos', async () => {
  const own = await category(shopId, 'Platos');
  const foreign = await category(otherId, 'Otro catálogo');
  const path = base + '/products';
  const fields = {
    name: 'Pollo QA',
    description: 'Descripción QA',
    price: '199.99',
    categoryId: String(own._id),
  };
  await multipart(path + '/new', fields, null).expect(422);
  await multipart(path + '/new', { ...fields, price: '1.001' }).expect(422);
  await multipart(path + '/new', { ...fields, categoryId: String(foreign._id) }).expect(409);
  await multipart(path + '/new', fields, Buffer.from('invalid')).expect(422);
  await multipart(path + '/new', fields).expect(303);
  const product = await Product.findOne({ commerceId: shopId, name: fields.name })
    .select('+image')
    .exec();
  assert.ok(product);
  assert.equal(product.priceCents, 19999);
  const resource = path + '/' + product._id;
  await other.get(resource + '/edit').expect(404);
  await other.get(resource + '/image').expect(404);
  await other
    .post(resource + '/delete')
    .type('form')
    .send({ _csrf: otherToken, confirm: 'true' })
    .expect(404);
  await shop
    .get(resource + '/image')
    .expect(200)
    .expect('Content-Type', /image\/webp/);
  await multipart(resource + '/edit', { ...fields, price: '12.50' }, null).expect(303);
  const updated = await Product.findById(product._id).select('+image').exec();
  assert.ok(updated);
  assert.equal(updated.priceCents, 1250);
  assert.equal(Buffer.compare(updated.image, product.image), 0);
  const categories = await CatalogService.categories(shopId, undefined);
  assert.equal(categories.rows.find((row) => row.id === String(own._id))?.count, 1);
  const filtered = await CatalogService.products(shopId, undefined, 'POLLO', String(own._id));
  assert.equal(filtered.rows.length, 1);
  assert.equal(filtered.rows[0].id, String(product._id));
  const literal = await CatalogService.products(shopId, undefined, '.*');
  assert.equal(literal.rows.length, 0);
  const foreignId = String(foreign._id);
  const foreignFilter = await CatalogService.products(shopId, undefined, '', foreignId);
  assert.equal(foreignFilter.rows.length, 0);
  const deletePath = base + '/categories/' + own._id + '/delete';
  const confirm = await shop.get(deletePath).expect(200);
  assert.match(confirm.text, /Actualmente contiene 1 productos/);
  await post(resource + '/delete', { confirm: 'true' }).expect(303);
  assert.equal(await Product.exists({ _id: product._id }), null);
});

test('la búsqueda del catálogo precede a la paginación y aísla propietarios', async () => {
  const created = await Category.insertMany(
    Array.from({ length: 31 }, (_, index) => ({
      commerceId: shopId,
      name: 'Filtro QA ' + index,
      description: 'QA',
    })),
  );
  const foreign = await category(otherId, 'Filtro QA ajeno');
  try {
    const first = await CatalogService.categories(shopId, undefined, 'Filtro QA');
    assert.equal(first.rows.length, 30);
    assert.ok(first.nextCursor);
    const second = await CatalogService.categories(shopId, first.nextCursor, 'Filtro QA');
    assert.equal(second.rows.length, 1);
    const repeated = first.rows.some((row) => row.id === second.rows[0].id);
    assert.equal(repeated, false);
    assert.equal(second.nextCursor, null);
    const page = await shop
      .get(base + '/categories')
      .query({ q: 'Filtro QA' })
      .expect(200);
    assert.doesNotMatch(page.text, /Filtro QA ajeno/);
    const html = page.text.replaceAll('&#x3D;', '=').replaceAll('&amp;', '&');
    assert.ok(html.includes('/commerce/categories?q=Filtro+QA&cursor='));
  } finally {
    const createdIds = created.map((row) => row._id);
    await Category.deleteMany({ _id: { $in: [...createdIds, foreign._id] } });
  }
});

test('requiere rol comercial, sesión y CSRF en cada mantenimiento', async () => {
  const client = await login('client-' + suffix);
  await request(app)
    .get(base + '/profile')
    .expect(303);
  await client.get(base + '/categories').expect(403);
  await client.post(base + '/products/new').expect(403);
  await shop
    .post(base + '/categories/new')
    .type('form')
    .send({ name: 'QA', description: 'QA' })
    .expect(403);
});

test('elimina productos de una categoría incluso ante una creación concurrente', async () => {
  const own = await category(shopId, 'Borrar categoría');
  const input = {
    name: 'Producto concurrente',
    description: 'QA',
    priceCents: 100,
    categoryId: String(own._id),
  };
  const [creation, removal] = await Promise.allSettled([
    CatalogService.saveProduct(shopId, input, png),
    CatalogService.removeCategory(shopId, String(own._id)),
  ]);
  assert.equal(removal.status, 'fulfilled');
  assert.equal(removal.value, true);
  if (creation.status === 'rejected')
    assert.match(String(creation.reason), /categoría de tu comercio/);
  assert.equal(await Category.exists({ _id: own._id }), null);
  assert.equal(await Product.countDocuments({ categoryId: own._id }), 0);
});

test('el borrado del tipo elimina catálogo y comercio sin afectar otros propietarios', async () => {
  const own = await category(shopId, 'Cascada');
  const foreign = await category(otherId, 'Sobrevive');
  await CatalogService.saveProduct(
    shopId,
    { name: 'Eliminar', description: 'QA', priceCents: 100, categoryId: String(own._id) },
    png,
  );
  await CatalogService.saveProduct(
    otherId,
    { name: 'Conservar', description: 'QA', priceCents: 100, categoryId: String(foreign._id) },
    png,
  );
  assert.equal(await CommerceTypeService.remove(typeId), true);
  assert.equal(await User.exists({ _id: shopId }), null);
  assert.equal(await Category.countDocuments({ commerceId: shopId }), 0);
  assert.equal(await Product.countDocuments({ commerceId: shopId }), 0);
  assert.ok(await Category.exists({ _id: foreign._id }));
  assert.equal(await Product.countDocuments({ categoryId: foreign._id }), 1);
  await shop.get(base).expect(303);
});
