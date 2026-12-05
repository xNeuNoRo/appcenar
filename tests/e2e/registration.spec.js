import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { loadEnvironment } from '../../src/config/environment.js';
import { connectDatabase, disconnectDatabase } from '../../src/infrastructure/database/mongoose.js';
import { User } from '../../src/modules/users/user.model.js';

test('registro personal completo con foto y confirmación de cuenta inactiva', async ({ page }) => {
  const config = loadEnvironment();
  expect(config.environment).toBe('qa');
  const username = 'reg-e2e-' + randomUUID().slice(0, 12);
  const email = username + '@example.test';
  const password = 'Registration-2026!';
  const image = await sharp({ create: { width: 40, height: 40, channels: 3, background: '#20543d' } }).png().toBuffer();

  await connectDatabase(config);
  try {
    await page.goto('/');
    await page.getByRole('link', { name: 'Crear cuenta personal' }).click();
    await expect(page.getByRole('heading', { name: 'Crea tu cuenta' })).toBeVisible();
    await page.getByLabel('Tipo de cuenta').selectOption('Delivery');
    await page.getByLabel('Nombre', { exact: true }).fill('Ana');
    await page.getByLabel('Apellido').fill('Prueba');
    await page.getByLabel('Teléfono').fill('8095550123');
    await page.getByLabel('Foto de perfil').setInputFiles({ name: 'profile.png', mimeType: 'image/png', buffer: image });
    await page.getByLabel('Correo electrónico').fill(email);
    await page.getByLabel('Nombre de usuario').fill(username);
    await page.locator('#password').fill(password);
    await page.getByLabel('Confirmar contraseña').fill(password);
    const dimensions = await page.locator('body').evaluate((body) => ({ scroll: body.scrollWidth, width: body.clientWidth }));
    expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.width + 1);
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    await expect(page).toHaveURL('/register/complete');
    await expect(page.getByRole('heading', { name: 'Registro recibido' })).toBeVisible();
    const user = await User.findOne({ email }).lean().exec();
    expect(user?.role).toBe('Delivery');
    expect(user?.active).toBe(false);
    await page.getByRole('link', { name: 'Volver al inicio de sesión' }).click();
    await page.getByLabel('Correo o nombre de usuario').fill(email);
    await page.locator('#password').fill(password);
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();
    await expect(page.getByRole('alert')).toContainText('Tu cuenta está inactiva');
  } finally {
    try {
      await User.deleteOne({ email });
    } finally {
      await disconnectDatabase();
    }
  }
});
