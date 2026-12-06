import { ORDER_STATUS } from './order.constants.js';
import { isClientResourceId } from '../client/marketplace.query.js';

export const ORDER_PAGE_SIZE = 24;

const statusLabels = {
  [ORDER_STATUS.PENDING]: 'Pendiente',
  [ORDER_STATUS.IN_PROGRESS]: 'En proceso',
  [ORDER_STATUS.COMPLETED]: 'Completado',
};

const dateFormatter = new Intl.DateTimeFormat('es-DO', {
  timeZone: 'America/Santo_Domingo',
  dateStyle: 'medium',
  timeStyle: 'short',
});

/** @param {import('./order.constants.js').OrderStatus} status */
export function statusLabel(status) {
  return statusLabels[status];
}

/** @param {Date} date */
export function formatOrderDate(date) {
  return dateFormatter.format(date);
}

/** @param {unknown} value */
function optionalText(value) {
  if (value === undefined || value === '') return '';
  if (typeof value !== 'string') throw new RangeError('Filtro inválido.');
  return value;
}

/** Día civil dominicano: intervalo semiabierto en UTC. @param {string} value */
export function orderDateRange(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new RangeError('Fecha inválida.');
  const start = new Date(value + 'T04:00:00.000Z');
  if (!Number.isFinite(start.getTime()) || start.toISOString().slice(0, 10) !== value) {
    throw new RangeError('Fecha inválida.');
  }
  return { $gte: start, $lt: new Date(start.getTime() + 86400000) };
}

/** @param {Date} date @param {string} id */
export function encodeOrderCursor(date, id) {
  return date.toISOString() + '~' + id;
}

/** @param {string} value */
export function decodeOrderCursor(value) {
  const parts = value.split('~');
  const [timestamp, id] = parts;
  const date = new Date(timestamp);
  if (
    parts.length !== 2 ||
    !isClientResourceId(id) ||
    !Number.isFinite(date.getTime()) ||
    date.toISOString() !== timestamp
  ) {
    throw new RangeError('Página inválida.');
  }
  return { date, id };
}

/**
 * @typedef {{status: import('./order.constants.js').OrderStatus | '', date: string, dateRange: ReturnType<typeof orderDateRange> | null, cursor: ReturnType<typeof decodeOrderCursor> | null, statuses: {value: string, label: string, selected: boolean}[]}} HistoryFilters
 */

/**
 * @param {{status?: unknown, date?: unknown, cursor?: unknown}} query
 * @returns {HistoryFilters}
 */
export function parseOrderHistoryQuery(query) {
  const rawStatus = optionalText(query.status);
  const status = Object.values(ORDER_STATUS).find((value) => value === rawStatus) ?? '';
  const date = optionalText(query.date);
  const cursor = optionalText(query.cursor);
  if (rawStatus && !status) throw new RangeError('Estado inválido.');
  return {
    status,
    date,
    dateRange: date ? orderDateRange(date) : null,
    cursor: cursor ? decodeOrderCursor(cursor) : null,
    statuses: Object.entries(statusLabels).map(([value, label]) => ({
      value,
      label,
      selected: value === status,
    })),
  };
}

/** @param {HistoryFilters} query */
export function orderHistorySuffix(query) {
  const params = new URLSearchParams();
  if (query.status) params.set('status', query.status);
  if (query.date) params.set('date', query.date);
  if (query.cursor) params.set('cursor', encodeOrderCursor(query.cursor.date, query.cursor.id));
  const suffix = params.toString();
  return suffix ? '?' + suffix : '';
}

/**
 * Hitos derivados del estado persistido. Las fechas ausentes no se inventan.
 * @param {import('./order.constants.js').OrderStatus} status
 * @param {Date} createdAt
 * @param {Date} [assignedAt]
 * @param {Date} [completedAt]
 */
export function clientOrderProgress(status, createdAt, assignedAt, completedAt) {
  const stages = [
    {
      title: 'Pedido recibido',
      description: 'Tu solicitud está registrada.',
      icon: 'receipt-text',
      date: createdAt,
    },
    {
      title: 'Entrega en proceso',
      description: 'El pedido tiene un repartidor asignado.',
      icon: 'bike',
      date: assignedAt,
    },
    {
      title: 'Pedido entregado',
      description: 'La entrega fue confirmada.',
      icon: 'check',
      date: completedAt,
    },
  ];
  const current = [ORDER_STATUS.PENDING, ORDER_STATUS.IN_PROGRESS, ORDER_STATUS.COMPLETED].indexOf(
    status,
  );
  return stages.map(({ date, ...stage }, index) => ({
    ...stage,
    current: index === current,
    reached: index <= current,
    timestamp: index <= current && date ? date.toISOString() : null,
    date: index <= current && date ? formatOrderDate(date) : null,
  }));
}

/** @param {Record<string, unknown>} input */
export function safeHistorySuffix(input) {
  try {
    return orderHistorySuffix(parseOrderHistoryQuery(input));
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    return '';
  }
}
