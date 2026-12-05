import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';

import { disconnectDatabase } from '../../src/infrastructure/database/mongoose.js';
import { connectQaDatabase } from './database.fixture.js';
import { User } from '../../src/modules/users/user.model.js';
import { USER_ROLE } from '../../src/modules/users/user.constants.js';
import { hashPassword } from '../../src/modules/auth/password.js';

test('login real, visibilidad de contraseña y cierre de sesión', async ({ page }) => {
  const username = 'e2e-' + randomUUID().slice(0, 12);
  const password = 'Testing-Password-2026';

  await connectQaDatabase();
  try {
    await User.create({
      username,
      email: username + '@example.test',
      name: 'Cliente QA',
      passwordHash: await hashPassword(password),
      role: USER_ROLE.CLIENT,
      active: true,
    });

    await page.goto('/');
    const identifier = page.getByLabel('Correo o nombre de usuario');
    const passwordInput = page.locator('#password');
    await expect(identifier).toBeVisible();
    await expect(passwordInput).toBeVisible();
    await identifier.fill(username);
    await passwordInput.fill(password);
    await page.getByRole('button', { name: 'Mostrar contraseña' }).click();
    await expect(passwordInput).toHaveAttribute('type', 'text');
    await page.getByRole('button', { name: 'Ocultar contraseña' }).click();
    await expect(passwordInput).toHaveAttribute('type', 'password');

    await page.getByRole('button', { name: 'Iniciar sesión' }).click();
    await expect(page).toHaveURL('/client');
    await expect(page.getByRole('heading', { name: 'Hola, Cliente QA.' })).toBeVisible();
    await page.goto('/login');
    await expect(page).toHaveURL('/client');
    await page.getByRole('button', { name: 'Cerrar sesión' }).click();
    await expect(page).toHaveURL('/');
    await expect(page.getByRole('heading', { name: 'Inicia sesión' })).toBeVisible();
    await page.goto('/client');
    await expect(page).toHaveURL('/');
  } finally {
    try {
      await User.deleteOne({ username });
    } finally {
      await disconnectDatabase();
    }
  }
});
