import { captureScreen } from './visual.fixture.js';
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { connectQaDatabase } from './database.fixture.js';
import { hashPassword } from '../../src/modules/auth/password.js';

test('comercio: perfil y mantenimiento del catálogo', async ({ page }) => {
  const username = 'catalog-e2e-' + randomUUID().slice(0, 12);
  const password = 'Commerce-Catalog-Testing-2026!';
  const { users, categories, products, close } = await connectQaDatabase();
  const image = await sharp({
    create: { width: 32, height: 32, channels: 3, background: '#20543d' },
  })
    .png()
    .toBuffer();
  const { insertedId } = await users.insertOne({
    name: 'Comercio QA',
    username,
    email: username + '@example.test',
    passwordHash: await hashPassword(password),
    role: 'Commerce',
    active: true,
    phone: '8095550100',
    openingTime: '08:00',
    closingTime: '22:00',
    image: await sharp(image).webp().toBuffer(),
  });
  try {
    await page.goto('/');
    await page.getByLabel('Correo o nombre de usuario').fill(username);
    await page.locator('#password').fill(password);
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();
    await expect(page).toHaveURL('/commerce');
    await captureScreen(page, 'comercio-inicio');
    const navigation = page.getByRole('navigation', { name: 'Navegación del espacio' });
    await expect(navigation.getByRole('link', { name: 'Mi perfil' })).toBeVisible();
    await navigation.getByRole('link', { name: 'Mi perfil' }).click();
    await captureScreen(page, 'comercio-perfil');
    await page.getByLabel('Teléfono').fill('8095550199');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(page.getByLabel('Teléfono')).toHaveValue('8095550199');
    await expect(page.getByText('Perfil comercial actualizado.')).toBeVisible();
    await captureScreen(page, 'comercio-perfil-guardado');
    await page.getByRole('link', { name: 'Volver' }).click();
    await navigation.getByRole('link', { name: 'Categorías', exact: true }).click();
    await page.getByRole('link', { name: 'Nueva categoría' }).click();
    await captureScreen(page, 'comercio-categoria-formulario');
    await page.getByLabel('Nombre', { exact: true }).fill('Entradas');
    await page.getByLabel('Descripción').fill('Descripción de prueba');
    await page.getByRole('button', { name: 'Crear categoría' }).click();
    await expect(page.getByRole('row').filter({ hasText: 'Entradas' })).toBeVisible();
    await page.getByLabel('Buscar por nombre').fill('Entradas');
    await page.getByRole('button', { name: 'Buscar', exact: true }).click();
    await captureScreen(page, 'comercio-categorias-filtradas');
    await page.getByRole('link', { name: '0 productos' }).click();
    await expect(page.getByLabel('Categoría', { exact: true })).not.toHaveValue('');
    await page.getByRole('link', { name: 'Nuevo producto' }).click();
    await expect(page.getByLabel('Categoría', { exact: true })).not.toHaveValue('');
    await captureScreen(page, 'comercio-producto-formulario');
    await page.getByLabel('Nombre', { exact: true }).fill('Empanada QA');
    await page.getByLabel('Descripción').fill('Producto de prueba');
    await page.getByLabel('Precio (RD$)').fill('125.50');
    await page.getByLabel('Categoría', { exact: true }).selectOption({ label: 'Entradas' });
    await page
      .locator('#image')
      .setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: image });
    const preview = page.locator('[data-image-preview] img');
    await expect(preview).toBeVisible();
    await page.locator('#image').setInputFiles({
      name: 'oversize.png',
      mimeType: 'image/png',
      buffer: Buffer.alloc(2 * 1024 * 1024 + 1),
    });
    await expect(preview).toBeHidden();
    await expect(page.getByText(/La imagen supera los 2 MB/)).toBeVisible();
    await page
      .locator('#image')
      .setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: image });
    await expect(preview).toBeVisible();
    await page.getByRole('button', { name: 'Crear producto' }).click();
    const row = page.getByRole('row').filter({ hasText: 'Empanada QA' });
    await expect(row).toContainText('125.50');
    const actions = row.locator('.ac-table-actions .btn');
    for (const action of await actions.all()) {
      expect((await action.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    }
    await captureScreen(page, 'comercio-productos-filtrados');
    await page.getByLabel('Buscar por nombre').fill('Empanada');
    await page.getByRole('button', { name: 'Buscar', exact: true }).click();
    await row.getByRole('link', { name: 'Editar' }).click();
    await expect(page.getByRole('img', { name: 'Imagen actual' })).toBeVisible();
    await page.getByLabel('Precio (RD$)').fill('130.00');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(row).toContainText('130.00');
    await expect(page.getByLabel('Buscar por nombre')).toHaveValue('Empanada');
    await row.getByRole('link', { name: 'Eliminar' }).click();
    await captureScreen(page, 'comercio-producto-eliminar');
    await page.getByRole('link', { name: 'Cancelar' }).click();
    await expect(page.getByLabel('Buscar por nombre')).toHaveValue('Empanada');
    await expect(row).toBeVisible();
    await row.getByRole('link', { name: 'Eliminar' }).click();
    await page.getByRole('button', { name: 'Confirmar eliminación' }).click();
    await expect(row).toHaveCount(0);
    await page.goto('/commerce/categories');
    await page
      .getByRole('row')
      .filter({ hasText: 'Entradas' })
      .getByRole('link', { name: 'Eliminar' })
      .click();
    await page.getByRole('button', { name: 'Confirmar eliminación' }).click();
    await expect(page.getByRole('heading', { name: 'No hay categorías' })).toBeVisible();
    expect(await products.countDocuments({ commerceId: insertedId })).toBe(0);
    expect(await categories.countDocuments({ commerceId: insertedId })).toBe(0);
    const metrics = await page
      .locator('body')
      .evaluate((body) => ({ scroll: body.scrollWidth, width: body.clientWidth }));
    expect(metrics.scroll).toBeLessThanOrEqual(metrics.width + 1);
  } finally {
    try {
      await products.deleteMany({ commerceId: insertedId });
      await categories.deleteMany({ commerceId: insertedId });
      await users.deleteOne({ _id: insertedId });
    } finally {
      await close();
    }
  }
});
