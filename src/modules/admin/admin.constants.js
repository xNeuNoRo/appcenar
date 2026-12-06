import { USER_ROLE } from '../users/user.constants.js';

export const DIRECTORY = Object.freeze({
  clients: { role: USER_ROLE.CLIENT, label: 'Clientes', personal: true },
  deliveries: { role: USER_ROLE.DELIVERY, label: 'Delivery', personal: true },
  commerces: { role: USER_ROLE.COMMERCE, label: 'Comercios', personal: false },
  administrators: { role: USER_ROLE.ADMIN, label: 'Administradores', personal: true },
});

/** @param {unknown} key */
export function getDirectory(key) {
  if (typeof key !== 'string' || !Object.hasOwn(DIRECTORY, key)) return null;
  return DIRECTORY[/** @type {keyof typeof DIRECTORY} */ (key)];
}

export const ADMIN_NAVIGATION = [
  { label: 'Inicio', href: '/admin', icon: 'layout-grid' },
  { label: 'Clientes', href: '/admin/clients', icon: 'users' },
  { label: 'Delivery', href: '/admin/deliveries', icon: 'bike' },
  { label: 'Comercios', href: '/admin/commerces', icon: 'store' },
  { label: 'Configuración', href: '/admin/settings', icon: 'settings' },
  { label: 'Administradores', href: '/admin/administrators', icon: 'shield-check' },
  { label: 'Tipos de comercio', href: '/admin/commerce-types', icon: 'tags' },
];
