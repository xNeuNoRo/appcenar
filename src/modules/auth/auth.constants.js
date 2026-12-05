import { USER_ROLE } from '../users/user.constants.js';

/** @typedef {import('../users/user.constants.js').UserRole} UserRole */

/** @type {Readonly<Record<UserRole, {path: string, label: string}>>} */
export const ROLE_HOME = Object.freeze({
  [USER_ROLE.CLIENT]: { path: '/client', label: 'Cliente' },
  [USER_ROLE.COMMERCE]: { path: '/commerce', label: 'Comercio' },
  [USER_ROLE.DELIVERY]: { path: '/delivery', label: 'Delivery' },
  [USER_ROLE.ADMIN]: { path: '/admin', label: 'Administrador' },
});

/** @param {string} role */
export function getRoleHome(role) {
  if (!Object.hasOwn(ROLE_HOME, role)) {
    throw new Error('Rol no reconocido.');
  }

  return ROLE_HOME[/** @type {UserRole} */ (role)];
}
