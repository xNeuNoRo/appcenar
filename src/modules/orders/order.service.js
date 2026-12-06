import { createHash } from 'node:crypto';
import mongoose from 'mongoose';
import { BSON } from 'mongodb';
import { Cart, MAX_CART_ITEMS } from './cart.model.js';
import { Order, ORDER_STATUS } from './order.model.js';
import { calculateOrderTotals } from './order-totals.js';
import { User } from '../users/user.model.js';
import { USER_ROLE } from '../users/user.constants.js';
import { Product } from '../commerce/product.model.js';
import { Address } from '../client/address.model.js';
import { Settings } from '../settings/settings.model.js';
import { isClientResourceId } from '../client/marketplace.query.js';
import { formatPrice } from '../commerce/price.js';

export class OrderConflict extends Error {}

/** @param {unknown} id */
function requireId(id) {
  if (!isClientResourceId(id)) throw new OrderConflict('Recurso no disponible.');
  return id.toLowerCase();
}

/** @param {string} clientId @param {mongoose.ClientSession} session */
async function lockClient(clientId, session) {
  const result = await User.updateOne(
    { _id: clientId, role: USER_ROLE.CLIENT, active: true },
    { $inc: { orderRevision: 1 } },
    { session, timestamps: false },
  ).exec();
  if (!result.matchedCount) throw new OrderConflict('La cuenta no está disponible.');
}

/** @param {string} commerceId @param {mongoose.ClientSession} session */
async function lockCommerce(commerceId, session) {
  const result = await User.updateOne(
    { _id: commerceId, role: USER_ROLE.COMMERCE, active: true },
    { $inc: { catalogRevision: 1 } },
    { session, timestamps: false },
  ).exec();
  if (!result.matchedCount) throw new OrderConflict('El comercio ya no está disponible.');
}

/** @param {string} cartId @param {{id: string, priceCents: number}[]} lines @param {number} rate */
function quoteHash(cartId, lines, rate) {
  return createHash('sha256')
    .update(JSON.stringify([cartId, lines.map((line) => [line.id, line.priceCents]), rate]))
    .digest('hex');
}

export class OrderService {
  /** @param {string} clientId @param {string} commerceId */
  static async cartView(clientId, commerceId) {
    const cart = await Cart.findOne({ clientId }).lean().exec();
    if (!cart || String(cart.commerceId) !== commerceId) {
      return {
        rows: [],
        subtotal: '0.00',
        ready: false,
        otherCommerce: cart ? String(cart.commerceId) : null,
        cartId: cart ? String(cart._id) : null,
        itemCount: cart?.productIds.length ?? 0,
        hasUnavailable: false,
      };
    }
    const products = await Product.find({ commerceId, _id: { $in: cart.productIds } })
      .select('name priceCents')
      .lean()
      .exec();
    const byId = new Map(products.map((product) => [String(product._id), product]));
    const rows = cart.productIds.map((id) => {
      const product = byId.get(String(id));
      return {
        id: String(id),
        name: product?.name ?? 'Producto no disponible',
        price: product ? formatPrice(product.priceCents) : null,
        priceCents: product?.priceCents ?? 0,
      };
    });
    return {
      rows,
      subtotal: formatPrice(rows.reduce((sum, row) => sum + row.priceCents, 0)),
      ready: rows.length > 0 && rows.every((row) => row.priceCents > 0),
      otherCommerce: null,
      cartId: String(cart._id),
      itemCount: rows.length,
      hasUnavailable: rows.some((row) => row.priceCents <= 0),
    };
  }

  /** @param {string} clientId @param {unknown} commerce @param {unknown} product */
  static async add(clientId, commerce, product) {
    const commerceId = requireId(commerce);
    const productId = requireId(product);
    return mongoose.connection.transaction(async (session) => {
      await lockClient(clientId, session);
      await lockCommerce(commerceId, session);
      if (!(await Product.exists({ _id: productId, commerceId }).session(session))) {
        throw new OrderConflict('El producto no pertenece al comercio o ya no existe.');
      }
      const cart = await Cart.findOne({ clientId }).session(session).exec();
      if (cart && String(cart.commerceId) !== commerceId)
        throw new OrderConflict('Vacía el carrito anterior antes de cambiar de comercio.');
      if (!cart) {
        await Cart.create([{ clientId, commerceId, productIds: [productId] }], { session });
        return;
      }
      if (cart.productIds.some((id) => String(id) === productId)) return;
      if (cart.productIds.length >= MAX_CART_ITEMS)
        throw new OrderConflict('El carrito admite hasta 30 productos distintos.');
      cart.productIds.push(new mongoose.Types.ObjectId(productId));
      await cart.save({ session });
    });
  }

  /** @param {string} clientId @param {unknown} commerce @param {unknown} product */
  static async remove(clientId, commerce, product) {
    const commerceId = requireId(commerce);
    const productId = requireId(product);
    return mongoose.connection.transaction(async (session) => {
      await lockClient(clientId, session);
      const cart = await Cart.findOne({ clientId, commerceId }).session(session).exec();
      if (!cart) return;
      cart.productIds = cart.productIds.filter((id) => String(id) !== productId);
      if (!cart.productIds.length) await cart.deleteOne({ session });
      else await cart.save({ session });
    });
  }

  /**
   * El identificador esperado evita borrar un carrito nuevo desde una pestaña antigua.
   * @param {string} clientId
   * @param {unknown} expectedCart
   */
  static async clear(clientId, expectedCart) {
    const cartId = requireId(expectedCart);
    return mongoose.connection.transaction(async (session) => {
      await lockClient(clientId, session);
      const result = await Cart.deleteOne({ clientId, _id: cartId }, { session }).exec();
      if (!result.deletedCount) {
        throw new OrderConflict('El carrito cambió. Revisa tu pedido antes de vaciarlo.');
      }
    });
  }

  /** @param {string} clientId @param {string} commerceId */
  static async quote(clientId, commerceId) {
    requireId(commerceId);
    const cart = await Cart.findOne({ clientId, commerceId }).lean().exec();
    if (!cart) throw new OrderConflict('Agrega productos antes de continuar.');
    const commerce = await User.findOne({ _id: commerceId, role: USER_ROLE.COMMERCE, active: true })
      .select('name')
      .lean()
      .exec();
    if (!commerce) throw new OrderConflict('El comercio ya no está disponible.');
    const products = await Product.find({ commerceId, _id: { $in: cart.productIds } })
      .select('name priceCents')
      .lean()
      .exec();
    const byId = new Map(products.map((product) => [String(product._id), product]));
    const lines = cart.productIds.map((id) => {
      const product = byId.get(String(id));
      if (!product) throw new OrderConflict('Retira del carrito los productos no disponibles.');
      return { id: String(id), name: product.name, priceCents: product.priceCents };
    });
    const settings = await Settings.findById('global').lean().exec();
    const rate = settings?.itbisBasisPoints ?? 1800;
    const totals = calculateOrderTotals(
      lines.map((line) => line.priceCents),
      rate,
    );
    return {
      cartId: String(cart._id),
      quote: quoteHash(String(cart._id), lines, rate),
      commerce: { id: commerceId, name: commerce.name },
      lines: lines.map((line) => ({
        id: line.id,
        name: line.name,
        price: formatPrice(line.priceCents),
      })),
      itemCount: lines.length,
      subtotal: formatPrice(totals.subtotalCents),
      tax: formatPrice(totals.itbisAmountCents),
      total: formatPrice(totals.totalCents),
      itbis: rate / 100,
    };
  }

  /** @param {string} clientId @param {unknown} commerce @param {unknown} cart @param {unknown} address @param {unknown} quote */
  static async place(clientId, commerce, cart, address, quote) {
    const commerceId = requireId(commerce);
    const cartId = requireId(cart);
    const addressId = requireId(address);
    if (typeof quote !== 'string' || !/^[a-f0-9]{64}$/.test(quote))
      throw new OrderConflict('Actualiza la cotización.');
    return mongoose.connection.transaction(async (session) => {
      await lockClient(clientId, session);
      const existing = await Order.exists({ _id: cartId, clientId, commerceId }).session(session);
      if (existing) return String(existing._id);
      await lockCommerce(commerceId, session);
      const current = await Cart.findOne({ _id: cartId, clientId, commerceId })
        .session(session)
        .exec();
      if (!current) throw new OrderConflict('El carrito cambió. Vuelve al catálogo.');
      const destination = await Address.findOne({ _id: addressId, clientId })
        .session(session)
        .lean()
        .exec();
      if (!destination) throw new OrderConflict('Selecciona una dirección de tu cuenta.');
      const shop = await User.findById(commerceId).select('name image').session(session).exec();
      if (!shop) throw new OrderConflict('El comercio ya no está disponible.');
      const products = await Product.find({ commerceId, _id: { $in: current.productIds } })
        .select('name priceCents image')
        .session(session)
        .exec();
      const byId = new Map(products.map((product) => [String(product._id), product]));
      const lines = current.productIds.map((id) => {
        const product = byId.get(String(id));
        if (!product) throw new OrderConflict('Retira del carrito los productos no disponibles.');
        return {
          productId: id,
          name: product.name,
          priceCents: product.priceCents,
          image: product.image,
        };
      });
      const settings = await Settings.findById('global').session(session).lean().exec();
      const rate = settings?.itbisBasisPoints ?? 1800;
      if (
        quoteHash(
          cartId,
          lines.map((line) => ({ id: String(line.productId), priceCents: line.priceCents })),
          rate,
        ) !== quote
      ) {
        throw new OrderConflict(
          'Los precios, el carrito o el ITBIS cambiaron. Revisa el nuevo total antes de confirmar.',
        );
      }
      const data = {
        _id: current._id,
        clientId,
        commerceId,
        commerceName: shop.name,
        commerceLogo: shop.image,
        address: {
          addressId: destination._id,
          name: destination.name,
          description: destination.description,
        },
        lines,
        itemCount: lines.length,
        ...calculateOrderTotals(
          lines.map((line) => line.priceCents),
          rate,
        ),
        itbisBasisPoints: rate,
        status: ORDER_STATUS.PENDING,
      };
      // Margen para metadatos BSON y timestamps del documento final.
      if (BSON.calculateObjectSize(data) > 15 * 1024 * 1024)
        throw new OrderConflict('El pedido es demasiado grande. Reduce los productos.');
      await Order.create([data], { session });
      await current.deleteOne({ session });
      return cartId;
    });
  }
}
