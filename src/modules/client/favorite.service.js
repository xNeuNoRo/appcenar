import { Favorite } from './favorite.model.js';
import { User } from '../users/user.model.js';
import { USER_ROLE } from '../users/user.constants.js';
import { isClientResourceId } from './marketplace.query.js';

export class FavoriteService {
  /** @param {string} clientId */
  static async list(clientId) {
    const favorites = await Favorite.find({ clientId })
      .select('commerceId')
      .sort({ commerceId: 1 })
      .lean()
      .exec();
    const commerces = await User.find({
      _id: { $in: favorites.map((favorite) => favorite.commerceId) },
      role: USER_ROLE.COMMERCE,
    })
      .select('name active openingTime closingTime')
      .lean()
      .exec();
    const byId = new Map(commerces.map((commerce) => [String(commerce._id), commerce]));
    return favorites.map((favorite) => {
      const id = String(favorite.commerceId);
      const commerce = byId.get(id);
      return {
        id,
        name: commerce?.name ?? 'Comercio no disponible',
        available: commerce?.active === true,
        openingTime: commerce?.openingTime,
        closingTime: commerce?.closingTime,
      };
    });
  }

  /** @param {string} clientId @param {unknown} id */
  static async find(clientId, id) {
    if (!isClientResourceId(id)) return null;
    if (!(await Favorite.exists({ clientId, commerceId: id }))) return null;
    const commerce = await User.findOne({ _id: id, role: USER_ROLE.COMMERCE })
      .select('name')
      .lean()
      .exec();
    return { id, name: commerce?.name ?? 'Comercio no disponible' };
  }

  /** @param {string} clientId @param {unknown} id */
  static async remove(clientId, id) {
    if (!isClientResourceId(id)) return false;
    const result = await Favorite.deleteOne({ clientId, commerceId: id }).exec();
    return result.deletedCount === 1;
  }
}
