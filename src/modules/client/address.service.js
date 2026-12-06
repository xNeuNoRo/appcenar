import { Address } from './address.model.js';
import { isClientResourceId } from './marketplace.query.js';

/** @typedef {{name: string, description: string}} AddressInput */

export class AddressService {
  /** @param {string} clientId */
  static async list(clientId) {
    const rows = await Address.find({ clientId })
      .select('name description')
      .sort({ _id: 1 })
      .lean()
      .exec();
    return rows.map((row) => ({
      id: String(row._id),
      name: row.name,
      description: row.description,
    }));
  }

  /** @param {string} clientId @param {unknown} id */
  static async find(clientId, id) {
    if (!isClientResourceId(id)) return null;
    return Address.findOne({ clientId, _id: id }).select('name description').lean().exec();
  }

  /** @param {string} clientId @param {AddressInput} input @param {string} [id] */
  static async save(clientId, input, id) {
    const fields = { name: input.name, description: input.description };
    if (id === undefined) {
      const address = await Address.create({ clientId, ...fields });
      return String(address._id);
    }
    if (!isClientResourceId(id)) return false;
    const result = await Address.updateOne(
      { clientId, _id: id },
      { $set: fields },
      { runValidators: true },
    ).exec();
    return result.matchedCount === 1 ? id : false;
  }

  /** @param {string} clientId @param {unknown} id */
  static async remove(clientId, id) {
    if (!isClientResourceId(id)) return false;
    const result = await Address.deleteOne({ clientId, _id: id }).exec();
    return result.deletedCount === 1;
  }
}
