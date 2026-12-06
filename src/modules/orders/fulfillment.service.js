import mongoose from 'mongoose';
import { User } from '../users/user.model.js';
import { USER_ROLE } from '../users/user.constants.js';
import { isClientResourceId } from '../client/marketplace.query.js';
import { Order, ORDER_STATUS } from './order.model.js';

/** @typedef {'success' | 'missing' | 'unavailable' | 'inactive' | 'invalid_state'} FulfillmentResult */

/**
 * Disponibilidad derivada de pedidos en proceso. El índice único parcial
 * protege la invariante aunque otro escritor no use este servicio.
 */
export class FulfillmentService {
  /** @param {string} commerceId @param {unknown} orderId @returns {Promise<FulfillmentResult>} */
  static async assign(commerceId, orderId) {
    if (!isClientResourceId(orderId)) return 'missing';
    return mongoose.connection.transaction(async (session) => {
      const commerce = await User.updateOne(
        { _id: commerceId, role: USER_ROLE.COMMERCE, active: true },
        { $inc: { catalogRevision: 1 } },
        { session, timestamps: false },
      ).exec();
      if (!commerce.matchedCount) return 'inactive';
      const order = await Order.findOne({ _id: orderId, commerceId })
        .select('status deliveryId')
        .session(session)
        .lean()
        .exec();
      if (!order) return 'missing';
      if (order.status !== ORDER_STATUS.PENDING) return 'invalid_state';

      // Busca solo el primer usuario activo sin un pedido en proceso.
      /** @type {{_id: mongoose.Types.ObjectId}[]} */
      const available = await User.aggregate([
        { $match: { role: USER_ROLE.DELIVERY, active: true } },
        { $sort: { _id: 1 } },
        {
          $lookup: {
            from: Order.collection.name,
            localField: '_id',
            foreignField: 'deliveryId',
            pipeline: [
              { $match: { status: ORDER_STATUS.IN_PROGRESS } },
              { $limit: 1 },
              { $project: { _id: 1 } },
            ],
            as: 'busy',
          },
        },
        { $match: { 'busy.0': { $exists: false } } },
        { $limit: 1 },
        { $project: { _id: 1 } },
      ])
        .session(session)
        .exec();
      const delivery = available[0];
      if (!delivery) return 'unavailable';

      // La escritura en el usuario coordina asignaciones concurrentes y suspensión.
      const locked = await User.updateOne(
        { _id: delivery._id, role: USER_ROLE.DELIVERY, active: true },
        { $inc: { orderRevision: 1 } },
        { session, timestamps: false },
      ).exec();
      if (!locked.matchedCount) return 'unavailable';
      const updated = await Order.updateOne(
        { _id: orderId, commerceId, status: ORDER_STATUS.PENDING },
        {
          $set: {
            status: ORDER_STATUS.IN_PROGRESS,
            deliveryId: delivery._id,
            assignedAt: new Date(),
          },
        },
        { session, runValidators: true },
      ).exec();
      return updated.modifiedCount === 1 ? 'success' : 'invalid_state';
    });
  }

  /** @param {string} deliveryId @param {unknown} orderId @returns {Promise<FulfillmentResult>} */
  static async complete(deliveryId, orderId) {
    if (!isClientResourceId(orderId)) return 'missing';
    return mongoose.connection.transaction(async (session) => {
      const locked = await User.updateOne(
        { _id: deliveryId, role: USER_ROLE.DELIVERY, active: true },
        { $inc: { orderRevision: 1 } },
        { session, timestamps: false },
      ).exec();
      if (!locked.matchedCount) return 'inactive';
      const order = await Order.findOne({ _id: orderId, deliveryId })
        .select('status')
        .session(session)
        .lean()
        .exec();
      if (!order) return 'missing';
      if (order.status === ORDER_STATUS.COMPLETED) return 'success';
      if (order.status !== ORDER_STATUS.IN_PROGRESS) return 'invalid_state';
      const updated = await Order.updateOne(
        { _id: orderId, deliveryId, status: ORDER_STATUS.IN_PROGRESS },
        { $set: { status: ORDER_STATUS.COMPLETED, completedAt: new Date() } },
        { session, runValidators: true },
      ).exec();
      return updated.modifiedCount === 1 ? 'success' : 'invalid_state';
    });
  }
}
