import { expect, test } from '@playwright/test';

/**
 * Conserva evidencia de pantallas reales de QA, sin datos ni credenciales productivos.
 * @param {import('@playwright/test').Page} page
 * @param {string} name
 */
export async function captureScreen(page, name) {
  await expect(page.locator('main')).toBeVisible();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const size = await page.locator('body').evaluate((body) => ({
    scroll: body.scrollWidth,
    width: body.clientWidth,
  }));
  expect(size.scroll).toBeLessThanOrEqual(size.width + 1);
  await test.info().attach(name, {
    body: await page.screenshot({ fullPage: true, animations: 'disabled' }),
    contentType: 'image/png',
  });
}
