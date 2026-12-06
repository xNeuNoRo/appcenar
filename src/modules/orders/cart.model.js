import mongoose from 'mongoose';
export const MAX_CART_ITEMS = 30;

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
