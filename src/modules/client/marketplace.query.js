/** @param {unknown} value @returns {value is string} */
export function isClientResourceId(value) {
  return typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value);
}

/** @param {unknown} value */
export function searchText(value) {
  return typeof value === 'string' ? value.trim().slice(0, 160) : '';
}

/** Escapa metacaracteres: el usuario busca texto literal, no expresiones regulares. @param {string} value */
export function literalSearch(value) {
  return new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
}

/**
 * URLs internas del descubrimiento. Solo se conservan filtros normalizados.
 * @param {string | null} typeId
 * @param {unknown} search
 * @param {unknown} [cursor]
 */
export function marketplaceUrl(typeId, search, cursor) {
  const path = typeId ? '/client/types/' + typeId : '/client/commerces';
  const query = new URLSearchParams();
  const value = searchText(search);
  if (value) query.set('q', value);
  if (isClientResourceId(cursor)) query.set('cursor', cursor);
  const suffix = query.toString();
  return suffix ? path + '?' + suffix : path;
}

/**
 * Contexto del catálogo, limitado a filtros y destinos internos conocidos.
 * @param {Record<string, unknown>} input
 */
export function catalogContext(input) {
  const from =
    typeof input.from === 'string' && ['all', 'favorites', 'type'].includes(input.from)
      ? input.from
      : '';
  const search = searchText(input.q);
  const cursor = isClientResourceId(input.cursor) ? input.cursor : '';
  const productSearch = searchText(input.p);
  const params = new URLSearchParams();
  if (from) params.set('from', from);
  if (search) params.set('q', search);
  if (cursor) params.set('cursor', cursor);
  if (productSearch) params.set('p', productSearch);
  const suffix = params.toString();
  return { from, search, cursor, productSearch, suffix: suffix ? '?' + suffix : '' };
}

/** @param {string} id @param {Record<string, unknown>} input */
export function catalogUrl(id, input) {
  return '/client/commerces/' + id + catalogContext(input).suffix;
}

/** @param {string} id @param {Record<string, unknown>} input */
export function checkoutUrl(id, input) {
  return '/client/commerces/' + id + '/checkout' + catalogContext(input).suffix;
}
