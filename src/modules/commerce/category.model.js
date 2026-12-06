import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    commerceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, required: true, trim: true, maxlength: 500 },
  },
  { timestamps: true },
);

schema.index({ commerceId: 1, _id: 1 });

export const Category = mongoose.model('Category', schema);
