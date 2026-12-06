import mongoose from 'mongoose';
import { MAX_CART_ITEMS } from './order-totals.js';

const schema = new mongoose.Schema(
  {
    clientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
      unique: true,
    },
    commerceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
      index: true,
    },
    productIds: {
      type: [mongoose.Schema.Types.ObjectId],
      required: true,
      validate: {
        /** @param {mongoose.Types.ObjectId[]} ids */
        validator: (ids) =>
          ids.length > 0 &&
          ids.length <= MAX_CART_ITEMS &&
          new Set(ids.map(String)).size === ids.length,
      },
    },
  },
  { timestamps: true },
);

export const Cart = mongoose.model('Cart', schema);
