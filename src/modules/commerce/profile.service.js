import { MongoServerError } from 'mongodb';
import { User } from '../users/user.model.js';
import { USER_ROLE } from '../users/user.constants.js';
import { normalizeImage } from '../../infrastructure/storage/image.js';
import { CatalogConflict } from './catalog.service.js';

/** @typedef {{email: string, phone: string, openingTime: string, closingTime: string}} ProfileInput */

export class CommerceProfileService {
  /** @param {string} id */
  static async find(id) {
    return User.findOne({ _id: id, role: USER_ROLE.COMMERCE, active: true })
      .select('name email phone openingTime closingTime')
      .lean()
      .exec();
  }

  /** @param {string} id @param {ProfileInput} input @param {Buffer} [file] */
  static async update(id, input, file) {
    const image = file ? await normalizeImage(file) : undefined;
    try {
      const result = await User.updateOne(
        { _id: id, role: USER_ROLE.COMMERCE, active: true },
        {
          $set: { ...input, ...(image ? { image } : {}) },
          // Los enlaces de recuperación previos no deben sobrevivir al cambio de correo.
          $unset: { resetHash: 1, resetExpiresAt: 1 },
        },
        { runValidators: true },
      ).exec();
      return result.matchedCount === 1;
    } catch (error) {
      if (error instanceof MongoServerError && error.code === 11000) {
        throw new CatalogConflict('El correo ya está registrado.');
      }
      throw error;
    }
  }
}
