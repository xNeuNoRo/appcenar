import { expect, test } from '@playwright/test';

test('las cuatro referencias son navegables, sin recursos fallidos ni desbordamiento', async ({
  page,
  isMobile,
}) => {
  /** @type {string[]} */
  const problems = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('requestfailed', (request) => problems.push(request.url()));
  page.on('response', (response) => {
    if (response.status() >= 400) problems.push(response.url());
  });

  for (const role of ['client', 'commerce', 'delivery', 'admin']) {
    await page.goto('/ui/' + role);
    const motion = await page.evaluate(() => typeof Reflect.get(globalThis, 'Motion')?.animate);
    expect(motion).toBe('function');
    await expect(page.getByText('Vista de diseño', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByLabel('Búsqueda de ejemplo')).toBeVisible();
    const nav = page.locator('details[data-responsive-nav]');
    if (role === 'commerce' || role === 'admin') {
      if (isMobile) {
        await expect(nav).not.toHaveAttribute('open', '');
        await nav.locator('summary').click();
      }
      await expect(nav).toHaveAttribute('open', '');
    }
    await expect(page.getByRole('navigation', { name: 'Navegación del espacio' })).toBeVisible();
    const metrics = await page.locator('body').evaluate((body) => ({
      scroll: body.scrollWidth,
      width: body.clientWidth,
      images: [...body.querySelectorAll('img')].every(
        (img) => img.complete && img.naturalWidth > 0,
      ),
    }));
    expect(metrics.scroll).toBeLessThanOrEqual(metrics.width + 1);
    expect(metrics.images).toBe(true);
    await page.getByRole('link', { name: 'Ver estado vacío' }).click();
    await expect(page.getByRole('heading', { name: 'Todavía no hay resultados' })).toBeVisible();
  }
  expect(problems).toEqual([]);
});

test('el contenido permanece accesible con movimiento reducido', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/ui/client');
  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading).toBeVisible();
  const transform = await page.locator('#overview').evaluate((element) => element.style.transform);
  expect(transform).toBe('');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Saltar al contenido' })).toBeFocused();
});

test('la navegación y el contenido funcionan sin JavaScript', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
  try {
    const page = await context.newPage();
    await page.goto('/ui/admin');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Navegación del espacio' })).toBeVisible();
    await page.getByRole('link', { name: 'Volver a las referencias' }).click();
    await expect(page).toHaveURL('/ui');
  } finally {
    await context.close();
  }
});
