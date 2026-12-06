import mongoose from 'mongoose';
import { MAX_PRICE_CENTS } from './price.js';

const schema = new mongoose.Schema(
  {
    commerceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, required: true, trim: true, maxlength: 500 },
    priceCents: {
      type: Number,
      required: true,
      min: 1,
      max: MAX_PRICE_CENTS,
      validate: Number.isSafeInteger,
    },
    image: { type: Buffer, required: true, select: false },
  },
  { timestamps: true },
);

schema.index({ commerceId: 1, _id: 1 });
schema.index({ commerceId: 1, categoryId: 1 });

export const Product = mongoose.model('Product', schema);
