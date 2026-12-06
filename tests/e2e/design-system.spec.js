import { captureScreen } from './visual.fixture.js';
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

test('la biblioteca verifica componentes reales, contraste y adaptación responsive', async ({
  page,
  isMobile,
}) => {
  /** @type {string[]} */
  const problems = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('response', (response) => {
    if (response.status() >= 400) problems.push(response.url());
  });
  await page.goto('/ui/components');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByLabel('Nombre', { exact: true })).toBeEditable();
  await expect(page.getByLabel('Correo electrónico')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByLabel('Correo electrónico')).toHaveAccessibleDescription(
    'Introduce un correo válido. Solo se utiliza para tu cuenta.',
  );
  await expect(page.locator('[data-status-samples] .ac-status')).toHaveCount(6);
  await expect(page.locator('.ac-metric')).toHaveCount(3);
  await expect(page.getByRole('button', { name: 'No disponible' })).toBeDisabled();

  const statusSamples = page.locator('[data-status-samples] .ac-status');
  const contrast = await statusSamples.evaluateAll((elements) => {
    /** @param {string} color */
    function luminance(color) {
      const channels = (color.match(/\d+(?:\.\d+)?/g) ?? []).slice(0, 3).map(Number);
      const linear = channels.map((channel) => {
        const value = channel / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
    }
    return elements.map((element) => {
      const style = element.ownerDocument.defaultView?.getComputedStyle(element);
      if (!style) throw new Error('No se pudo consultar el estilo calculado.');
      const values = [luminance(style.color), luminance(style.backgroundColor)];
      return (Math.max(...values) + 0.05) / (Math.min(...values) + 0.05);
    });
  });
  for (const ratio of contrast) expect(ratio).toBeGreaterThanOrEqual(4.5);
  const widths = isMobile ? [320, 390, 768] : [1024, 1440];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    await captureScreen(page, 'sistema-visual-' + width);
  }
  await page.getByLabel('Nombre', { exact: true }).focus();
  await expect(page.getByLabel('Nombre', { exact: true })).toHaveCSS('outline-style', 'solid');
  await page.getByRole('link', { name: 'Continuar' }).click();
  await expect(page).toHaveURL(/#empty-sample$/);
  await expect(page.getByRole('heading', { name: 'Todavía no hay productos' })).toBeVisible();
  expect(problems).toEqual([]);
});
