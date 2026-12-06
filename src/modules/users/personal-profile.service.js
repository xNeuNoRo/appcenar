import { User } from './user.model.js';
import { normalizeImage } from '../../infrastructure/storage/image.js';

/** @typedef {{name: string, lastName: string, phone: string}} ProfileInput */

/** @typedef {typeof import('./user.constants.js').USER_ROLE.CLIENT | typeof import('./user.constants.js').USER_ROLE.DELIVERY} PersonalRole */

export class PersonalProfileService {
  /** @param {string} actorId @param {PersonalRole} role */
  static async find(actorId, role) {
    return User.findOne({ _id: actorId, role, active: true })
      .select('name lastName phone')
      .lean()
      .exec();
  }

  /** @param {string} actorId @param {PersonalRole} role @param {ProfileInput} input @param {Buffer} [file] */
  static async update(actorId, role, input, file) {
    const image = file ? await normalizeImage(file) : undefined;
    const result = await User.updateOne(
      { _id: actorId, role, active: true },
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
