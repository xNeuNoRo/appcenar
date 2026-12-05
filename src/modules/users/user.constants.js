/** Roles del sistema; se comparten entre autenticación y autorización. */
export const USER_ROLE = Object.freeze({
  ADMIN: 'Admin',
  CLIENT: 'Client',
  DELIVERY: 'Delivery',
  COMMERCE: 'Commerce',
});

/** @typedef {(typeof USER_ROLE)[keyof typeof USER_ROLE]} UserRole */
