import { commerceView } from '../commerce/commerce.presenter.js';
import { takeAccountNotice } from '../auth/auth.session.js';
import { ORDER_STATUS } from './order.constants.js';
import { orderHistorySuffix, safeHistorySuffix } from './order-history.query.js';

/** @typedef {Awaited<ReturnType<typeof import('./order-history.service.js').OrderHistoryService.list>>['rows']} OrderRows */
/** @typedef {ReturnType<import('./order-history.query.js').parseOrderHistoryQuery>} HistoryQuery */
/** @typedef {Awaited<ReturnType<typeof import('./order-history.service.js').OrderHistoryService.commerceCounts>>} Counts */

/**
 * Los accesos rápidos cambian el filtro, no el orden estable del cursor.
 * @param {OrderRows} rows
 * @param {HistoryQuery} query
 * @param {Counts} counts
 */
export function commerceQueueView(rows, query, counts) {
  const suffix = orderHistorySuffix(query);
  const first = { ...query, cursor: null };
  const allCount = counts.reduce((sum, entry) => sum + entry.count, 0);
  /** @type {{value: HistoryQuery['status'], label: string, count: number}[]} */
  const tabs = [{ value: '', label: 'Todos', count: allCount }, ...counts];
  return {
    rows: rows.map((row) => ({
      ...row,
      href: row.href + suffix,
      awaitingAssignment: row.status === ORDER_STATUS.PENDING,
      inProgress: row.status === ORDER_STATUS.IN_PROGRESS,
    })),
    tabs: tabs.map((entry) => ({
      ...entry,
      current: entry.value === query.status,
      href: '/commerce' + orderHistorySuffix({ ...first, status: entry.value }),
    })),
    pendingCount: counts.find((entry) => entry.value === ORDER_STATUS.PENDING)?.count ?? 0,
    firstUrl: query.cursor ? '/commerce' + orderHistorySuffix(first) : null,
    pageCount: rows.length,
    refreshUrl: '/commerce' + suffix,
  };
}

/**
 * Una sola composición para GET y errores de asignación.
 * @param {import('express').Request} req
 * @param {NonNullable<Awaited<ReturnType<typeof import('./order-history.service.js').OrderHistoryService.detail>>>} data
 * @param {string} [actionError]
 */
export function commerceOrderView(req, data, actionError) {
  const suffix = safeHistorySuffix(req.query);
  return commerceView(req, 'Detalle del pedido', {
    ...data,
    backUrl: '/commerce' + suffix,
    refreshUrl: data.href + suffix,
    assignUrl: data.href + '/assign' + suffix,
    accountNotice: takeAccountNotice(req, data.href),
    actionError,
  });
}
