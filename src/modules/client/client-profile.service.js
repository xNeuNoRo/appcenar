import { User } from '../users/user.model.js';
import { USER_ROLE } from '../users/user.constants.js';
import { normalizeImage } from '../../infrastructure/storage/image.js';

/** @typedef {{name: string, lastName: string, phone: string}} ProfileInput */

export class ClientProfileService {
  /** @param {string} clientId */
  static async find(clientId) {
    return User.findOne({ _id: clientId, role: USER_ROLE.CLIENT, active: true })
      .select('name lastName phone')
      .lean()
      .exec();
  }

  /** @param {string} clientId @param {ProfileInput} input @param {Buffer} [file] */
  static async update(clientId, input, file) {
    const image = file ? await normalizeImage(file) : undefined;
    const result = await User.updateOne(
      { _id: clientId, role: USER_ROLE.CLIENT, active: true },
      {
        $set: {
          name: input.name,
          lastName: input.lastName,
          phone: input.phone,
          ...(image ? { image } : {}),
        },
      },
      { runValidators: true },
    ).exec();
    return result.matchedCount === 1;
  }
}
