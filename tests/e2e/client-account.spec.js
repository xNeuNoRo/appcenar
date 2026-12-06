import { captureScreen } from './visual.fixture.js';
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { connectQaDatabase } from './database.fixture.js';
import { hashPassword } from '../../src/modules/auth/password.js';

test('cliente: edita su perfil, mantiene direcciones y quita favoritos', async ({ page }) => {
  const suffix = randomUUID().slice(0, 12);
  const username = 'account-client-' + suffix;
  const shop = 'account-shop-' + suffix;
  const password = 'Client-Account-Testing-2026!';
  const { users, addresses, favorites, close } = await connectQaDatabase();
  const image = await sharp({
    create: { width: 32, height: 32, channels: 3, background: '#20543d' },
  })
    .webp()
    .toBuffer();
  const client = await users.insertOne({
    name: 'Cliente QA',
    lastName: 'Apellido QA',
    phone: '8095550100',
    username,
    email: username + '@example.test',
    passwordHash: await hashPassword(password),
    role: 'Client',
    active: true,
    image,
  });
  const commerce = await users.insertOne({
    name: 'Comercio favorito QA',
    username: shop,
    email: shop + '@example.test',
    role: 'Commerce',
    active: true,
    image,
  });
  try {
    await favorites.insertOne({ clientId: client.insertedId, commerceId: commerce.insertedId });
    await page.goto('/');
    await page.getByLabel('Correo o nombre de usuario').fill(username);
    await page.locator('#password').fill(password);
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();
    await page.getByRole('link', { name: 'Mi perfil', exact: true }).click();
    await captureScreen(page, 'cliente-perfil');
    await expect(page.getByLabel('Apellido')).toHaveValue('Apellido QA');
    await page.getByLabel('Nombre', { exact: true }).fill('Nombre editado');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(page.getByLabel('Nombre', { exact: true })).toHaveValue('Nombre editado');
    await expect(page.getByRole('status')).toContainText('Tus datos se guardaron correctamente');
    await captureScreen(page, 'cliente-perfil-guardado');
    await page.reload();
    await expect(page.getByText('Tus datos se guardaron correctamente')).toHaveCount(0);
    await page.getByRole('link', { name: 'Mis direcciones' }).click();
    await page.getByRole('link', { name: 'Nueva dirección' }).click();
    await captureScreen(page, 'cliente-direccion-formulario');
    await page.getByLabel('Nombre de la dirección').fill('Casa QA');
    await page.getByLabel('Descripción').fill('Calle de prueba');
    await page.getByRole('button', { name: 'Crear dirección' }).click();
    await expect(page.getByRole('heading', { name: 'Casa QA' })).toBeVisible();
    await captureScreen(page, 'cliente-direcciones');
    await page.getByRole('link', { name: 'Editar' }).click();
    await expect(page.getByLabel('Descripción')).toHaveValue('Calle de prueba');
    await page.getByLabel('Nombre de la dirección').fill('Trabajo QA');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(page.getByRole('heading', { name: 'Trabajo QA' })).toBeVisible();
    await page.getByRole('link', { name: 'Eliminar' }).click();
    await captureScreen(page, 'cliente-direccion-confirmacion');
    await page.getByRole('link', { name: 'Cancelar' }).click();
    await expect(page.getByRole('heading', { name: 'Trabajo QA' })).toBeVisible();
    await page.getByRole('link', { name: 'Eliminar' }).click();
    await page.getByRole('button', { name: 'Confirmar eliminación' }).click();
    await expect(page.getByRole('heading', { name: 'No hay direcciones' })).toBeVisible();
    await captureScreen(page, 'cliente-direcciones-vacias');
    expect(await addresses.countDocuments({ clientId: client.insertedId })).toBe(0);
    await page.getByRole('link', { name: 'Mis favoritos' }).click();
    await captureScreen(page, 'cliente-favoritos');
    await page.getByRole('link', { name: /Comercio favorito QA.*Ver catálogo/ }).click();
    await expect(page.getByRole('heading', { name: 'Comercio favorito QA' })).toBeVisible();
    await users.updateOne({ _id: commerce.insertedId }, { $set: { active: false } });
    await page.getByRole('link', { name: 'Mis favoritos' }).click();
    await expect(page.getByText('No disponible', { exact: true })).toBeVisible();
    const catalog = page.getByRole('link', { name: /Comercio favorito QA.*Ver catálogo/ });
    await expect(catalog).toHaveCount(0);
    await captureScreen(page, 'cliente-favoritos-suspendido');
    await page.getByRole('link', { name: 'Quitar Comercio favorito QA de favoritos' }).click();
    await page.getByRole('button', { name: 'Confirmar retiro' }).click();
    await expect(page.getByRole('heading', { name: 'No hay favoritos' })).toBeVisible();
    await captureScreen(page, 'cliente-favoritos-vacio');
    expect(await favorites.countDocuments({ clientId: client.insertedId })).toBe(0);
    const metrics = await page
      .locator('body')
      .evaluate((body) => ({ scroll: body.scrollWidth, width: body.clientWidth }));
    expect(metrics.scroll).toBeLessThanOrEqual(metrics.width + 1);
  } finally {
    try {
      await addresses.deleteMany({ clientId: client.insertedId });
      await favorites.deleteMany({ clientId: client.insertedId });
      await users.deleteMany({ _id: { $in: [client.insertedId, commerce.insertedId] } });
    } finally {
      await close();
    }
  }
});
