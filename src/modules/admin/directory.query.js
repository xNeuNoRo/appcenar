import { literalSearch, searchText } from '../../shared/search.js';

/** @param {Record<string, unknown>} input */
export function directoryFilters(input) {
  const state = input.state === 'active' || input.state === 'inactive' ? input.state : '';
  const cursor =
    typeof input.cursor === 'string' && /^[a-f0-9]{24}$/i.test(input.cursor) ? input.cursor : '';
  return { q: searchText(input.q), state, cursor };
}

/** @param {ReturnType<typeof directoryFilters>} filters */
export function directorySuffix(filters) {
  const params = new URLSearchParams();
  if (filters.q) params.set('q', filters.q);
  if (filters.state) params.set('state', filters.state);
  if (filters.cursor) params.set('cursor', filters.cursor);
  const suffix = params.toString();
  return suffix ? '?' + suffix : '';
}

/** @param {ReturnType<typeof directoryFilters>} filters */
export function directoryMatch(filters) {
  const pattern = literalSearch(filters.q);
  return {
    ...(filters.state ? { active: filters.state === 'active' } : {}),
    ...(filters.q
      ? { $or: ['name', 'lastName', 'username', 'email'].map((field) => ({ [field]: pattern })) }
      : {}),
  };
}
