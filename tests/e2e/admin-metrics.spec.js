import { captureScreen } from './visual.fixture.js';
import { randomUUID } from 'node:crypto';
import { ObjectId } from 'mongodb';
import { expect, test } from '@playwright/test';
import { connectQaDatabase } from './database.fixture.js';
import { hashPassword } from '../../src/modules/auth/password.js';

test('administración muestra indicadores reales y conteos de pedidos por rol', async ({ page }) => {
  const suffix = randomUUID().slice(0, 12);
  const password = 'Admin-Metrics-Browser-2026!';
  const { users, orders, close } = await connectQaDatabase();
  const username = 'metrics-admin-' + suffix;
  const actor = new ObjectId();
  const client = new ObjectId();
  const commerce = new ObjectId();
  const rider = new ObjectId();
  const ids = [actor, client, commerce, rider];
  try {
    const passwordHash = await hashPassword(password);
    await users.insertMany(
      [
        { _id: actor, role: 'Admin', username, name: 'Admin métricas QA' },
        {
          _id: client,
          role: 'Client',
          username: 'metrics-client-' + suffix,
          name: 'Cliente métricas QA',
        },
        {
          _id: commerce,
          role: 'Commerce',
          username: 'metrics-shop-' + suffix,
          name: 'Comercio métricas QA',
        },
        {
          _id: rider,
          role: 'Delivery',
          username: 'metrics-rider-' + suffix,
          name: 'Delivery métricas QA',
        },
      ].map((user) => ({
        ...user,
        email: user.username + '@example.test',
        passwordHash,
        active: true,
        createdAt: new Date(),
      })),
    );
    const data = {
      clientId: client,
      commerceId: commerce,
      deliveryId: rider,
      commerceName: 'Comercio métricas QA',
      itemCount: 1,
      subtotalCents: 100,
      itbisBasisPoints: 1800,
      itbisAmountCents: 18,
      totalCents: 118,
      createdAt: new Date(),
    };
    await orders.insertMany([
      { ...data, status: 'completed' },
      { ...data, status: 'in_progress' },
    ]);
    await page.goto('/');
    await page.getByLabel('Correo o nombre de usuario').fill(username);
    await page.locator('#password').fill(password);
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();
    await expect(page).toHaveURL('/admin');
    await captureScreen(page, 'admin-dashboard');
    const accounts = page.locator('.ac-admin-account-card');
    await expect(accounts).toHaveCount(3);
    const clients = accounts.filter({ hasText: 'Clientes' });
    await clients.getByRole('link', { name: 'Activos', exact: true }).click();
    await expect(page).toHaveURL('/admin/clients?state=active');
    await expect(page.getByLabel('Estado', { exact: true })).toHaveValue('active');
    await page.getByLabel('Buscar cuenta').fill('metrics-client-' + suffix);
    await page.getByRole('button', { name: 'Buscar', exact: true }).click();
    const filteredRow = page.getByRole('row').filter({ hasText: 'metrics-client-' + suffix });
    await expect(filteredRow).toHaveCount(1);
    await captureScreen(page, 'admin-directorio-filtrado');
    await page.getByRole('link', { name: 'Volver al dashboard' }).click();
    await expect(page.locator('[data-metric]')).toHaveCount(9);
    for (const metric of await page.locator('[data-metric]').all()) {
      await expect(metric).toHaveText(/^\d+$/);
    }
    expect(
      Number(await page.locator('[data-metric="orders"]').textContent()),
    ).toBeGreaterThanOrEqual(2);
    const metrics = await page.locator('body').evaluate((body) => ({
      scroll: body.scrollWidth,
      width: body.clientWidth,
    }));
    expect(metrics.scroll).toBeLessThanOrEqual(metrics.width + 1);
    for (const { path, email, count } of [
      { path: 'clients', email: 'metrics-client-' + suffix, count: '2' },
      { path: 'commerces', email: 'metrics-shop-' + suffix, count: '2' },
      { path: 'deliveries', email: 'metrics-rider-' + suffix, count: '1' },
    ]) {
      await page.goto('/admin/' + path);
      await captureScreen(page, 'admin-directorio-' + path);
      const row = page.getByRole('row').filter({ hasText: email + '@example.test' });
      await expect(row.locator('[data-order-count]')).toHaveText(count);
      await expect(row.locator('.ac-status')).toHaveCSS('white-space', 'nowrap');
      const action = row.locator('.ac-table-actions .btn');
      expect((await action.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    }
    await expect(page.getByRole('columnheader', { name: 'Entregados' })).toBeVisible();
  } finally {
    try {
      await orders.deleteMany({ clientId: client });
      await users.deleteMany({ _id: { $in: ids } });
    } finally {
      await close();
    }
  }
});
