import { captureScreen } from './visual.fixture.js';
import { randomUUID } from 'node:crypto';
import { ObjectId } from 'mongodb';
import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { connectQaDatabase } from './database.fixture.js';
import { hashPassword } from '../../src/modules/auth/password.js';

test('delivery consulta su pedido, completa la entrega y edita su perfil', async ({
  page,
  isMobile,
}) => {
  const username = 'rider-' + randomUUID().slice(0, 12);
  const password = 'Delivery-Browser-2026!';
  const { users, orders, close } = await connectQaDatabase();
  const image = await sharp({
    create: { width: 32, height: 32, channels: 3, background: '#20543d' },
  })
    .webp()
    .toBuffer();
  const delivery = await users.insertOne({
    name: 'Delivery QA',
    lastName: 'Apellido QA',
    phone: '8095550100',
    username,
    email: username + '@example.test',
    passwordHash: await hashPassword(password),
    role: 'Delivery',
    active: true,
    image,
  });
  try {
    const order = await orders.insertOne({
      clientId: new ObjectId(),
      commerceId: new ObjectId(),
      deliveryId: delivery.insertedId,
      commerceName: 'Comercio de entrega QA',
      commerceLogo: image,
      address: { addressId: new ObjectId(), name: 'Casa QA', description: 'Dirección privada QA' },
      lines: [{ productId: new ObjectId(), name: 'Producto QA', priceCents: 10000, image }],
      itemCount: 1,
      subtotalCents: 10000,
      itbisBasisPoints: 1800,
      itbisAmountCents: 1800,
      totalCents: 11800,
      status: 'in_progress',
      createdAt: new Date(),
      assignedAt: new Date(),
    });
    await page.goto('/');
    await page.getByLabel('Correo o nombre de usuario').fill(username);
    await page.locator('#password').fill(password);
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();
    await expect(page).toHaveURL('/delivery');
    await captureScreen(page, 'delivery-inicio');
    if (isMobile) await page.setViewportSize({ width: 320, height: 780 });
    await page.getByRole('link', { name: /Comercio de entrega QA/ }).click();
    await captureScreen(page, 'delivery-detalle');
    await expect(page.getByRole('link', { name: 'Entregas', exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(page.getByText('Dirección privada QA')).toBeVisible();
    await page.getByRole('link', { name: 'Completar pedido' }).click();
    await expect(page.getByRole('heading', { name: 'Confirmar entrega' })).toBeVisible();
    await expect(page.getByText('Dirección privada QA')).toHaveCount(0);
    await captureScreen(page, 'delivery-confirmacion');
    await page.getByRole('link', { name: 'Cancelar' }).click();
    expect((await orders.findOne({ _id: order.insertedId }))?.status).toBe('in_progress');
    await expect(page.getByText('Dirección privada QA')).toBeVisible();
    await page.getByRole('link', { name: 'Completar pedido' }).click();
    await page.getByRole('button', { name: 'Confirmar entrega' }).click();
    await expect(page.getByText('Completado', { exact: true })).toBeVisible();
    await expect(page.getByText('Dirección privada QA')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Completar pedido' })).toHaveCount(0);
    await expect(page.getByText('Entrega confirmada correctamente.')).toBeVisible();
    await captureScreen(page, 'delivery-completado');
    expect((await orders.findOne({ _id: order.insertedId }))?.status).toBe('completed');
    await page.getByRole('link', { name: 'Volver a pedidos' }).click();
    await expect(page.getByRole('heading', { name: 'Sin entrega activa' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Comercio de entrega QA/ })).toBeVisible();
    await captureScreen(page, 'delivery-historial');
    await page.getByRole('link', { name: 'Mi perfil' }).click();
    await captureScreen(page, 'delivery-perfil');
    await expect(page.getByLabel('Apellido')).toHaveValue('Apellido QA');
    await page.getByLabel('Nombre', { exact: true }).fill('Delivery actualizado');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(page.getByLabel('Nombre', { exact: true })).toHaveValue('Delivery actualizado');
    await page.getByRole('link', { name: 'Volver', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Hola, Delivery actualizado.' })).toBeVisible();
    const metrics = await page
      .locator('body')
      .evaluate((body) => ({ scroll: body.scrollWidth, width: body.clientWidth }));
    expect(metrics.scroll).toBeLessThanOrEqual(metrics.width + 1);
    await page.getByRole('button', { name: 'Cerrar sesión' }).click();
    await expect(page).toHaveURL('/');
  } finally {
    try {
      await orders.deleteMany({ deliveryId: delivery.insertedId });
      await users.deleteOne({ _id: delivery.insertedId });
    } finally {
      await close();
    }
  }
});
