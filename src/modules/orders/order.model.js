import mongoose from 'mongoose';

import { ORDER_STATUS } from './order.constants.js';

export { ORDER_STATUS };

const lineSchema = new mongoose.Schema(
  {
    productId: { type: mongoose.Schema.Types.ObjectId, required: true },
    name: { type: String, required: true },
    priceCents: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
    image: { type: Buffer, required: true },
  },
  { _id: false },
);

const addressSchema = new mongoose.Schema(
  {
    addressId: { type: mongoose.Schema.Types.ObjectId, required: true },
    name: { type: String, required: true },
    description: { type: String, required: true },
  },
  { _id: false },
);

const schema = new mongoose.Schema(
  {
    clientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },
    commerceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },
    deliveryId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    assignedAt: { type: Date },
    completedAt: { type: Date },
    commerceName: { type: String, required: true },
    commerceLogo: { type: Buffer, select: false },
    address: { type: addressSchema, required: true, select: false },
    lines: { type: [lineSchema], required: true, select: false },
    itemCount: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
    subtotalCents: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
    itbisBasisPoints: {
      type: Number,
      required: true,
      min: 0,
      max: 10000,
      validate: Number.isInteger,
    },
    itbisAmountCents: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
    totalCents: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
    status: {
      type: String,
      enum: Object.values(ORDER_STATUS),
      required: true,
      default: ORDER_STATUS.PENDING,
    },
  },
  { timestamps: true },
);

schema.index({ createdAt: 1 });
schema.index({ clientId: 1, createdAt: -1, _id: -1 });
schema.index({ commerceId: 1, status: 1, createdAt: -1, _id: -1 });
schema.index({ commerceId: 1, createdAt: -1, _id: -1 });

schema.index({ deliveryId: 1, status: 1 });
schema.index({ deliveryId: 1, createdAt: -1, _id: -1 });
schema.index(
  { deliveryId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: ORDER_STATUS.IN_PROGRESS,
      deliveryId: { $type: 'objectId' },
    },
  },
);

export const Order = mongoose.model('Order', schema);
