import mongoose from 'mongoose';
import { Category } from './category.model.js';
import { Product } from './product.model.js';
import { User } from '../users/user.model.js';
import { USER_ROLE } from '../users/user.constants.js';
import { normalizeImage } from '../../infrastructure/storage/image.js';
import { literalSearch, searchText } from '../../shared/search.js';

const PAGE_SIZE = 30;

/** @param {unknown} id @returns {id is string} */
export function isCatalogId(id) {
  return typeof id === 'string' && /^[a-f0-9]{24}$/i.test(id);
}

export class CatalogConflict extends Error {}

/** @typedef {{name: string, description: string}} CategoryInput */
/** @typedef {CategoryInput & {categoryId: string, priceCents: number}} ProductInput */

/**
 * Serializa las mutaciones del catálogo de un comercio y compite con su
 * eliminación o suspensión. El procesamiento de imágenes ocurre fuera del retry.
 * @template T
 * @param {string} commerceId
 * @param {(session: import('mongoose').ClientSession) => Promise<T>} operation
 */
async function mutate(commerceId, operation) {
  return mongoose.connection.transaction(async (session) => {
    const result = await User.updateOne(
      { _id: commerceId, role: USER_ROLE.COMMERCE, active: true },
      { $inc: { catalogRevision: 1 } },
      { session, timestamps: false },
    ).exec();
    if (result.matchedCount !== 1) throw new CatalogConflict('El comercio ya no está activo.');
    return operation(session);
  });
}

export class CatalogService {
  /** @param {string} commerceId @param {unknown} cursor @param {unknown} [search] */
  static async categories(commerceId, cursor, search) {
    const q = searchText(search);
    const filter = {
      commerceId,
      ...(q ? { name: literalSearch(q) } : {}),
      ...(isCatalogId(cursor) ? { _id: { $gt: cursor } } : {}),
    };
    const all = await Category.find(filter)
      .sort({ _id: 1 })
      .limit(PAGE_SIZE + 1)
      .lean()
      .exec();
    const rows = all.slice(0, PAGE_SIZE);
    /** @type {{_id: mongoose.Types.ObjectId, count: number}[]} */
    const counts = await Product.aggregate([
      {
        $match: {
          commerceId: new mongoose.Types.ObjectId(commerceId),
          categoryId: { $in: rows.map((row) => row._id) },
        },
      },
      { $group: { _id: '$categoryId', count: { $sum: 1 } } },
    ]).exec();
    const totals = new Map(counts.map((row) => [String(row._id), row.count]));
    return {
      rows: rows.map((row) => ({
        ...row,
        id: String(row._id),
        count: totals.get(String(row._id)) ?? 0,
      })),
      nextCursor: all.length > PAGE_SIZE ? String(rows.at(-1)?._id) : null,
    };
  }

  /** @param {string} commerceId */
  static async options(commerceId) {
    return Category.find({ commerceId }).select('name').sort({ name: 1, _id: 1 }).lean().exec();
  }

  /** @param {string} commerceId @param {unknown} id */
  static async category(commerceId, id) {
    if (!isCatalogId(id)) return null;
    return Category.findOne({ commerceId, _id: id }).lean().exec();
  }

  /** @param {string} commerceId @param {string} categoryId */
  static categoryProductCount(commerceId, categoryId) {
    return Product.countDocuments({ commerceId, categoryId }).exec();
  }

  /** @param {string} commerceId @param {CategoryInput} input @param {string} [id] */
  static async saveCategory(commerceId, input, id) {
    if (id !== undefined && !isCatalogId(id)) return false;
    return mutate(commerceId, async (session) => {
      if (id === undefined) {
        await Category.create([{ ...input, commerceId }], { session });
        return true;
      }
      const result = await Category.updateOne(
        { commerceId, _id: id },
        { $set: input },
        { session, runValidators: true },
      ).exec();
      return result.matchedCount === 1;
    });
  }

  /** @param {string} commerceId @param {string} id */
  static async removeCategory(commerceId, id) {
    if (!isCatalogId(id)) return false;
    return mutate(commerceId, async (session) => {
      const result = await Category.deleteOne({ commerceId, _id: id }, { session }).exec();
      if (!result.deletedCount) return false;
      await Product.deleteMany({ commerceId, categoryId: id }, { session }).exec();
      return true;
    });
  }

  /**
   * @param {string} commerceId
   * @param {unknown} cursor
   * @param {unknown} [search]
   * @param {unknown} [categoryId]
   */
  static async products(commerceId, cursor, search, categoryId) {
    const q = searchText(search);
    const filter = {
      commerceId,
      ...(q ? { name: literalSearch(q) } : {}),
      ...(isCatalogId(categoryId) ? { categoryId } : {}),
      ...(isCatalogId(cursor) ? { _id: { $gt: cursor } } : {}),
    };
    const all = await Product.find(filter)
      .sort({ _id: 1 })
      .limit(PAGE_SIZE + 1)
      .lean()
      .exec();
    const rows = all.slice(0, PAGE_SIZE);
    const categories = await Category.find({
      commerceId,
      _id: { $in: rows.map((row) => row.categoryId) },
    })
      .select('name')
      .lean()
      .exec();
    const names = new Map(categories.map((row) => [String(row._id), row.name]));
    return {
      rows: rows.map((row) => ({
        ...row,
        id: String(row._id),
        categoryName: names.get(String(row.categoryId)),
      })),
      nextCursor: all.length > PAGE_SIZE ? String(rows.at(-1)?._id) : null,
    };
  }

  /** @param {string} commerceId @param {unknown} id @param {boolean} [withImage] */
  static async product(commerceId, id, withImage = false) {
    if (!isCatalogId(id)) return null;
    const query = Product.findOne({ commerceId, _id: id });
    if (withImage) query.select('+image');
    return query.exec();
  }

  /** @param {string} commerceId @param {ProductInput} input @param {Buffer | undefined} file @param {string} [id] */
  static async saveProduct(commerceId, input, file, id) {
    if (id !== undefined && !isCatalogId(id)) return false;
    const image = file ? await normalizeImage(file) : undefined;
    if (id === undefined && !image) throw new CatalogConflict('Selecciona una imagen.');
    return mutate(commerceId, async (session) => {
      if (!(await Category.exists({ commerceId, _id: input.categoryId }).session(session))) {
        throw new CatalogConflict('Selecciona una categoría de tu comercio.');
      }
      const fields = { ...input, ...(image ? { image } : {}) };
      if (id === undefined) {
        await Product.create([{ ...fields, commerceId }], { session });
        return true;
      }
      const result = await Product.updateOne(
        { commerceId, _id: id },
        { $set: fields },
        { session, runValidators: true },
      ).exec();
      return result.matchedCount === 1;
    });
  }

  /** @param {string} commerceId @param {string} id */
  static async removeProduct(commerceId, id) {
    if (!isCatalogId(id)) return false;
    return mutate(commerceId, async (session) => {
      const result = await Product.deleteOne({ commerceId, _id: id }, { session }).exec();
      return result.deletedCount === 1;
    });
  }
}
