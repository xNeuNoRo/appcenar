import { captureScreen } from './visual.fixture.js';
import { expect, test } from '@playwright/test';

test('login prioriza el formulario en móvil y conserva el foco visible por teclado', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await captureScreen(page, 'login');
  const panel = await page.locator('.ac-auth-panel').boundingBox();
  const story = await page.locator('.ac-auth-story').boundingBox();
  expect(panel).not.toBeNull();
  expect(story).not.toBeNull();
  expect(panel?.y ?? 0).toBeLessThan(story?.y ?? 0);
  const size = await page.locator('body').evaluate((body) => ({
    scroll: body.scrollWidth,
    width: body.clientWidth,
  }));
  expect(size.scroll).toBeLessThanOrEqual(size.width + 1);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Saltar al contenido' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main-content')).toBeFocused();
  const field = page.getByLabel('Correo o nombre de usuario');
  await field.focus();
  await expect(field).toHaveCSS('outline-style', 'solid');
  await expect(field).toHaveCSS('outline-width', '3px');
});

test('login y navegación pública permanecen utilizables sin JavaScript', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    baseURL,
    viewport: { width: 320, height: 780 },
  });
  try {
    const page = await context.newPage();
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Inicia sesión' })).toBeVisible();
    await expect(page.getByLabel('Correo o nombre de usuario')).toBeEditable();
    await expect(page.locator('#password')).toBeEditable();
    await expect(page.getByRole('button', { name: 'Mostrar contraseña' })).toBeHidden();
    await page.getByRole('link', { name: 'Crear cuenta personal' }).click();
    await expect(page).toHaveURL('/register');
    await expect(page.getByLabel('Tipo de cuenta')).toBeVisible();
    const size = await page.locator('body').evaluate((body) => ({
      scroll: body.scrollWidth,
      width: body.clientWidth,
    }));
    expect(size.scroll).toBeLessThanOrEqual(size.width + 1);
  } finally {
    await context.close();
  }
});
