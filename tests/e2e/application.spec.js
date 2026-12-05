import { expect, test } from '@playwright/test';

test('abre el inicio con Bootstrap local y sin errores de navegador', async ({ page }) => {
  /** @type {string[]} */
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));

  const stylesheet = page.waitForResponse((response) =>
    response.url().endsWith('/assets/bootstrap/css/bootstrap.min.css'),
  );
  const response = await page.goto('/');
  expect(response?.status()).toBe(200);
  expect((await stylesheet).status()).toBe(200);
  await expect(page.getByRole('heading', { name: 'Inicia sesión', exact: true })).toBeVisible();

  const dimensions = await page.locator('body').evaluate((body) => ({
    contentWidth: body.scrollWidth,
    viewportWidth: body.clientWidth,
  }));

  expect(dimensions.contentWidth).toBeLessThanOrEqual(dimensions.viewportWidth + 1);
  expect(errors).toEqual([]);
});

test('muestra la página de error y permite regresar al inicio', async ({ page }) => {
  const response = await page.goto('/missing-page');
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'Página no encontrada' })).toBeVisible();
  await page.getByRole('link', { name: 'Volver al inicio' }).click();
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('heading', { name: 'Inicia sesión', exact: true })).toBeVisible();
});

test('el proceso HTTP y la base QA están disponibles', async ({ request }) => {
  const live = await request.get('/health/live');
  expect(live.status()).toBe(200);
  expect(await live.json()).toEqual({ status: 'ok' });

  const ready = await request.get('/health/ready');
  expect(ready.status()).toBe(200);
  expect(await ready.json()).toEqual({ status: 'ready' });
  expect(ready.headers()['set-cookie']).toBeUndefined();
});
