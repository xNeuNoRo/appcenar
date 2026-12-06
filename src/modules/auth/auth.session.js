import { randomBytes } from 'node:crypto';
import { SESSION_COOKIE_NAME } from '../../infrastructure/session/session.js';

/** @typedef {import('express-session').Session & {userId?: string, credentialVersion?: number, csrfToken?: string, registrationComplete?: boolean, accountNotice?: {path: string, message: string}}} AuthSession */

/** @param {import('express').Request} req @returns {AuthSession} */
export function getSession(req) {
  return req.session;
}

/** @param {import('express').Request} req */
export function getCsrfToken(req) {
  const session = getSession(req);
  session.csrfToken ??= randomBytes(32).toString('hex');
  return session.csrfToken;
}

/**
 * Regenera el identificador para prevenir fijación de sesión.
 *
 * @param {import('express').Request} req
 * @param {string} userId
 * @param {number} credentialVersion
 */
export async function establishSession(req, userId, credentialVersion) {
  await new Promise((resolve, reject) => {
    req.session.regenerate((error) => {
      if (error) reject(error);
      else resolve(undefined);
    });
  });

  getSession(req).userId = userId;
  getSession(req).credentialVersion = credentialVersion;
  getCsrfToken(req);

  await new Promise((resolve, reject) => {
    req.session.save((error) => {
      if (error) reject(error);
      else resolve(undefined);
    });
  });
}

/**
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 */
export async function destroySession(req, res) {
  await new Promise((resolve, reject) => {
    req.session.destroy((error) => {
      if (error) reject(error);
      else resolve(undefined);
    });
  });

  res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
}

/**
 * Mensaje de una sola lectura después de una mutación exitosa.
 * @param {import('express').Request} req
 * @param {string} path
 * @param {string} message
 */
export function setAccountNotice(req, path, message) {
  getSession(req).accountNotice = { path, message };
}

/** @param {import('express').Request} req @param {string} path */
export function takeAccountNotice(req, path) {
  const session = getSession(req);
  if (session.accountNotice?.path !== path) return undefined;
  const message = session.accountNotice.message;
  delete session.accountNotice;
  return message;
}
