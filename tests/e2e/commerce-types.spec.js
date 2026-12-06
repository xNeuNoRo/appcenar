import { captureScreen } from './visual.fixture.js';
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { connectQaDatabase } from './database.fixture.js';
import { hashPassword } from '../../src/modules/auth/password.js';

test('tipos de comercio: creación, edición, cancelación y eliminación', async ({ page }) => {
  const suffix = randomUUID().slice(0, 12);
  const username = 'types-e2e-' + suffix;
  const name = 'Tipo QA ' + suffix;
  const updatedName = 'Tipo editado ' + suffix;
  const password = 'Commerce-Type-Testing-2026!';
  const { users, commerceTypes, close } = await connectQaDatabase();
  try {
    await users.insertOne({
      name: 'Administrador QA',
      username,
      email: username + '@example.test',
      passwordHash: await hashPassword(password),
      role: 'Admin',
      active: true,
      createdAt: new Date(),
    });
    const icon = await sharp({
      create: { width: 32, height: 32, channels: 3, background: '#20543d' },
    })
      .png()
      .toBuffer();

    await page.goto('/');
    await page.getByLabel('Correo o nombre de usuario').fill(username);
    await page.locator('#password').fill(password);
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();
    await expect(page).toHaveURL('/admin');
    await page.getByRole('link', { name: 'Tipos de comercio', exact: true }).last().click();
    await page.getByRole('link', { name: 'Nuevo tipo de comercio' }).click();
    await captureScreen(page, 'admin-tipo-formulario');
    await page.getByLabel('Nombre', { exact: true }).fill(name);
    await page.getByLabel('Descripción').fill('Descripción de prueba');
    await page.locator('#icon').setInputFiles({
      name: 'icon.png',
      mimeType: 'image/png',
      buffer: icon,
    });
    const preview = page.getByRole('img', { name: 'Vista previa de la imagen seleccionada' });
    await expect(preview).toBeVisible();
    await page.getByRole('button', { name: 'Crear tipo de comercio' }).click();
    await expect(page).toHaveURL('/admin/commerce-types');
    await captureScreen(page, 'admin-tipos');
    const row = page.getByRole('row').filter({ hasText: name });
    await expect(row).toBeVisible();
    await page.getByLabel('Buscar por nombre').fill(suffix);
    await page.getByRole('button', { name: 'Buscar', exact: true }).click();
    await row.getByRole('link', { name: 'Editar' }).click();
    await expect(page.getByRole('img', { name: 'Icono actual' })).toBeVisible();
    await page.getByLabel('Nombre', { exact: true }).fill(updatedName);
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    const updated = page.getByRole('row').filter({ hasText: updatedName });
    await expect(updated).toBeVisible();
    await expect(page.getByLabel('Buscar por nombre')).toHaveValue(suffix);
    await captureScreen(page, 'admin-tipos-filtrados');
    await updated.getByRole('link', { name: 'Eliminar' }).click();
    await captureScreen(page, 'admin-tipo-confirmacion');
    await page.getByRole('link', { name: 'Cancelar' }).click();
    await expect(updated).toBeVisible();
    await updated.getByRole('link', { name: 'Eliminar' }).click();
    await page.getByRole('button', { name: 'Confirmar eliminación' }).click();
    await expect(page).toHaveURL('/admin/commerce-types?q=' + suffix);
    await expect(updated).toHaveCount(0);
    await expect(page.getByText('Tipo de comercio y sus dependencias eliminados.')).toBeVisible();
    expect(await commerceTypes.findOne({ name: updatedName })).toBeNull();

    const metrics = await page
      .locator('body')
      .evaluate((body) => ({ scroll: body.scrollWidth, width: body.clientWidth }));
    expect(metrics.scroll).toBeLessThanOrEqual(metrics.width + 1);
  } finally {
    try {
      await users.deleteOne({ username });
      await commerceTypes.deleteMany({ name: { $in: [name, updatedName] } });
    } finally {
      await close();
    }
  }
});
