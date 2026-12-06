import { captureScreen } from './visual.fixture.js';
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { connectQaDatabase } from './database.fixture.js';
import { hashPassword } from '../../src/modules/auth/password.js';

test('cliente: descubre comercios, busca, guarda favorito y consulta catálogo', async ({
  page,
}) => {
  const suffix = randomUUID().slice(0, 12);
  const username = 'market-client-' + suffix;
  const shop = 'market-shop-' + suffix;
  const password = 'Marketplace-Testing-2026!';
  const { users, commerceTypes, categories, products, favorites, close } =
    await connectQaDatabase();
  const image = await sharp({
    create: { width: 32, height: 32, channels: 3, background: '#20543d' },
  })
    .webp()
    .toBuffer();
  const typeName = 'Marketplace ' + suffix;
  const type = await commerceTypes.insertOne({ name: typeName, description: 'QA', icon: image });
  const client = await users.insertOne({
    name: 'Cliente QA',
    username,
    email: username + '@example.test',
    passwordHash: await hashPassword(password),
    role: 'Client',
    active: true,
  });
  const commerce = await users.insertOne({
    name: 'Café QA',
    username: shop,
    email: shop + '@example.test',
    role: 'Commerce',
    active: true,
    commerceType: type.insertedId,
    image,
  });
  try {
    const category = await categories.insertOne({
      commerceId: commerce.insertedId,
      name: 'Bebidas',
      description: 'QA',
    });
    await products.insertOne({
      commerceId: commerce.insertedId,
      categoryId: category.insertedId,
      name: 'Café frío',
      description: 'Café de prueba',
      priceCents: 12550,
      image,
    });
    await page.goto('/');
    await page.getByLabel('Correo o nombre de usuario').fill(username);
    await page.locator('#password').fill(password);
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();
    await expect(page).toHaveURL('/client');
    await captureScreen(page, 'cliente-inicio');
    await page.getByLabel('Buscar comercios por nombre').fill('Café QA');
    await page.getByRole('button', { name: 'Buscar' }).click();
    await expect(page).toHaveURL('/client/commerces?q=Caf%C3%A9+QA');
    await expect(page.getByRole('link', { name: 'Inicio', exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await page.getByRole('link', { name: /Café QA · Ver catálogo/ }).click();
    await expect(page.getByRole('heading', { name: 'Café QA', exact: true })).toBeVisible();
    await page.getByRole('link', { name: 'Volver a comercios' }).click();
    await expect(page).toHaveURL('/client/commerces?q=Caf%C3%A9+QA');
    await captureScreen(page, 'cliente-busqueda-global');
    const filters = page.getByRole('navigation', { name: 'Filtrar por tipo de comercio' });
    await filters.getByRole('link', { name: typeName, exact: true }).click();
    await expect(page.getByLabel('Buscar comercios por nombre')).toHaveValue('Café QA');
    await expect(filters.getByRole('link', { name: typeName })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await page.getByRole('link', { name: 'Limpiar búsqueda' }).click();
    await captureScreen(page, 'cliente-comercios');
    await expect(page.getByText('1 comercio disponible')).toBeVisible();
    await page.getByLabel('Buscar comercios por nombre').fill('no coincide');
    await page.getByRole('button', { name: 'Buscar' }).click();
    await expect(page.getByRole('heading', { name: 'No hay comercios' })).toBeVisible();
    await captureScreen(page, 'cliente-sin-resultados');
    await page.getByRole('link', { name: 'Limpiar búsqueda' }).click();
    await page.getByRole('button', { name: 'Agregar Café QA a favoritos' }).click();
    await expect(page).toHaveURL('/client/types/' + type.insertedId);
    await captureScreen(page, 'cliente-favorito-guardado');
    await expect(page.getByText('Guardado en favoritos')).toBeVisible();
    expect(
      await favorites.countDocuments({
        clientId: client.insertedId,
        commerceId: commerce.insertedId,
      }),
    ).toBe(1);
    await page.getByRole('link', { name: /Café QA/ }).click();
    await captureScreen(page, 'cliente-catalogo');
    await expect(page.getByRole('link', { name: 'Guardado en favoritos' })).toBeVisible();
    await page.getByLabel('Buscar productos por nombre').fill('inexistente');
    await page.getByRole('button', { name: 'Buscar', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'No hay productos' })).toBeVisible();
    await captureScreen(page, 'cliente-catalogo-sin-resultados');
    await page.getByRole('link', { name: 'Limpiar búsqueda de productos' }).click();
    await page.getByLabel('Buscar productos por nombre').fill('frío');
    await page.getByRole('button', { name: 'Buscar', exact: true }).click();
    await expect(page.getByText('1 de 1 productos')).toBeVisible();
    await captureScreen(page, 'cliente-catalogo-filtrado');
    await expect(page.getByRole('heading', { name: 'Bebidas' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Café frío' })).toBeVisible();
    await expect(page.getByText('RD$ 125.50')).toBeVisible();
    await expect(page.getByRole('img', { name: 'Imagen de Café frío' })).toBeVisible();
    await expect(page.getByRole('img', { name: 'Imagen de Café frío' })).toHaveJSProperty(
      'complete',
      true,
    );
    expect(
      await page
        .getByRole('img', { name: 'Imagen de Café frío' })
        .evaluate((image) => /** @type {HTMLImageElement} */ (image).naturalWidth > 0),
    ).toBe(true);
    const metrics = await page
      .locator('body')
      .evaluate((body) => ({ scroll: body.scrollWidth, width: body.clientWidth }));
    expect(metrics.scroll).toBeLessThanOrEqual(metrics.width + 1);
    await page.getByRole('link', { name: 'Volver a comercios' }).click();
    await expect(page.getByText('Guardado en favoritos')).toBeVisible();
    await favorites.deleteOne({
      clientId: client.insertedId,
      commerceId: commerce.insertedId,
    });
    await page.getByRole('link', { name: /Café QA · Ver catálogo/ }).click();
    await page.getByRole('button', { name: 'Agregar Café QA a favoritos' }).click();
    await expect(page.getByRole('link', { name: 'Guardado en favoritos' })).toBeVisible();
    await page.getByRole('link', { name: 'Guardado en favoritos' }).click();
    await page.getByRole('link', { name: /Café QA · Ver catálogo/ }).click();
    await page.getByRole('link', { name: 'Volver a favoritos' }).click();
    await expect(page).toHaveURL('/client/favorites');
    await page.getByRole('button', { name: 'Cerrar sesión' }).click();
    await expect(page).toHaveURL('/');
  } finally {
    try {
      await favorites.deleteMany({ clientId: client.insertedId });
      await products.deleteMany({ commerceId: commerce.insertedId });
      await categories.deleteMany({ commerceId: commerce.insertedId });
      await users.deleteMany({ _id: { $in: [client.insertedId, commerce.insertedId] } });
      await commerceTypes.deleteOne({ _id: type.insertedId });
    } finally {
      await close();
    }
  }
});
