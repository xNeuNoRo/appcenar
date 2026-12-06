import { getCsrfToken } from '../auth/auth.session.js';
import { getCurrentUser } from '../auth/auth.middleware.js';

const navigation = [
  { label: 'Pedidos', href: '/commerce', icon: 'layout-grid' },
  { label: 'Mi perfil', href: '/commerce/profile', icon: 'store' },
  { label: 'Categorías', href: '/commerce/categories', icon: 'layers' },
  { label: 'Productos', href: '/commerce/products', icon: 'package' },
];

/** @param {import('express').Response} res */
export function commerceActor(res) {
  const user = getCurrentUser(res);
  if (!user) throw new Error('Identidad requerida.');
  return user.id;
}

/** @param {import('express').Request} req @param {string} title @param {Record<string, unknown>} [data] */
export function commerceView(req, title, data = {}) {
  const path = req.originalUrl.split('?')[0];
  return {
    ...data,
    title,
    commerceWorkspace: true,
    label: 'Comercio',
    navigation: navigation.map((item) => ({
      ...item,
      current:
        path === item.href ||
        (item.href === '/commerce' && path.startsWith('/commerce/orders/')) ||
        (item.href !== '/commerce' && path.startsWith(item.href + '/')),
    })),
    csrfToken: getCsrfToken(req),
  };
}
