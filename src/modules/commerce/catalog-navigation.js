import { isCatalogId } from './catalog.service.js';
import { searchText } from '../../shared/search.js';

/** @typedef {'categories' | 'products'} CatalogCollection */

/** @param {CatalogCollection} collection @param {Record<string, unknown>} input */
export function catalogFilters(collection, input) {
  return {
    q: searchText(input.q),
    categoryId: collection === 'products' && isCatalogId(input.categoryId) ? input.categoryId : '',
    cursor: isCatalogId(input.cursor) ? input.cursor : '',
  };
}

/** @param {ReturnType<typeof catalogFilters>} filters */
export function catalogFilterSuffix(filters) {
  const query = new URLSearchParams();
  if (filters.q) query.set('q', filters.q);
  if (filters.categoryId) query.set('categoryId', filters.categoryId);
  if (filters.cursor) query.set('cursor', filters.cursor);
  const suffix = query.toString();
  return suffix ? '?' + suffix : '';
}

/**
 * Solo construye rutas de los dos mantenimientos autorizados.
 * @param {CatalogCollection} collection
 * @param {Record<string, unknown>} input
 */
export function catalogNavigation(collection, input) {
  const filters = catalogFilters(collection, input);
  const base = '/commerce/' + collection;
  const suffix = catalogFilterSuffix(filters);
  return {
    ...filters,
    suffix,
    backUrl: base + suffix,
    clearUrl: base,
    firstUrl: filters.cursor ? base + catalogFilterSuffix({ ...filters, cursor: '' }) : null,
    filtered: Boolean(filters.q || filters.categoryId),
  };
}
