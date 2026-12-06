import { captureScreen } from './visual.fixture.js';
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { connectQaDatabase } from './database.fixture.js';
import { hashPassword } from '../../src/modules/auth/password.js';

test('cliente: selecciona productos, dirección y crea un pedido pendiente', async ({
  page,
  isMobile,
  browser,
  baseURL,
}) => {
  const suffix = randomUUID().slice(0, 12);
  const username = 'order-client-' + suffix;
  const shop = 'order-shop-' + suffix;
  const password = 'Checkout-Testing-2026!';
  const { users, addresses, categories, products, carts, orders, close } =
    await connectQaDatabase();
  const image = await sharp({
    create: { width: 32, height: 32, channels: 3, background: '#20543d' },
  })
    .webp()
    .toBuffer();
  const client = await users.insertOne({
    name: 'Cliente QA',
    username,
    email: username + '@example.test',
    passwordHash: await hashPassword(password),
    role: 'Client',
    active: true,
  });
  const commerce = await users.insertOne({
    name: 'Comercio QA',
    username: shop,
    email: shop + '@example.test',
    role: 'Commerce',
    active: true,
    image,
  });
  try {
    const category = await categories.insertOne({
      commerceId: commerce.insertedId,
      name: 'Platos',
      description: 'QA',
    });
    const product = await products.insertOne({
      commerceId: commerce.insertedId,
      categoryId: category.insertedId,
      name: 'Plato QA',
      description: 'QA',
      priceCents: 10000,
      image,
    });
    await page.goto('/');
    await page.getByLabel('Correo o nombre de usuario').fill(username);
    await page.locator('#password').fill(password);
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();
    if (isMobile) await page.setViewportSize({ width: 320, height: 780 });
    await page.goto('/client/commerces/' + commerce.insertedId);
    await expect(page.getByRole('link', { name: 'Inicio', exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await page.getByLabel('Buscar productos por nombre').fill('Plato');
    await page.getByRole('button', { name: 'Buscar', exact: true }).click();
    await expect(page).toHaveURL(/\?p=Plato$/);
    const jump = page.getByRole('link', { name: 'Ver mi pedido' });
    if (isMobile) {
      await expect(jump).toBeVisible();
      await jump.click();
      await expect(page).toHaveURL(/#cart-summary$/);
    } else {
      await expect(jump).toBeHidden();
    }
    const add = page.getByRole('button', { name: 'Agregar al carrito' });
    const mutation = '**/cart/add*';
    await page.route(mutation, (route) => route.abort());
    await add.click();
    await expect(page.getByText(/No pudimos confirmar el cambio/)).toBeVisible();
    await expect(add).toBeDisabled();
    await page.unroute(mutation);
    await page.getByRole('link', { name: 'Actualizar catálogo' }).click();
    await expect(add).toBeEnabled();
    const fallbackContext = await browser.newContext({
      baseURL,
      storageState: await page.context().storageState(),
      javaScriptEnabled: false,
      viewport: { width: 320, height: 780 },
    });
    try {
      const fallback = await fallbackContext.newPage();
      await fallback.goto('/client/commerces/' + commerce.insertedId + '?p=Plato');
      await fallback.getByRole('button', { name: 'Agregar al carrito' }).click();
      await expect(fallback.getByText('Agregado al carrito')).toBeVisible();
      await fallback.getByRole('button', { name: 'Quitar Plato QA' }).click();
      await expect(fallback.getByRole('button', { name: 'Continuar' })).toBeDisabled();
    } finally {
      await fallbackContext.close();
    }
    const documentTime = await page.evaluate(() => performance.timeOrigin);
    await page.getByRole('button', { name: 'Agregar al carrito' }).click();
    await expect(page.getByText('Agregado al carrito')).toBeVisible();
    await expect(page.getByLabel('Buscar productos por nombre')).toHaveValue('Plato');
    expect(await page.evaluate(() => performance.timeOrigin)).toBe(documentTime);
    await captureScreen(page, 'cliente-carrito');
    await page.getByRole('button', { name: 'Quitar Plato QA' }).click();
    await expect(page.getByRole('button', { name: 'Continuar' })).toBeDisabled();
    await page.getByRole('button', { name: 'Agregar al carrito' }).click();
    await page.getByRole('link', { name: 'Continuar' }).click();
    await expect(page.getByRole('button', { name: 'Pedir' })).toBeDisabled();
    await page.getByRole('link', { name: 'Crear dirección' }).click();
    await expect(page.getByRole('link', { name: 'Volver al pedido' })).toBeVisible();
    await page.getByLabel('Nombre de la dirección').fill('Casa QA');
    await page.getByLabel('Descripción').fill('Calle QA');
    await page.getByRole('button', { name: 'Crear dirección' }).click();
    await expect(page).toHaveURL(/\/checkout\?p=Plato&addressId=[a-f0-9]{24}$/);
    const address = await addresses.findOne({ clientId: client.insertedId });
    expect(address).not.toBeNull();
    await expect(page.getByRole('radio', { name: /Casa QA/ })).toBeChecked();
    await expect(page.getByRole('heading', { name: 'Productos del pedido' })).toBeVisible();
    await expect(page.getByText('RD$ 100.00', { exact: true })).toHaveCount(2);
    await expect(page.getByRole('button', { name: 'Pedir' })).toBeEnabled();
    await captureScreen(page, 'cliente-checkout');
    const metrics = await page
      .locator('body')
      .evaluate((body) => ({ scroll: body.scrollWidth, width: body.clientWidth }));
    expect(metrics.scroll).toBeLessThanOrEqual(metrics.width + 1);
    await products.updateOne({ _id: product.insertedId }, { $set: { priceCents: 12500 } });
    await page.getByRole('button', { name: 'Pedir' }).click();
    await expect(page.getByRole('alert')).toContainText('Revisa tu pedido antes de confirmar');
    await expect(page.getByRole('radio', { name: /Casa QA/ })).toBeChecked();
    expect(await orders.countDocuments({ clientId: client.insertedId })).toBe(0);
    await captureScreen(page, 'cliente-checkout-cotizacion-actualizada');
    await page.getByRole('button', { name: 'Pedir' }).click();
    await expect(page).toHaveURL(/\/client\?placed=[a-f0-9]{24}$/);
    await expect(page.getByRole('heading', { name: '¡Pedido registrado!' })).toBeVisible();
    await captureScreen(page, 'cliente-pedido-confirmado');
    const order = await orders.findOne({ clientId: client.insertedId });
    expect(order?.status).toBe('pending');
    expect(order?.subtotalCents).toBe(12500);
    expect(order?.totalCents).toBe(order?.subtotalCents + order?.itbisAmountCents);
    expect(order?.address.addressId).toEqual(address?._id);
    expect(order?.lines[0].productId).toEqual(product.insertedId);
    expect(await carts.countDocuments({ clientId: client.insertedId })).toBe(0);
    await page.getByRole('link', { name: 'Ver pedido', exact: true }).click();
    await expect(page).toHaveURL('/client/orders/' + order?._id);
    await expect(page.getByText('Pendiente', { exact: true })).toBeVisible();
  } finally {
    try {
      await orders.deleteMany({ clientId: client.insertedId });
      await carts.deleteMany({ clientId: client.insertedId });
      await addresses.deleteMany({ clientId: client.insertedId });
      await products.deleteMany({ commerceId: commerce.insertedId });
      await categories.deleteMany({ commerceId: commerce.insertedId });
      await users.deleteMany({ _id: { $in: [client.insertedId, commerce.insertedId] } });
    } finally {
      await close();
    }
  }
});
