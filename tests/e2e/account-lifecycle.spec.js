import { captureScreen } from './visual.fixture.js';
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { connectQaDatabase } from './database.fixture.js';
import { latestAccountLink } from '../support/mailpit.js';

test('registro, activación por correo y restablecimiento real en navegador', async ({
  page,
  baseURL,
}) => {
  const username = 'lifecycle-e2e-' + randomUUID().slice(0, 12);
  const email = username + '@example.test';
  const password = 'Lifecycle-2026!';
  const newPassword = 'New-Lifecycle-2026!';
  const image = await sharp({
    create: { width: 40, height: 40, channels: 3, background: '#20543d' },
  })
    .png()
    .toBuffer();
  const { users, close } = await connectQaDatabase();
  try {
    await page.goto('/register');
    await page.getByRole('radio', { name: /Cliente/ }).check();
    await page.getByLabel('Nombre', { exact: true }).fill('Ana');
    await page.getByLabel('Apellido').fill('QA');
    await page.getByLabel('Teléfono').fill('8095550123');
    await page
      .getByLabel('Foto de perfil')
      .setInputFiles({ name: 'profile.png', mimeType: 'image/png', buffer: image });
    await page.getByRole('button', { name: 'Continuar' }).click();
    await page.getByLabel('Correo electrónico').fill(email);
    await page.getByLabel('Nombre de usuario').fill(username);
    await page.locator('#password').fill(password);
    await page.getByLabel('Confirmar contraseña').fill(password);
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    await expect(page).toHaveURL('/register/complete');

    const activation = await latestAccountLink(email, 'activate');
    expect(activation.origin).toBe(baseURL);
    await page.goto(activation.pathname + activation.search);
    await captureScreen(page, 'activar-cuenta');
    await page.getByRole('button', { name: 'Activar cuenta' }).click();
    await expect(page.getByRole('heading', { name: 'Cuenta activada' })).toBeVisible();
    await captureScreen(page, 'activacion-exitosa');
    await page.goto(activation.pathname + activation.search);
    await expect(page.getByRole('heading', { name: 'Enlace no disponible' })).toBeVisible();
    await captureScreen(page, 'enlace-no-disponible');
    await page.getByRole('link', { name: 'Volver al inicio de sesión' }).click();
    await page.getByRole('link', { name: 'Restablecer contraseña' }).click();
    await captureScreen(page, 'solicitar-recuperacion');
    await page.getByLabel('Correo o nombre de usuario').fill(email);
    await page.getByRole('button', { name: 'Enviar enlace' }).click();
    await expect(page.getByRole('status')).toContainText('Si la cuenta existe');
    await captureScreen(page, 'solicitud-recibida');

    const reset = await latestAccountLink(email, 'reset-password');
    expect(reset.origin).toBe(baseURL);
    await page.goto(reset.pathname + reset.search);
    await captureScreen(page, 'recuperar-contrasena');
    await page.locator('#password').fill(newPassword);
    await page.getByLabel('Confirmar contraseña').fill(newPassword);
    await page.getByRole('button', { name: 'Guardar nueva contraseña' }).click();
    await expect(page.getByRole('heading', { name: 'Contraseña actualizada' })).toBeVisible();
    await captureScreen(page, 'contrasena-actualizada');
    await page.getByRole('link', { name: 'Volver al inicio de sesión' }).click();
    await page.getByLabel('Correo o nombre de usuario').fill(username);
    await page.locator('#password').fill(newPassword);
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();
    await expect(page).toHaveURL('/client');
    await expect(page.getByRole('heading', { name: 'Hola, Ana.' })).toBeVisible();
  } finally {
    try {
      await users.deleteOne({ email });
    } finally {
      await close();
    }
  }
});
