import { getCsrfToken } from '../auth/auth.session.js';
import { getCurrentUser } from '../auth/auth.middleware.js';

const navigation = [
  { label: 'Entregas', shortLabel: 'Entregas', href: '/delivery', icon: 'layout-grid' },
  { label: 'Mi perfil', shortLabel: 'Perfil', href: '/delivery/profile', icon: 'user-round' },
];

/** @param {import('express').Response} res */
export function deliveryActor(res) {
  const user = getCurrentUser(res);
  if (!user) throw new Error('Identidad requerida.');
  return user.id;
}

/** @param {import('express').Request} req @param {string} title @param {Record<string, unknown>} [data] */
export function deliveryView(req, title, data = {}) {
  const path = req.originalUrl.split('?')[0];
  return {
    ...data,
    title,
    deliveryWorkspace: true,
    navigation: navigation.map((item) => ({
      ...item,
      current:
        path === item.href || (item.href === '/delivery' && path.startsWith('/delivery/orders/')),
    })),
    csrfToken: getCsrfToken(req),
  };
}
