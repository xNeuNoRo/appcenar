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
      current: path === item.href || (item.href !== '/admin' && path.startsWith(item.href + '/')),
    })),
    csrfToken: getCsrfToken(req),
  };
}

/** @param {Awaited<ReturnType<typeof import('./admin-metrics.service.js').AdminMetricsService.dashboard>>} metrics */
export function dashboardAccounts(metrics) {
  return [
    { key: 'commerces', label: 'Comercios', icon: 'store', counts: metrics.commerces },
    { key: 'clients', label: 'Clientes', icon: 'users', counts: metrics.clients },
    { key: 'deliveries', label: 'Delivery', icon: 'bike', counts: metrics.deliveries },
  ].map(({ counts, ...role }) => {
    const total = counts.active + counts.inactive;
    return {
      ...role,
      ...counts,
      total,
      activeMetric: role.key + '-active',
      inactiveMetric: role.key + '-inactive',
      percent: total ? Math.round((counts.active / total) * 100) : 0,
      href: '/admin/' + role.key,
    };
  });
}
