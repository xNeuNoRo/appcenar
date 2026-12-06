import { captureScreen } from './visual.fixture.js';
import { randomUUID } from 'node:crypto';
import { ObjectId } from 'mongodb';
import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { connectQaDatabase } from './database.fixture.js';
import { hashPassword } from '../../src/modules/auth/password.js';

test('cliente y comercio consultan el mismo pedido histórico desde sus espacios', async ({
  page,
}) => {
  test.setTimeout(60_000);
  const suffix = randomUUID().slice(0, 12);
  const username = 'history-client-' + suffix;
  const shop = 'history-shop-' + suffix;
  const password = 'History-Testing-2026!';
  const { users, orders, close } = await connectQaDatabase();
  const image = await sharp({
    create: { width: 32, height: 32, channels: 3, background: '#20543d' },
  })
    .webp()
    .toBuffer();
  const passwordHash = await hashPassword(password);
  const client = await users.insertOne({
    name: 'Cliente QA',
    username,
    email: username + '@example.test',
    passwordHash,
    role: 'Client',
    active: true,
  });
  const commerce = await users.insertOne({
    name: 'Comercio QA',
    username: shop,
    email: shop + '@example.test',
    passwordHash,
    role: 'Commerce',
    active: true,
    image,
  });
  try {
    const order = await orders.insertOne({
      clientId: client.insertedId,
      commerceId: commerce.insertedId,
      commerceName: 'Comercio histórico QA',
      commerceLogo: image,
      address: { addressId: new ObjectId(), name: 'Casa', description: 'Privada QA' },
      lines: [{ productId: new ObjectId(), name: 'Plato histórico QA', priceCents: 10000, image }],
      itemCount: 1,
      subtotalCents: 10000,
      itbisBasisPoints: 1800,
      itbisAmountCents: 1800,
      totalCents: 11800,
      status: 'pending',
      createdAt: new Date('2026-12-05T14:00:00.000Z'),
    });
    await page.goto('/');
    await page.getByLabel('Correo o nombre de usuario').fill(username);
    await page.locator('#password').fill(password);
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();
    await page.getByRole('link', { name: 'Mis pedidos' }).click();
    await captureScreen(page, 'cliente-historial');
    await page.getByLabel('Estado', { exact: true }).selectOption('completed');
    await page.getByRole('button', { name: 'Filtrar' }).click();
    await expect(page.getByRole('heading', { name: 'No hay pedidos' })).toBeVisible();
    await captureScreen(page, 'cliente-historial-sin-resultados');
    await page.getByLabel('Estado', { exact: true }).selectOption('pending');
    await page.getByLabel('Fecha del pedido').fill('2026-12-05');
    await page.getByRole('button', { name: 'Filtrar' }).click();
    await page.getByRole('link', { name: /Comercio histórico QA/ }).click();
    const detailPath = '/client/orders/' + order.insertedId;
    await expect(page).toHaveURL(detailPath + '?status=pending&date=2026-12-05');
    const step = page.locator('.ac-client-timeline [aria-current="step"]');
    await expect(step).toContainText('Pedido recibido');
    await captureScreen(page, 'cliente-detalle');
    await expect(page.getByText('Plato histórico QA')).toBeVisible();
    await expect(page.getByText('RD$ 118.00')).toBeVisible();
    const productImage = page.getByRole('img', { name: 'Imagen de Plato histórico QA' });
    await expect(productImage).toBeVisible();
    await expect(productImage).toHaveJSProperty('complete', true);
    expect(
      await productImage.evaluate(
        (element) => /** @type {HTMLImageElement} */ (element).naturalWidth > 0,
      ),
    ).toBe(true);
    await orders.updateOne(
      { _id: order.insertedId },
      { $set: { status: 'in_progress', assignedAt: new Date('2026-12-05T14:10:00Z') } },
    );
    await page.getByRole('link', { name: 'Actualizar estado' }).click();
    await expect(step).toContainText('Entrega en proceso');
    await expect(step.locator('time')).toHaveAttribute('datetime', '2026-12-05T14:10:00.000Z');
    await captureScreen(page, 'cliente-seguimiento-en-proceso');
    await orders.updateOne(
      { _id: order.insertedId },
      { $set: { status: 'completed', completedAt: new Date('2026-12-05T14:40:00Z') } },
    );
    await page.getByRole('link', { name: 'Actualizar estado' }).click();
    await expect(step).toContainText('Pedido entregado');
    await expect(step.locator('time')).toHaveAttribute('datetime', '2026-12-05T14:40:00.000Z');
    await captureScreen(page, 'cliente-seguimiento-completado');
    await page.getByRole('link', { name: 'Volver a pedidos' }).click();
    await expect(page).toHaveURL('/client/orders?status=pending&date=2026-12-05');
    await expect(page.getByRole('heading', { name: 'No hay pedidos' })).toBeVisible();
    await page.getByRole('link', { name: 'Limpiar filtros' }).click();
    await expect(page.getByRole('link', { name: /Comercio histórico QA/ })).toBeVisible();
    // Restablece la fixture para el escenario independiente del comercio.
    await orders.updateOne(
      { _id: order.insertedId },
      { $set: { status: 'pending' }, $unset: { assignedAt: '', completedAt: '' } },
    );
    await page.getByRole('button', { name: 'Cerrar sesión' }).click();
    await page.getByLabel('Correo o nombre de usuario').fill(shop);
    await page.locator('#password').fill(password);
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();
    await expect(page).toHaveURL('/commerce');
    const tabs = page.getByRole('navigation', { name: 'Filtrar pedidos por estado' });
    await expect(tabs.getByRole('link', { name: 'Pendiente 1' })).toBeVisible();
    await captureScreen(page, 'comercio-cola-pedidos');
    await tabs.getByRole('link', { name: 'Pendiente 1' }).click();
    await expect(page).toHaveURL('/commerce?status=pending');
    await page.getByLabel('Estado', { exact: true }).selectOption('completed');
    await page.getByRole('button', { name: 'Filtrar' }).click();
    await expect(page.getByRole('heading', { name: 'No hay pedidos' })).toBeVisible();
    await page.getByLabel('Estado', { exact: true }).selectOption('pending');
    await page.getByLabel('Fecha del pedido').fill('2026-12-05');
    await page.getByRole('button', { name: 'Filtrar' }).click();
    await page.getByRole('link', { name: /Comercio histórico QA/ }).click();
    const commerceDetail = '/commerce/orders/' + order.insertedId;
    await expect(page).toHaveURL(commerceDetail + '?status=pending&date=2026-12-05');
    await expect(page.getByRole('button', { name: 'Asignar delivery' })).toBeVisible();
    await expect(page.locator('.ac-operations-timeline [aria-current="step"]')).toContainText(
      'Pedido recibido',
    );
    await captureScreen(page, 'comercio-detalle');
    await expect(page.getByText('Plato histórico QA')).toBeVisible();
    await expect(page.getByText('Pendiente', { exact: true })).toBeVisible();
    const metrics = await page
      .locator('body')
      .evaluate((body) => ({ scroll: body.scrollWidth, width: body.clientWidth }));
    expect(metrics.scroll).toBeLessThanOrEqual(metrics.width + 1);
    for (const width of [320, 768, 1024, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(page.getByRole('navigation', { name: 'Navegación del espacio' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Mi perfil', exact: true })).toBeVisible();
      const layout = page.locator('.ac-order-layout');
      const columns = await layout.evaluate((element) => {
        const style = element.ownerDocument.defaultView?.getComputedStyle(element);
        return style?.gridTemplateColumns.split(' ').length;
      });
      expect(columns).toBe(width >= 1200 ? 2 : 1);
      const size = await page.locator('body').evaluate((body) => ({
        scroll: body.scrollWidth,
        width: body.clientWidth,
      }));
      expect(size.scroll).toBeLessThanOrEqual(size.width + 1);
    }
    await page.getByRole('link', { name: 'Volver a pedidos' }).click();
    await expect(page).toHaveURL('/commerce?status=pending&date=2026-12-05');
  } finally {
    try {
      await orders.deleteMany({ clientId: client.insertedId });
      await users.deleteMany({ _id: { $in: [client.insertedId, commerce.insertedId] } });
    } finally {
      await close();
    }
  }
});
