import { searchText } from '../../shared/search.js';

const BASE = '/admin/commerce-types';

/** @param {Record<string, unknown>} input */
export function typeNavigation(input) {
  const q = searchText(input.q);
  const cursor =
    typeof input.cursor === 'string' && /^[a-f0-9]{24}$/i.test(input.cursor) ? input.cursor : '';
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  const first = params.toString();
  if (cursor) params.set('cursor', cursor);
  const query = params.toString();
  const suffix = query ? '?' + query : '';
  return {
    q,
    cursor,
    suffix,
    backUrl: BASE + suffix,
    firstUrl: cursor ? BASE + (first ? '?' + first : '') : null,
  };
}
