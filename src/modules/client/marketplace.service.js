import mongoose from 'mongoose';
import { CommerceType } from '../commerce-types/commerce-type.model.js';
import { Category } from '../commerce/category.model.js';
import { Product } from '../commerce/product.model.js';
import { User } from '../users/user.model.js';
import { USER_ROLE } from '../users/user.constants.js';
import { Favorite } from './favorite.model.js';
import { isClientResourceId, literalSearch, searchText } from './marketplace.query.js';
import { formatPrice } from '../commerce/price.js';

const PAGE_SIZE = 24;
const activeCommerce = { role: USER_ROLE.COMMERCE, active: true };

export class MarketplaceService {
  static async types() {
    return CommerceType.find().select('name').sort({ name: 1, _id: 1 }).lean().exec();
  }

  /** @param {unknown} id */
  static async typeIcon(id) {
    if (!isClientResourceId(id)) return null;
    const type = await CommerceType.findById(id).select('icon').exec();
    return type?.icon ?? null;
  }

  /** @param {string} clientId @param {unknown} typeId @param {unknown} query @param {unknown} cursor */
  static async commerces(clientId, typeId, query, cursor) {
    if (typeId !== null && !isClientResourceId(typeId)) return null;
    const types = await this.types();
    const type = typeId === null ? null : types.find((item) => String(item._id) === typeId);
    if (typeId !== null && !type) return null;
    const search = searchText(query);
    const base = type
      ? { ...activeCommerce, commerceType: type._id }
      : { ...activeCommerce, commerceType: { $in: types.map((item) => item._id) } };
    const filter = search ? { ...base, name: literalSearch(search) } : base;
    const pageFilter = isClientResourceId(cursor) ? { ...filter, _id: { $gt: cursor } } : filter;
    const [total, matching, rows] = await Promise.all([
      User.countDocuments(base).exec(),
      search ? User.countDocuments(filter).exec() : Promise.resolve(null),
      User.find(pageFilter)
        .select('name commerceType openingTime closingTime')
        .sort({ _id: 1 })
        .limit(PAGE_SIZE + 1)
        .lean()
        .exec(),
    ]);
    const page = rows.slice(0, PAGE_SIZE);
    const favorites = await Favorite.find({
      clientId,
      commerceId: { $in: page.map((row) => row._id) },
    })
      .select('commerceId')
      .lean()
      .exec();
    const marked = new Set(favorites.map((row) => String(row.commerceId)));
    const typeNames = new Map(types.map((item) => [String(item._id), item.name]));
    return {
      type: type ? { id: String(type._id), name: type.name } : null,
      types: types.map((item) => ({ id: String(item._id), name: item.name })),
      cursor: isClientResourceId(cursor) ? cursor : '',
      search,
      total,
      matching: matching ?? total,
      rows: page.map((row) => ({
        id: String(row._id),
        name: row.name,
        typeId: String(row.commerceType),
        typeName: typeNames.get(String(row.commerceType)),
        openingTime: row.openingTime,
        closingTime: row.closingTime,
        favorite: marked.has(String(row._id)),
      })),
      nextCursor: rows.length > PAGE_SIZE ? String(page.at(-1)?._id) : null,
    };
  }

  /** @param {unknown} id */
  static async commerce(id) {
    if (!isClientResourceId(id)) return null;
    return User.findOne({ ...activeCommerce, _id: id })
      .select('name commerceType openingTime closingTime')
      .lean()
      .exec();
  }

  /** @param {unknown} id */
  static async catalog(id) {
    const commerce = await this.commerce(id);
    if (!commerce) return null;
    const [categories, products] = await Promise.all([
      Category.find({ commerceId: commerce._id })
        .select('name description')
        .sort({ name: 1, _id: 1 })
        .lean()
        .exec(),
      Product.find({ commerceId: commerce._id })
        .select('name description categoryId priceCents')
        .sort({ name: 1, _id: 1 })
        .lean()
        .exec(),
    ]);
    /** @type {Map<string, Array<{id: string, name: string, description: string, price: string}>>} */
    const groups = new Map();
    for (const product of products) {
      const key = String(product.categoryId);
      const group = groups.get(key) ?? [];
      group.push({
        id: String(product._id),
        name: product.name,
        description: product.description,
        price: formatPrice(product.priceCents),
      });
      groups.set(key, group);
    }
    return {
      commerce: {
        id: String(commerce._id),
        name: commerce.name,
        typeId: String(commerce.commerceType ?? ''),
        openingTime: commerce.openingTime,
        closingTime: commerce.closingTime,
      },
      categories: categories
        .map((category) => ({
          id: String(category._id),
          name: category.name,
          description: category.description,
          products: groups.get(String(category._id)) ?? [],
        }))
        .filter((category) => category.products.length > 0),
    };
  }

  /** @param {unknown} id */
  static async logo(id) {
    if (!isClientResourceId(id)) return null;
    const commerce = await User.findOne({ ...activeCommerce, _id: id })
      .select('image')
      .exec();
    return commerce?.image ?? null;
  }

  /** @param {unknown} commerceId @param {unknown} productId */
  static async productImage(commerceId, productId) {
    if (!isClientResourceId(commerceId) || !isClientResourceId(productId)) return null;
    if (!(await this.commerce(commerceId))) return null;
    const product = await Product.findOne({ commerceId, _id: productId }).select('image').exec();
    return product?.image ?? null;
  }

  /** @param {string} clientId @param {string} commerceId @param {string} typeId */
  static async addFavorite(clientId, commerceId, typeId) {
    if (!isClientResourceId(commerceId) || !isClientResourceId(typeId)) return false;
    return mongoose.connection.transaction(async (session) => {
      // Escribe el comercio para competir con suspensión y borrado en cascada.
      const commerce = await User.updateOne(
        { ...activeCommerce, _id: commerceId, commerceType: typeId },
        { $inc: { catalogRevision: 1 } },
        { session, timestamps: false },
      ).exec();
      if (!commerce.matchedCount) return false;
      await Favorite.updateOne(
        { clientId, commerceId },
        { $setOnInsert: { clientId, commerceId, createdAt: new Date(), updatedAt: new Date() } },
        { upsert: true, session, timestamps: false },
      ).exec();
      return true;
    });
  }
}
