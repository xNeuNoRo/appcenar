import mongoose from 'mongoose';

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
  },
  { timestamps: true },
);

schema.index({ clientId: 1, commerceId: 1 }, { unique: true });
schema.index({ commerceId: 1 });

export const Favorite = mongoose.model('Favorite', schema);
