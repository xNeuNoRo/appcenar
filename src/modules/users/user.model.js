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
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: Object.values(USER_ROLE), required: true, immutable: true },
    active: { type: Boolean, required: true, default: false },
  },
  { timestamps: true },
);

export const User = mongoose.model('User', userSchema);
