import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    _id: { type: String, default: 'global' },
    // Centésimas de punto porcentual: 18% = 1800. Evita floats en la persistencia.
    itbisBasisPoints: {
      type: Number,
      required: true,
      default: 1800,
      min: 0,
      max: 10000,
      validate: Number.isInteger,
    },
  },
  { timestamps: true },
);

export const Settings = mongoose.model('Settings', schema);
