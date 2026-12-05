import { User } from '../users/user.model.js';
import { hashPassword } from './password.js';
import { ACTIVATION_TTL_MS, RESET_TTL_MS, digestToken, issueToken } from './account-token.js';

/** @typedef {import('../../infrastructure/mail/mailer.js').AccountMailer} AccountMailer */

/** @param {string} identifier */
function identifierFilter(identifier) {
  const normalized = identifier.trim().toLowerCase();
  return normalized.includes('@') ? { email: normalized } : { username: normalized };
}

export class AccountLifecycleService {
  /**
   * Reemite únicamente para cuentas pendientes de activación. Una cuenta
   * desactivada administrativamente no es una cuenta pendiente.
   *
   * @param {string} identifier
   * @param {AccountMailer} mailer
   */
  static async requestActivation(identifier, mailer) {
    const issued = issueToken(ACTIVATION_TTL_MS);
    const user = await User.findOneAndUpdate(
      { ...identifierFilter(identifier), active: false, activationPending: true },
      { $set: { activationHash: issued.hash, activationExpiresAt: issued.expiresAt } },
      { returnDocument: 'after' },
    )
      .select('email')
      .lean()
      .exec();

    if (user) await mailer.sendActivation(user.email, issued.token);
  }

  /** @param {unknown} token */
  static async canActivate(token) {
    const hash = digestToken(token);
    return (
      !!hash &&
      !!(await User.exists({
        active: false,
        activationPending: true,
        activationHash: hash,
        activationExpiresAt: { $gt: new Date() },
      }))
    );
  }

  /** @param {unknown} token */
  static async activate(token) {
    const hash = digestToken(token);
    if (!hash) return false;

    const result = await User.updateOne(
      {
        active: false,
        activationPending: true,
        activationHash: hash,
        activationExpiresAt: { $gt: new Date() },
      },
      {
        $set: { active: true, activationPending: false },
        $unset: { activationHash: 1, activationExpiresAt: 1 },
      },
    ).exec();

    return result.modifiedCount === 1;
  }

  /**
   * Recuperar contraseña no activa ni cambia los permisos de una cuenta.
   *
   * @param {string} identifier
   * @param {AccountMailer} mailer
   */
  static async requestReset(identifier, mailer) {
    const issued = issueToken(RESET_TTL_MS);
    const user = await User.findOneAndUpdate(
      identifierFilter(identifier),
      { $set: { resetHash: issued.hash, resetExpiresAt: issued.expiresAt } },
      { returnDocument: 'after' },
    )
      .select('email')
      .lean()
      .exec();

    if (user) await mailer.sendReset(user.email, issued.token);
  }

  /** @param {unknown} token */
  static async canReset(token) {
    const hash = digestToken(token);
    return (
      !!hash && !!(await User.exists({ resetHash: hash, resetExpiresAt: { $gt: new Date() } }))
    );
  }

  /**
   * El filtro y el consumo forman una sola operación: dos peticiones
   * concurrentes no pueden utilizar el mismo token.
   *
   * @param {unknown} token
   * @param {string} password
   */
  static async resetPassword(token, password) {
    const hash = digestToken(token);
    if (!hash || !(await this.canReset(token))) return false;

    const passwordHash = await hashPassword(password);
    const result = await User.updateOne(
      { resetHash: hash, resetExpiresAt: { $gt: new Date() } },
      {
        $set: { passwordHash },
        $inc: { credentialVersion: 1 },
        $unset: { resetHash: 1, resetExpiresAt: 1 },
      },
    ).exec();

    return result.modifiedCount === 1;
  }
}
