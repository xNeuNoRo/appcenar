import { expect, test } from '@playwright/test';

/**
 * Evidencia de QA: movimiento reducido desde el inicio de la navegación.
 * La captura de viewport conserva la navegación fija; la de página completa
 * la sitúa al final del documento únicamente durante la captura.
 * @param {import('@playwright/test').Page} page
 * @param {string} name
 */
export async function captureScreen(page, name) {
  await expect(page.locator('main')).toBeVisible();
  await page.evaluate(async () => {
    await globalThis.document.fonts.ready;
  });
  const size = await page.locator('body').evaluate((body) => ({
    scroll: body.scrollWidth,
    width: body.clientWidth,
  }));
  expect(size.scroll).toBeLessThanOrEqual(size.width + 1);
  const personalMobile = await page.locator('body').evaluate((body) => {
    const nav = body.querySelector('.ac-personal-navigation');
    return nav && body.ownerDocument.defaultView?.getComputedStyle(nav).position === 'fixed';
  });
  if (personalMobile) {
    await test.info().attach(name + '-viewport', {
      body: await page.screenshot({ animations: 'disabled' }),
      contentType: 'image/png',
    });
  }
  await test.info().attach(name, {
    body: await page.screenshot({
      fullPage: true,
      animations: 'disabled',
      style: personalMobile
        ? 'body.ac-shell-personal { position: relative; } .ac-personal-navigation { position: absolute; }'
        : '',
    }),
    contentType: 'image/png',
  });
}
