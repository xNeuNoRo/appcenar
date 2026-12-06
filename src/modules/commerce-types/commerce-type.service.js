import mongoose from 'mongoose';
import { MongoServerError } from 'mongodb';
import { CommerceType } from './commerce-type.model.js';
import { User } from '../users/user.model.js';
import { USER_ROLE } from '../users/user.constants.js';
import { normalizeImage } from '../../infrastructure/storage/image.js';
import { literalSearch, searchText } from '../../shared/search.js';

import { Category } from '../commerce/category.model.js';
import { Favorite } from '../client/favorite.model.js';
import { Cart } from '../orders/cart.model.js';
import { Order, ORDER_STATUS } from '../orders/order.model.js';
import { Product } from '../commerce/product.model.js';

const PAGE_SIZE = 30;

export class CommerceTypeConflict extends Error {}

/** @param {unknown} id */
export function isCommerceTypeId(id) {
  return typeof id === 'string' && /^[a-f0-9]{24}$/i.test(id);
}

/** @typedef {{name: string, description: string}} CommerceTypeInput */

export class CommerceTypeService {
  /**
   * Cuenta comercios de la página en una sola consulta, sin cargar sus perfiles.
   * @param {unknown} cursor
   * @param {unknown} [search]
   */
  static async list(cursor, search) {
    const q = searchText(search);
    const filter = {
      ...(q ? { name: literalSearch(q) } : {}),
      ...(isCommerceTypeId(cursor) ? { _id: { $gt: cursor } } : {}),
    };
    const types = await CommerceType.find(filter)
      .select('name description')
      .sort({ _id: 1 })
      .limit(PAGE_SIZE + 1)
      .lean()
      .exec();

    const rows = types.slice(0, PAGE_SIZE);
    /** @type {{_id: mongoose.Types.ObjectId, count: number}[]} */
    const counts = await User.aggregate([
      {
        $match: {
          role: USER_ROLE.COMMERCE,
          commerceType: { $in: rows.map((type) => type._id) },
        },
      },
      { $group: { _id: '$commerceType', count: { $sum: 1 } } },
    ]).exec();
    const totals = new Map(counts.map((entry) => [String(entry._id), entry.count]));

    return {
      rows: rows.map((type) => ({
        id: String(type._id),
        name: type.name,
        description: type.description,
        commerceCount: totals.get(String(type._id)) ?? 0,
      })),
      nextCursor: types.length > PAGE_SIZE ? String(rows.at(-1)?._id) : null,
    };
  }

  /** @param {unknown} id */
  static async find(id) {
    if (!isCommerceTypeId(id)) return null;
    return CommerceType.findById(id).select('name description').lean().exec();
  }

  /** @param {unknown} id */
  static async icon(id) {
    if (!isCommerceTypeId(id)) return null;
    return CommerceType.findById(id).select('+icon').exec();
  }

  /** @param {CommerceTypeInput} input @param {Buffer} file */
  static async create(input, file) {
    const icon = await normalizeImage(file);
    try {
      return await CommerceType.create({ ...input, icon });
    } catch (error) {
      if (error instanceof MongoServerError && error.code === 11000)
        throw new CommerceTypeConflict('Ya existe un tipo de comercio con ese nombre.');
      throw error;
    }
  }

  /** @param {string} id @param {CommerceTypeInput} input @param {Buffer} [file] */
  static async edit(id, input, file) {
    if (!isCommerceTypeId(id)) return false;
    const fields = file ? { ...input, icon: await normalizeImage(file) } : input;
    try {
      const result = await CommerceType.updateOne(
        { _id: id },
        { $set: fields },
        { runValidators: true },
      ).exec();
      return result.matchedCount === 1;
    } catch (error) {
      if (error instanceof MongoServerError && error.code === 11000)
        throw new CommerceTypeConflict('Ya existe un tipo de comercio con ese nombre.');
      throw error;
    }
  }

  /** @param {string} id */
  static async countCommerces(id) {
    return User.countDocuments({ role: USER_ROLE.COMMERCE, commerceType: id }).exec();
  }

  /**
   * El registro comercial escribe primero el mismo tipo dentro de su transacción.
   * Así MongoDB detecta el conflicto de escritura y reintenta con un snapshot nuevo.
   * Se eliminan únicamente las dependencias que existen actualmente.
   *
   * @param {string} id
   */
  static async remove(id) {
    if (!isCommerceTypeId(id)) return false;
    return mongoose.connection.transaction(async (session) => {
      const result = await CommerceType.deleteOne({ _id: id }, { session }).exec();
      if (result.deletedCount !== 1) return false;

      const filter = { role: USER_ROLE.COMMERCE, commerceType: id };
      const users = await User.find(filter).select('_id').session(session).lean().exec();
      const commerceIds = users.map((user) => user._id);
      // El catálogo coordina sus escrituras mediante el documento User.
      await User.deleteMany(filter, { session }).exec();
      if (
        await Order.exists({
          commerceId: { $in: commerceIds },
          status: { $in: [ORDER_STATUS.PENDING, ORDER_STATUS.IN_PROGRESS] },
        }).session(session)
      ) {
        throw new CommerceTypeConflict(
          'No se pueden eliminar comercios con pedidos pendientes o en proceso.',
        );
      }
      await Cart.deleteMany({ commerceId: { $in: commerceIds } }, { session }).exec();
      await Favorite.deleteMany({ commerceId: { $in: commerceIds } }, { session }).exec();
      await Product.deleteMany({ commerceId: { $in: commerceIds } }, { session }).exec();
      await Category.deleteMany({ commerceId: { $in: commerceIds } }, { session }).exec();
      return true;
    });
  }
}
