import mongoose from 'mongoose';
import { Binary } from 'mongodb';
import { Order, ORDER_STATUS } from './order.model.js';
import { isClientResourceId } from '../client/marketplace.query.js';
import { formatPrice } from '../commerce/price.js';
import {
  ORDER_PAGE_SIZE,
  clientOrderProgress,
  encodeOrderCursor,
  formatOrderDate,
  statusLabel,
} from './order-history.query.js';

/** @typedef {'client' | 'commerce' | 'delivery'} OrderAudience */
/** @typedef {ReturnType<import('./order-history.query.js').parseOrderHistoryQuery>} HistoryQuery */

/** @param {OrderAudience} audience @param {string} actorId */
function owner(audience, actorId) {
  const id = new mongoose.Types.ObjectId(actorId);
  if (audience === 'client') return { clientId: id };
  if (audience === 'commerce') return { commerceId: id };
  return { deliveryId: id };
}

/** @param {OrderAudience} audience */
function paths(audience) {
  return {
    base: '/' + audience + '/orders',
    list: audience === 'client' ? '/client/orders' : '/' + audience,
  };
}

/** @typedef {{_id: mongoose.Types.ObjectId, commerceName: string, status: import('./order.constants.js').OrderStatus, createdAt: Date, totalCents: number, itemCount: number}} Summary */

/** @param {Summary} row @param {OrderAudience} audience */
function summary(row, audience) {
  const id = String(row._id);
  const href = paths(audience).base + '/' + id;
  return {
    id,
    href,
    logoUrl: href + '/logo',
    commerceName: row.commerceName,
    status: row.status,
    statusLabel: statusLabel(row.status),
    date: formatOrderDate(row.createdAt),
    timestamp: row.createdAt.toISOString(),
    total: formatPrice(row.totalCents),
    itemCount: row.itemCount,
  };
}

const summaryProjection = { commerceName: 1, status: 1, createdAt: 1, totalCents: 1, itemCount: 1 };

export class OrderHistoryService {
  /** @param {OrderAudience} audience @param {string} actorId @param {HistoryQuery} query */
  static async list(audience, actorId, query) {
    const filter = {
      ...owner(audience, actorId),
      ...(query.status ? { status: query.status } : {}),
      ...(query.dateRange ? { createdAt: query.dateRange } : {}),
      ...(query.cursor
        ? {
            $or: [
              { createdAt: { $lt: query.cursor.date } },
              {
                createdAt: query.cursor.date,
                _id: { $lt: new mongoose.Types.ObjectId(query.cursor.id) },
              },
            ],
          }
        : {}),
    };
    const all = await Order.find(filter)
      .select(summaryProjection)
      .sort({ createdAt: -1, _id: -1 })
      .limit(ORDER_PAGE_SIZE + 1)
      .lean()
      .exec();
    const page = all.slice(0, ORDER_PAGE_SIZE);
    const last = page.at(-1);
    const params = new URLSearchParams();
    if (query.status) params.set('status', query.status);
    if (query.date) params.set('date', query.date);
    if (last) params.set('cursor', encodeOrderCursor(last.createdAt, String(last._id)));
    return {
      rows: page.map((row) => summary(row, audience)),
      nextUrl:
        all.length > ORDER_PAGE_SIZE && last
          ? paths(audience).list + '?' + params.toString()
          : null,
      nextCursor:
        all.length > ORDER_PAGE_SIZE && last
          ? encodeOrderCursor(last.createdAt, String(last._id))
          : null,
      statuses: query.statuses,
      date: query.date,
      filtered: Boolean(query.status || query.date),
    };
  }

  /**
   * Una entrega activa como máximo, independientemente del cursor histórico.
   * No se proyectan direcciones ni imágenes en el panel.
   * @param {string} deliveryId
   */
  static async activeDelivery(deliveryId) {
    const row = await Order.findOne({
      ...owner('delivery', deliveryId),
      status: ORDER_STATUS.IN_PROGRESS,
    })
      .select(summaryProjection)
      .lean()
      .exec();
    return row ? summary(row, 'delivery') : null;
  }

  /**
   * Conteos reales del comercio para el día seleccionado, independientes
   * del estado y cursor de la página. Usa el índice de comercio y fecha.
   * @param {string} commerceId
   * @param {HistoryQuery} query
   */
  static async commerceCounts(commerceId, query) {
    const filter = {
      commerceId: new mongoose.Types.ObjectId(commerceId),
      ...(query.dateRange ? { createdAt: query.dateRange } : {}),
    };
    /** @type {{_id: import('./order.constants.js').OrderStatus, count: number}[]} */
    const rows = await Order.aggregate([
      { $match: filter },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]).exec();
    return Object.values(ORDER_STATUS).map((status) => ({
      value: status,
      label: statusLabel(status),
      count: rows.find((row) => row._id === status)?.count ?? 0,
    }));
  }

  /** @param {OrderAudience} audience @param {string} actorId @param {unknown} orderId */
  static async detail(audience, actorId, orderId) {
    if (!isClientResourceId(orderId)) return null;
    // Solo el repartidor asignado puede leer la dirección mientras el pedido está en proceso.
    /** @type {(Summary & {subtotalCents: number, itbisBasisPoints: number, itbisAmountCents: number, assignedAt?: Date, completedAt?: Date, address?: {name: string, description: string} | null, lines: {productId: mongoose.Types.ObjectId, name: string, priceCents: number}[]})[]} */
    const rows = await Order.aggregate([
      { $match: { ...owner(audience, actorId), _id: new mongoose.Types.ObjectId(orderId) } },
      {
        $project: {
          ...summaryProjection,
          subtotalCents: 1,
          itbisBasisPoints: 1,
          itbisAmountCents: 1,
          'lines.productId': 1,
          'lines.name': 1,
          'lines.priceCents': 1,
          assignedAt: 1,
          completedAt: 1,
          ...(audience === 'delivery'
            ? {
                address: {
                  $cond: [{ $eq: ['$status', ORDER_STATUS.IN_PROGRESS] }, '$address', null],
                },
              }
            : {}),
        },
      },
    ]).exec();
    const row = rows[0];
    if (!row) return null;
    const head = summary(row, audience);
    return {
      ...head,
      backUrl: paths(audience).list,
      subtotal: formatPrice(row.subtotalCents),
      itbis: row.itbisBasisPoints / 100,
      tax: formatPrice(row.itbisAmountCents),
      pendingAssignment: audience === 'commerce' && row.status === ORDER_STATUS.PENDING,
      canComplete: audience === 'delivery' && row.status === ORDER_STATUS.IN_PROGRESS,
      address: row.address,
      progress: clientOrderProgress(row.status, row.createdAt, row.assignedAt, row.completedAt),
      lines: row.lines.map((line) => ({
        name: line.name,
        price: formatPrice(line.priceCents),
        imageUrl: head.href + '/products/' + line.productId + '/image',
      })),
    };
  }

  /** @param {OrderAudience} audience @param {string} actorId @param {unknown} orderId @param {unknown} [productId] */
  static async image(audience, actorId, orderId, productId) {
    if (!isClientResourceId(orderId) || (productId !== undefined && !isClientResourceId(productId)))
      return null;
    const projection =
      productId === undefined
        ? { image: '$commerceLogo' }
        : {
            image: {
              $arrayElemAt: [
                {
                  $map: {
                    input: {
                      $filter: {
                        input: '$lines',
                        as: 'line',
                        cond: {
                          $eq: ['$$line.productId', new mongoose.Types.ObjectId(String(productId))],
                        },
                      },
                    },
                    as: 'line',
                    in: '$$line.image',
                  },
                },
                0,
              ],
            },
          };
    /** @type {{image?: Binary | Buffer}[]} */
    const rows = await Order.aggregate([
      { $match: { ...owner(audience, actorId), _id: new mongoose.Types.ObjectId(orderId) } },
      { $project: { _id: 0, ...projection } },
    ]).exec();
    const image = rows[0]?.image;
    if (Buffer.isBuffer(image)) return image;
    return image instanceof Binary ? Buffer.from(image.value()) : null;
  }
}
