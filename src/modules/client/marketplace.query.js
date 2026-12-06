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
