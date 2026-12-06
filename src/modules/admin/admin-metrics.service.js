import { User } from '../users/user.model.js';
import { USER_ROLE } from '../users/user.constants.js';
import { Order, ORDER_STATUS } from '../orders/order.model.js';
import { Product } from '../commerce/product.model.js';
import { orderDateRange } from '../orders/order-history.query.js';

/** @typedef {import('../users/user.constants.js').UserRole} UserRole */
/** @typedef {import('mongoose').Types.ObjectId} ObjectId */

export class AdminMetricsService {
  /** @param {Date} [now] */
  static async dashboard(now = new Date()) {
    // República Dominicana usa UTC-04:00 durante todo el año.
    const date = new Date(now.getTime() - 4 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const roles = [USER_ROLE.COMMERCE, USER_ROLE.CLIENT, USER_ROLE.DELIVERY];
    /** @type {[number, number, number, {_id: {role: UserRole, active: boolean}, count: number}[]]} */
    const [orders, today, products, accounts] = await Promise.all([
      Order.countDocuments({}).hint('_id_').exec(),
      Order.countDocuments({ createdAt: orderDateRange(date) }).exec(),
      Product.countDocuments({}).hint('_id_').exec(),
      User.aggregate([
        { $match: { role: { $in: roles } } },
        { $group: { _id: { role: '$role', active: '$active' }, count: { $sum: 1 } } },
      ]).exec(),
    ]);
    /** @param {UserRole} role @param {boolean} active */
    const count = (role, active) =>
      accounts.find((row) => row._id.role === role && row._id.active === active)?.count ?? 0;

    return {
      date,
      orders,
      today,
      products,
      commerces: {
        active: count(USER_ROLE.COMMERCE, true),
        inactive: count(USER_ROLE.COMMERCE, false),
      },
      clients: { active: count(USER_ROLE.CLIENT, true), inactive: count(USER_ROLE.CLIENT, false) },
      deliveries: {
        active: count(USER_ROLE.DELIVERY, true),
        inactive: count(USER_ROLE.DELIVERY, false),
      },
    };
  }

  /**
   * Una agregación por página, sin consultas N+1 ni binarios del pedido.
   * @param {UserRole} role
   * @param {ObjectId[]} ids
   */
  static async countsForDirectory(role, ids) {
    if (!ids.length || role === USER_ROLE.ADMIN) return new Map();
    const field =
      role === USER_ROLE.CLIENT
        ? 'clientId'
        : role === USER_ROLE.COMMERCE
          ? 'commerceId'
          : 'deliveryId';
    /** @type {{_id: ObjectId, count: number}[]} */
    const counts = await Order.aggregate([
      {
        $match: {
          [field]: { $in: ids },
          ...(role === USER_ROLE.DELIVERY ? { status: ORDER_STATUS.COMPLETED } : {}),
        },
      },
      { $group: { _id: '$' + field, count: { $sum: 1 } } },
    ]).exec();
    return new Map(counts.map((row) => [String(row._id), row.count]));
  }
}
