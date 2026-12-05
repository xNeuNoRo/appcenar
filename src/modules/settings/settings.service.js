import { Settings } from './settings.model.js';

/** @param {string} value */
export function parseItbis(value) {
  if (!/^(?:\d{1,2}|100)(?:\.\d{1,2})?$/.test(value)) throw new RangeError('ITBIS inválido.');
  const [whole, fraction = ''] = value.split('.');
  const basisPoints = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (basisPoints > 10000) throw new RangeError('ITBIS inválido.');
  return basisPoints;
}

export class SettingsService {
  static async get() {
    // La configuración es un singleton identificado por una clave fija.
    const existing = await Settings.findById('global').lean().exec();
    const now = new Date();
    const settings =
      existing ??
      (await Settings.findOneAndUpdate(
        { _id: 'global' },
        { $setOnInsert: { itbisBasisPoints: 1800, createdAt: now, updatedAt: now } },
        { upsert: true, returnDocument: 'after', timestamps: false },
      )
        .lean()
        .exec());
    if (!settings) throw new Error('No se pudo leer la configuración.');
    return { itbisBasisPoints: settings.itbisBasisPoints, itbis: settings.itbisBasisPoints / 100 };
  }

  /** @param {string} value */
  static async update(value) {
    await Settings.updateOne(
      { _id: 'global' },
      { $set: { itbisBasisPoints: parseItbis(value) } },
      { upsert: true, runValidators: true },
    ).exec();
  }
}
