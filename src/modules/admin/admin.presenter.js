import { ADMIN_NAVIGATION } from './admin.constants.js';
import { getCsrfToken } from '../auth/auth.session.js';

/**
 * @param {import('express').Request} req
 * @param {string} title
 * @param {Record<string, unknown>} [data]
 */
export function adminView(req, title, data = {}) {
  const path = req.originalUrl.split('?')[0];
  return {
    ...data,
    title,
    adminWorkspace: true,
    label: 'Administración',
    navigation: ADMIN_NAVIGATION.map((item) => ({
      ...item,
      current:
        path === item.href ||
        (item.href !== '/admin' && path.startsWith(item.href + '/')),
    })),
    csrfToken: getCsrfToken(req),
  };
}
