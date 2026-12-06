import assert from 'node:assert/strict';
import { test } from 'vitest';
import { catalogNavigation } from '../../src/modules/commerce/catalog-navigation.js';

test('los filtros del mantenimiento preservan solo destinos internos y valores válidos', () => {
  const id = '000000000000000000000001';
  const context = catalogNavigation('products', { q: ' Café ', categoryId: id, cursor: id });
  const firstUrl = '/commerce/products?q=Caf%C3%A9&categoryId=' + id;
  assert.equal(context.backUrl, firstUrl + '&cursor=' + id);
  assert.equal(context.firstUrl, firstUrl);
  const invalid = catalogNavigation('categories', { q: ['a'], categoryId: id, cursor: '../' });
  assert.equal(invalid.backUrl, '/commerce/categories');
});
