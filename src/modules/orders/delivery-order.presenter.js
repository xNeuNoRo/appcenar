import { deliveryView } from '../delivery/delivery.presenter.js';
import { takeAccountNotice } from '../auth/auth.session.js';
import { orderHistorySuffix, safeHistorySuffix } from './order-history.query.js';

/** @typedef {Awaited<ReturnType<typeof import('./order-history.service.js').OrderHistoryService.list>>} History */
/** @typedef {Awaited<ReturnType<typeof import('./order-history.service.js').OrderHistoryService.activeDelivery>>} ActiveDelivery */
/** @typedef {ReturnType<import('./order-history.query.js').parseOrderHistoryQuery>} HistoryQuery */
/** @typedef {NonNullable<Awaited<ReturnType<typeof import('./order-history.service.js').OrderHistoryService.detail>>>} Detail */

/** @param {Record<string, unknown>} input */
export function deliveryHistorySuffix(input) {
  return safeHistorySuffix({ cursor: input.cursor });
}

/** @param {History} data @param {ActiveDelivery} active @param {HistoryQuery} query */
export function deliveryQueueView(data, active, query) {
  const suffix = orderHistorySuffix(query);
  // El estado de historial es fijo; solo se propaga su cursor.
  const next = data.nextUrl ? new URLSearchParams(data.nextUrl.split('?')[1]) : null;
  const cursor = next?.get('cursor');
  return {
    active,
    rows: data.rows.map((row) => ({ ...row, href: row.href + suffix })),
    refreshUrl: '/delivery' + suffix,
    firstUrl: query.cursor ? '/delivery' : null,
    nextUrl: cursor ? '/delivery' + deliveryHistorySuffix({ cursor }) : null,
  };
}

/** @param {import('express').Request} req @param {Detail} data @param {string} [actionError] */
export function deliveryOrderView(req, data, actionError) {
  const suffix = deliveryHistorySuffix(req.query);
  const view = deliveryView(req, 'Detalle del pedido', {
    ...data,
    accountNotice: takeAccountNotice(req, data.href),
    actionError,
  });
  return {
    ...view,
    backUrl: '/delivery' + suffix,
    refreshUrl: data.href + suffix,
    completeUrl: data.href + '/complete' + suffix,
  };
}
