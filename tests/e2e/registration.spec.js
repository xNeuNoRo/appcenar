import { captureScreen } from './visual.fixture.js';
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { connectQaDatabase } from './database.fixture.js';

test('registro personal completo con foto y confirmación de cuenta inactiva', async ({ page }) => {
  const username = 'reg-e2e-' + randomUUID().slice(0, 12);
  const email = username + '@example.test';
  const password = 'Registration-2026!';
  const image = await sharp({
    create: { width: 40, height: 40, channels: 3, background: '#20543d' },
  })
    .png()
    .toBuffer();

  const { users, close } = await connectQaDatabase();
  try {
    await page.goto('/');
    await page.getByRole('link', { name: 'Crear cuenta personal' }).click();
    await captureScreen(page, 'registro-personal');
    await expect(page.getByRole('heading', { name: 'Crea tu cuenta' })).toBeVisible();
    await page.getByRole('button', { name: 'Continuar' }).click();
    await expect(page.getByText('Paso 1 de 2')).toBeVisible();
    await page.getByRole('radio', { name: /Delivery/ }).check();
    await page.getByLabel('Nombre', { exact: true }).fill('Ana');
    await page.getByLabel('Apellido').fill('Prueba');
    await page.getByLabel('Teléfono').fill('8095550123');
    await page
      .getByLabel('Foto de perfil')
      .setInputFiles({ name: 'profile.png', mimeType: 'image/png', buffer: image });
    await expect(page.locator('[data-image-preview] img')).toBeVisible();
    await page.getByRole('button', { name: 'Continuar' }).click();
    await expect(page.getByText('Paso 2 de 2')).toBeVisible();
    await page.getByRole('button', { name: 'Anterior' }).click();
    await expect(page.getByLabel('Nombre', { exact: true })).toHaveValue('Ana');
    await expect(page.getByRole('radio', { name: /Delivery/ })).toBeChecked();
    await expect(page.locator('[data-image-preview] img')).toBeVisible();
    await page.getByRole('button', { name: 'Continuar' }).click();
    await page.getByLabel('Correo electrónico').fill(email);
    await page.getByLabel('Nombre de usuario').fill(username);
    await page.locator('#password').fill(password);
    await page.getByLabel('Confirmar contraseña').fill('No coincide');
    await expect(page.locator('[data-password-match]')).toHaveAttribute('data-satisfied', 'false');
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    await expect(page).toHaveURL('/register');
    expect(await users.countDocuments({ email })).toBe(0);
    await page.getByLabel('Confirmar contraseña').fill(password);
    await expect(page.locator('[data-password-length]')).toHaveAttribute('data-satisfied', 'true');
    await expect(page.locator('[data-password-match]')).toHaveAttribute('data-satisfied', 'true');
    await captureScreen(page, 'registro-personal-acceso');
    const dimensions = await page
      .locator('body')
      .evaluate((body) => ({ scroll: body.scrollWidth, width: body.clientWidth }));
    expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.width + 1);
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    await expect(page).toHaveURL('/register/complete');
    await captureScreen(page, 'registro-confirmado');
    await expect(page.getByRole('heading', { name: 'Registro recibido' })).toBeVisible();
    const user = await users.findOne({ email });
    expect(user?.role).toBe('Delivery');
    expect(user?.active).toBe(false);
    await page.getByRole('link', { name: 'Volver al inicio de sesión' }).click();
    await page.getByLabel('Correo o nombre de usuario').fill(email);
    await page.locator('#password').fill(password);
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();
    await expect(page.getByRole('alert')).toContainText('Tu cuenta está inactiva');
  } finally {
    try {
      await users.deleteOne({ email });
    } finally {
      await close();
    }
  }
});

test('registro comercial con tipo real, horario y logo', async ({ page }) => {
  const suffix = randomUUID().slice(0, 12);
  const email = 'commerce-e2e-' + suffix + '@example.test';
  const password = 'Registration-2026!';
  const image = await sharp({
    create: { width: 40, height: 40, channels: 3, background: '#20543d' },
  })
    .png()
    .toBuffer();
  const typeName = 'Tipo E2E ' + suffix;

  const { users, commerceTypes, close } = await connectQaDatabase();
  try {
    const type = await commerceTypes.insertOne({
      name: typeName,
      description: 'Tipo de prueba',
      icon: await sharp(image).webp().toBuffer(),
    });
    await page.goto('/');
    await page.getByRole('link', { name: 'Registrar mi comercio' }).click();
    await captureScreen(page, 'registro-comercio');
    await expect(page.getByRole('heading', { name: 'Registra tu comercio' })).toBeVisible();
    await page.getByLabel('Nombre del comercio').fill('Comercio QA');
    await page.getByLabel('Tipo de comercio').selectOption({ label: typeName });
    await page.getByLabel('Hora de apertura').fill('08:00');
    await page.getByLabel('Hora de cierre').fill('22:00');
    await page.getByLabel('Teléfono').fill('8095550123');
    await page
      .getByLabel('Logo del comercio')
      .setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: image });
    await page.getByRole('button', { name: 'Continuar' }).click();
    await expect(page.getByText('Paso 2 de 2')).toBeVisible();
    await page.getByLabel('Correo electrónico').fill(email);
    await page.locator('#password').fill(password);
    await page.getByLabel('Confirmar contraseña').fill(password);
    await captureScreen(page, 'registro-comercio-acceso');
    const metrics = await page
      .locator('body')
      .evaluate((body) => ({ scroll: body.scrollWidth, width: body.clientWidth }));
    expect(metrics.scroll).toBeLessThanOrEqual(metrics.width + 1);
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    await expect(page).toHaveURL('/register/complete');
    await expect(page.getByRole('heading', { name: 'Registro recibido' })).toBeVisible();

    const user = await users.findOne({ email });
    expect(user?.role).toBe('Commerce');
    expect(user?.active).toBe(false);
    expect(String(user?.commerceType)).toBe(String(type.insertedId));
    expect(user?.openingTime).toBe('08:00');
    expect(user?.closingTime).toBe('22:00');
  } finally {
    try {
      await users.deleteOne({ email });
      await commerceTypes.deleteOne({ name: typeName });
    } finally {
      await close();
    }
  }
});

test('registro personal completo sin JavaScript', async ({ browser, baseURL }) => {
  const username = 'reg-fallback-' + randomUUID().slice(0, 12);
  const email = username + '@example.test';
  const password = 'Registration-2026!';
  const { users, close } = await connectQaDatabase();
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
  try {
    const image = await sharp({
      create: { width: 40, height: 40, channels: 3, background: '#20543d' },
    })
      .png()
      .toBuffer();
    const page = await context.newPage();
    await page.goto('/register');
    await page.getByRole('radio', { name: /Cliente/ }).check();
    await page.getByLabel('Nombre', { exact: true }).fill('Ana');
    await page.getByLabel('Apellido').fill('Prueba');
    await page.getByLabel('Teléfono').fill('8095550123');
    await page
      .getByLabel('Foto de perfil')
      .setInputFiles({ name: 'profile.png', mimeType: 'image/png', buffer: image });
    await page.getByLabel('Correo electrónico').fill(email);
    await page.getByLabel('Nombre de usuario').fill(username);
    await page.locator('#password').fill(password);
    await page.getByLabel('Confirmar contraseña').fill(password);
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    await expect(page).toHaveURL('/register/complete');
    const user = await users.findOne({ email });
    expect(user?.role).toBe('Client');
    expect(user?.active).toBe(false);
  } finally {
    try {
      await context.close();
      await users.deleteOne({ email });
    } finally {
      await close();
    }
  }
});
