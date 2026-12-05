import { User } from '../users/user.model.js';
import { DUMMY_PASSWORD_HASH, verifyPassword } from './password.js';

/**
 * @typedef {object} AuthenticatedUser
 * @property {string} id
 * @property {string} name
 * @property {string} role
 */

/**
 * @typedef {{status: 'invalid' | 'inactive'} | {status: 'authenticated', user: AuthenticatedUser}} LoginResult
 */

export class AuthService {
  /**
   * Valida credenciales antes de revelar el estado de activación.
   *
   * @param {string} identifier
   * @param {string} password
   * @returns {Promise<LoginResult>}
   */
  static async authenticate(identifier, password) {
    const normalized = identifier.trim().toLowerCase();
    const filter = normalized.includes('@') ? { email: normalized } : { username: normalized };
    const user = await User.findOne(filter).select('+passwordHash').exec();
    const valid = await verifyPassword(password, user?.passwordHash ?? DUMMY_PASSWORD_HASH);

    if (!user || !valid) return { status: 'invalid' };
    if (!user.active) return { status: 'inactive' };

    return {
      status: 'authenticated',
      user: { id: String(user._id), name: user.name, role: user.role },
    };
  }

  /**
   * Vuelve a consultar el estado de la cuenta en cada petición protegida.
   *
   * @param {string} userId
   * @returns {Promise<AuthenticatedUser | null>}
   */
  static async findActiveUser(userId) {
    if (!/^[a-f0-9]{24}$/i.test(userId)) return null;

    const user = await User.findOne({ _id: userId, active: true })
      .select('name role')
      .lean()
      .exec();
    if (!user) return null;

    return { id: String(user._id), name: user.name, role: user.role };
  }
}
