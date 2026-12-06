import { getCurrentUser } from '../auth/auth.middleware.js';
import { getCsrfToken } from '../auth/auth.session.js';

const navigation = [
  { label: 'Inicio', shortLabel: 'Inicio', href: '/client', icon: 'layout-grid' },
  {
    label: 'Mis pedidos',
    shortLabel: 'Pedidos',
    href: '/client/orders',
    icon: 'receipt-text',
  },
  { label: 'Mi perfil', shortLabel: 'Perfil', href: '/client/profile', icon: 'user-round' },
  {
    label: 'Mis direcciones',
    shortLabel: 'Direcciones',
    href: '/client/addresses',
    icon: 'map-pin',
  },
  { label: 'Mis favoritos', shortLabel: 'Favoritos', href: '/client/favorites', icon: 'heart' },
];

/** @param {import('express').Response} res */
export function clientActor(res) {
  const user = getCurrentUser(res);
  if (!user) throw new Error('Identidad requerida.');
  return user.id;
}

/** @param {import('express').Request} req @param {import('express').Response} res @param {string} page @param {string} title @param {Record<string, unknown>} data @param {number} [status] */
export function renderClient(req, res, page, title, data, status = 200) {
  const path = req.originalUrl.split('?')[0];
  res.status(status).render('client/' + page, {
    ...data,
    title,
    clientWorkspace: true,
    navigation: navigation.map((item) => ({
      ...item,
      current:
        path === item.href ||
        (item.href === '/client' && /^\/client\/(?:types|commerces)\//.test(path)) ||
        (item.href !== '/client' && path.startsWith(item.href + '/')),
    })),
    csrfToken: getCsrfToken(req),
  });
}
