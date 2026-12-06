import mongoose from 'mongoose';
import { USER_ROLE } from './user.constants.js';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 160 },
    username: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      match: /^[a-z0-9._-]{3,64}$/,
      unique: true,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
      match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
      unique: true,
    },
    nationalId: { type: String, match: /^\d{11}$/, unique: true, sparse: true },
    lastName: { type: String, trim: true, maxlength: 80 },
    phone: { type: String, trim: true, maxlength: 32 },
    image: { type: Buffer, select: false },
    // Coordina las escrituras de carrito y checkout de un cliente.
    orderRevision: { type: Number, default: 0, select: false },
    // Coordina las mutaciones del catálogo con la eliminación del comercio.
    catalogRevision: { type: Number, default: 0, select: false },
    commerceType: { type: mongoose.Schema.Types.ObjectId, ref: 'CommerceType', index: true },
    openingTime: { type: String, match: /^(?:[01]\d|2[0-3]):[0-5]\d$/ },
    closingTime: { type: String, match: /^(?:[01]\d|2[0-3]):[0-5]\d$/ },
    activationPending: { type: Boolean, default: false },
    activationHash: { type: String, select: false },
    activationExpiresAt: { type: Date, select: false },
    resetHash: { type: String, select: false },
    resetExpiresAt: { type: Date, select: false },
    credentialVersion: { type: Number, default: 0, min: 0, select: false },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: Object.values(USER_ROLE), required: true, immutable: true },
    active: { type: Boolean, required: true, default: false },
  },
  { timestamps: true },
);

userSchema.index({ role: 1, createdAt: -1, _id: -1 });
userSchema.index({ role: 1, active: 1, _id: 1 });
userSchema.index({ role: 1, active: 1, commerceType: 1, _id: 1 });

// Los índices son dispersos: la mayoría de cuentas no tiene un token vigente.
userSchema.index({ activationHash: 1 }, { unique: true, sparse: true });
userSchema.index({ resetHash: 1 }, { unique: true, sparse: true });

export const User = mongoose.model('User', userSchema);
