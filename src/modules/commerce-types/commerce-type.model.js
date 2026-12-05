import mongoose from 'mongoose';

const commerceTypeSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100, unique: true },
    description: { type: String, required: true, trim: true, maxlength: 500 },
    icon: { type: Buffer, required: true, select: false },
  },
  { timestamps: true },
);

export const CommerceType = mongoose.model('CommerceType', commerceTypeSchema);
