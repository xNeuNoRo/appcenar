import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { captureScreen } from './visual.fixture.js';
import { connectQaDatabase } from './database.fixture.js';
import { hashPassword } from '../../src/modules/auth/password.js';

const roles = [
  { role: 'Client', path: '/client', target: '/client/favorites', count: 5, personal: true },
  { role: 'Commerce', path: '/commerce', target: '/commerce/products', count: 4, personal: false },
  { role: 'Delivery', path: '/delivery', target: '/delivery/profile', count: 2, personal: true },
  { role: 'Admin', path: '/admin', target: '/admin/commerce-types', count: 7, personal: false },
];

for (const model of roles) {
  test(`shell autenticado: ${model.role}`, async ({ page, browser, baseURL, isMobile }) => {
    test.setTimeout(60_000);
    const { users, close } = await connectQaDatabase();
    const username = 'shell-' + randomUUID().slice(0, 12);
    const password = 'Role-Shell-Testing-2026!';
    const image = await sharp({
      create: { width: 32, height: 32, channels: 3, background: '#126348' },
    })
      .webp()
      .toBuffer();

    try {
      await users.insertOne({
        role: model.role,
        username,
        email: username + '@example.test',
        name: 'Nombre de cuenta de prueba con una longitud considerable',
        lastName: 'QA',
        phone: '8095550123',
        image,
        passwordHash: await hashPassword(password),
        active: true,
      });
      await page.goto('/');
      await page.getByLabel('Correo o nombre de usuario').fill(username);
      await page.locator('#password').fill(password);
      await page.getByRole('button', { name: 'Iniciar sesión' }).click();
      await expect(page).toHaveURL(model.path);
      const name = model.personal ? 'Navegación de la cuenta' : 'Navegación del espacio';
      const nav = page.getByRole('navigation', { name });
      await expect(nav.getByRole('link')).toHaveCount(model.count);
      await expect(nav.locator('a[aria-current="page"]')).toHaveAttribute('href', model.path);
      await expect(page.getByRole('main')).toHaveCount(1);
      await expect(page.getByRole('button', { name: 'Cerrar sesión' })).toHaveCount(1);
      const csrf = page.locator('header form[action="/logout"] input[name="_csrf"]');
      await expect(csrf).toHaveValue(/^[a-f0-9]{64}$/);

      const widths = isMobile ? [320, 390, 768] : [1024, 1440];
      for (const width of widths) {
        await page.setViewportSize({ width, height: 900 });
        await expect(nav).toBeVisible();
        const metrics = await nav.evaluate((element) => {
          const main = element.ownerDocument.querySelector('main');
          const navBounds = element.getBoundingClientRect();
          const mainBounds = main?.getBoundingClientRect();
          const links = [...element.querySelectorAll('a')];
          return {
            mainAfterRail: Boolean(mainBounds && mainBounds.left >= navBounds.right),
            bottom: navBounds.bottom,
            viewport: element.ownerDocument.documentElement.clientHeight,
            links: links.map((link) => link.getBoundingClientRect().height),
          };
        });
        for (const height of metrics.links) expect(height).toBeGreaterThanOrEqual(44);
        if (model.personal && width < 768) {
          expect(Math.abs(metrics.bottom - metrics.viewport)).toBeLessThanOrEqual(6);
          const labelsFit = await nav.evaluate((element) =>
            [...element.querySelectorAll('.ac-nav-label-mobile')].every((label) => {
              const link = label.closest('a');
              if (!link) return false;
              const text = label.getBoundingClientRect();
              const bounds = link.getBoundingClientRect();
              return text.left >= bounds.left - 1 && text.right <= bounds.right + 1;
            }),
          );
          expect(labelsFit).toBe(true);
          const reserve = await nav.evaluate((element) => {
            const body = element.ownerDocument.body;
            const style = body.ownerDocument.defaultView?.getComputedStyle(body);
            return Number.parseFloat(style?.paddingBottom ?? '0');
          });
          const bounds = await nav.boundingBox();
          expect(reserve).toBeGreaterThanOrEqual(bounds?.height ?? 0);
        }
        if (!model.personal && width >= 992) expect(metrics.mainAfterRail).toBe(true);
        await captureScreen(page, 'shell-' + model.role.toLowerCase() + '-' + width);
      }

      if (isMobile) await page.setViewportSize({ width: 320, height: 780 });
      await nav.locator('a[href="' + model.target + '"]').click();
      await expect(page).toHaveURL(model.target);
      await expect(nav.locator('a[aria-current="page"]')).toHaveAttribute('href', model.target);
      await captureScreen(page, 'shell-' + model.role.toLowerCase() + '-subruta');

      const context = await browser.newContext({
        baseURL,
        storageState: await page.context().storageState(),
        javaScriptEnabled: false,
        viewport: { width: 320, height: 780 },
      });
      try {
        const fallback = await context.newPage();
        await fallback.goto(model.target);
        const fallbackNav = fallback.getByRole('navigation', { name });
        await expect(fallbackNav.getByRole('link')).toHaveCount(model.count);
        await fallbackNav.locator('a[href="' + model.path + '"]').click();
        await expect(fallback).toHaveURL(model.path);
        await fallback.getByRole('button', { name: 'Cerrar sesión' }).click();
        await expect(fallback).toHaveURL('/');
      } finally {
        await context.close();
      }
    } finally {
      try {
        await users.deleteOne({ username });
      } finally {
        await close();
      }
    }
  });
}
