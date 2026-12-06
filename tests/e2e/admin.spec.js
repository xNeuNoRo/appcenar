import { captureScreen } from './visual.fixture.js';
import { randomUUID, randomInt } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { connectQaDatabase } from './database.fixture.js';
import { hashPassword } from '../../src/modules/auth/password.js';

test('administración: navegación, creación, edición, confirmación y estado', async ({
  page,
  isMobile,
}) => {
  const suffix = randomUUID().slice(0, 12);
  const actor = 'admin-e2e-' + suffix;
  const target = 'target-e2e-' + suffix;
  const password = 'Admin-Testing-2026!';
  const nationalId = String(randomInt(10000000000, 99999999999));
  const { users, close } = await connectQaDatabase();
  try {
    await users.insertOne({
      name: 'Administrador QA',
      username: actor,
      email: actor + '@example.test',
      passwordHash: await hashPassword(password),
      role: 'Admin',
      active: true,
      createdAt: new Date(),
    });
    await page.goto('/');
    await page.getByLabel('Correo o nombre de usuario').fill(actor);
    await page.locator('#password').fill(password);
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();
    await expect(page).toHaveURL('/admin');
    await page.getByRole('link', { name: 'Administradores', exact: true }).last().click();
    await page.getByRole('link', { name: 'Nuevo administrador' }).click();
    await captureScreen(page, 'admin-crear');
    await page.getByLabel('Nombre', { exact: true }).fill('Nuevo QA');
    await page.getByLabel('Apellido').fill('Prueba');
    await page.getByLabel('Cédula').fill(nationalId);
    await page.getByLabel('Correo electrónico').fill(target + '@example.test');
    await page.getByLabel('Nombre de usuario').fill(target);
    await page.locator('#password').fill(password);
    await page.getByLabel('Confirmar contraseña').fill(password);
    await page.getByRole('button', { name: 'Crear administrador' }).click();
    await expect(page).toHaveURL('/admin/administrators');
    await expect(page.getByText('Administrador creado.')).toBeVisible();

    const tableRegion = page.locator('.ac-table-scroll');
    await expect(tableRegion).toHaveAttribute('role', 'region');
    await expect(tableRegion).toHaveAttribute('aria-label', /Tabla de/);
    await tableRegion.focus();
    await expect(tableRegion).toBeFocused();
    if (isMobile) {
      expect(
        await tableRegion.evaluate((element) => element.scrollWidth > element.clientWidth),
      ).toBe(true);
    }
    const row = page.getByRole('row').filter({ hasText: target });
    await expect(row).toBeVisible();
    const own = page.getByRole('row').filter({ hasText: actor });
    await expect(own.getByRole('link', { name: 'Editar' })).toHaveCount(0);
    await page.getByLabel('Buscar cuenta').fill(suffix);
    await page.getByRole('button', { name: 'Buscar', exact: true }).click();
    await row.getByRole('link', { name: 'Editar' }).click();
    await captureScreen(page, 'admin-editar-administrador');
    await expect(page.locator('.ac-nav a[href="/admin/administrators"]')).toHaveAttribute(
      'aria-current',
      'page',
    );
    await page.getByLabel('Nombre', { exact: true }).fill('Editado QA');
    await page.locator('#password').fill(password);
    await page.getByLabel('Confirmar contraseña').fill(password);
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(row).toContainText('Editado QA');
    await expect(page.getByLabel('Buscar cuenta')).toHaveValue(suffix);
    await expect(page.getByText('Administrador actualizado.')).toBeVisible();
    await row.getByRole('link', { name: 'Inactivar', exact: true }).click();
    await captureScreen(page, 'admin-confirmar-estado');
    await page.getByRole('link', { name: 'Cancelar' }).click();
    await expect(row).toContainText('Activo');
    await row.getByRole('link', { name: 'Inactivar', exact: true }).click();
    await page.getByRole('button', { name: 'Confirmar' }).click();
    await expect(row.getByRole('link', { name: 'Activar', exact: true })).toBeVisible();
    expect((await users.findOne({ username: target }))?.active).toBe(false);

    const metrics = await page
      .locator('body')
      .evaluate((body) => ({ scroll: body.scrollWidth, width: body.clientWidth }));
    expect(metrics.scroll).toBeLessThanOrEqual(metrics.width + 1);
    await page
      .getByRole('navigation', { name: 'Navegación del espacio' })
      .getByRole('link', { name: 'Configuración' })
      .click();
    await page.getByRole('link', { name: 'Editar configuración' }).click();
    await captureScreen(page, 'admin-itbis');
    await expect(page.getByLabel('ITBIS (%)')).not.toHaveValue('');
    await expect(page.getByLabel('ITBIS (%)')).toHaveAccessibleDescription(
      'Entre 0 y 100, con hasta dos decimales.',
    );
  } finally {
    try {
      await users.deleteMany({ username: { $in: [actor, target] } });
    } finally {
      await close();
    }
  }
});
