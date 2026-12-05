import mongoose from 'mongoose';

const commerceTypeSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100, unique: true },
    description: { type: String, required: true, trim: true, maxlength: 500 },
    icon: { type: Buffer, required: true, select: false },
    // Escritura de coordinación entre el registro y el borrado en cascada.
    registrationRevision: { type: Number, default: 0, select: false },
  },
  { timestamps: true },
);

export const CommerceType = mongoose.model('CommerceType', commerceTypeSchema);
