import mongoose from 'mongoose';
import { Order, ORDER_STATUS } from '../orders/order.model.js';
import { MongoServerError } from 'mongodb';
import { User } from '../users/user.model.js';
import { USER_ROLE } from '../users/user.constants.js';
import { AdminMetricsService } from './admin-metrics.service.js';
import { hashPassword } from '../auth/password.js';
import { directoryFilters, directoryMatch } from './directory.query.js';

/** @typedef {import('../users/user.constants.js').UserRole} UserRole */

/**
 * @typedef {object} AdministratorInput
 * @property {string} name
 * @property {string} lastName
 * @property {string} nationalId
 * @property {string} username
 * @property {string} email
 * @property {string} password
 */

export class AdminConflict extends Error {}

/** @param {unknown} id */
export function isUserId(id) {
  return typeof id === 'string' && /^[a-f0-9]{24}$/i.test(id);
}

export class AdminService {
  /**
   * Listado paginado por cursor, sin traer fotos, hashes ni tokens.
   * @param {UserRole} role
   * @param {string | undefined} cursor
   * @param {ReturnType<typeof directoryFilters>} [filters]
   */
  static async list(role, cursor, filters = directoryFilters({})) {
    const anchor = isUserId(cursor)
      ? await User.findOne({ _id: cursor, role }).select('createdAt').lean().exec()
      : null;
    const filter = {
      role,
      $and: [
        directoryMatch(filters),
        ...(anchor
          ? [
              {
                $or: [
                  { createdAt: { $lt: anchor.createdAt } },
                  { createdAt: anchor.createdAt, _id: { $lt: anchor._id } },
                ],
              },
            ]
          : []),
      ],
    };
    const users = await User.find(filter)
      .select('name lastName username email nationalId phone active openingTime closingTime')
      .sort({ createdAt: -1, _id: -1 })
      .limit(31)
      .lean()
      .exec();
    const hasMore = users.length > 30;
    const page = users.slice(0, 30);
    const counts = await AdminMetricsService.countsForDirectory(
      role,
      page.map((user) => user._id),
    );
    const rows = page.map((user) => ({ ...user, orderCount: counts.get(String(user._id)) ?? 0 }));
    return { rows, nextCursor: hasMore ? String(rows.at(-1)?._id) : null };
  }

  /** @param {UserRole} role @param {string} id */
  static async find(role, id) {
    if (!isUserId(id)) return null;
    return User.findOne({ _id: id, role }).lean().exec();
  }

  /**
   * @param {AdministratorInput} input
   */
  static async create(input) {
    const { name, lastName, nationalId, username, email, password } = input;
    const profile = { name, lastName, nationalId, username, email };
    try {
      return await User.create({
        ...profile,
        passwordHash: await hashPassword(password),
        role: USER_ROLE.ADMIN,
        active: true,
        activationPending: false,
      });
    } catch (error) {
      if (error instanceof MongoServerError && error.code === 11000)
        throw new AdminConflict('El usuario, correo o cédula ya está registrado.');
      throw error;
    }
  }

  /**
   * La edición exige contraseña nueva según el enunciado. Revoca sesiones
   * y enlaces de recuperación emitidos antes del cambio de identidad.
   * @param {string} actorId
   * @param {string} id
   * @param {AdministratorInput} input
   */
  static async edit(actorId, id, input) {
    if (!isUserId(id) || id.toLowerCase() === actorId.toLowerCase()) return false;
    const { name, lastName, nationalId, username, email, password } = input;
    const profile = { name, lastName, nationalId, username, email };
    try {
      const result = await User.updateOne(
        { _id: id, role: USER_ROLE.ADMIN },
        {
          $set: {
            ...profile,
            passwordHash: await hashPassword(password),
            activationPending: false,
          },
          $inc: { credentialVersion: 1 },
          $unset: { activationHash: 1, activationExpiresAt: 1, resetHash: 1, resetExpiresAt: 1 },
        },
        { runValidators: true },
      ).exec();
      return result.matchedCount === 1;
    } catch (error) {
      if (error instanceof MongoServerError && error.code === 11000)
        throw new AdminConflict('El usuario, correo o cédula ya está registrado.');
      throw error;
    }
  }

  /**
   * El estado deseado es explícito, no se invierte el estado actual.
   * @param {string} actorId
   * @param {UserRole} role
   * @param {string} id
   * @param {boolean} active
   */
  static async setActive(actorId, role, id, active) {
    if (!isUserId(id) || id.toLowerCase() === actorId.toLowerCase()) return false;
    return mongoose.connection.transaction(async (session) => {
      const result = await User.updateOne(
        { _id: id, role, active: !active },
        {
          $set: { active, activationPending: false },
          $inc: { credentialVersion: 1 },
          $unset: { activationHash: 1, activationExpiresAt: 1, resetHash: 1, resetExpiresAt: 1 },
        },
        { session },
      ).exec();
      if (
        result.modifiedCount &&
        !active &&
        role === USER_ROLE.DELIVERY &&
        (await Order.exists({ deliveryId: id, status: ORDER_STATUS.IN_PROGRESS }).session(session))
      ) {
        throw new AdminConflict('No se puede inactivar un delivery con un pedido en proceso.');
      }
      if (
        result.modifiedCount &&
        !active &&
        role === USER_ROLE.COMMERCE &&
        (await Order.exists({ commerceId: id, status: ORDER_STATUS.PENDING }).session(session))
      ) {
        throw new AdminConflict('No se puede inactivar un comercio con pedidos pendientes.');
      }
      return result.modifiedCount === 1;
    });
  }
}
