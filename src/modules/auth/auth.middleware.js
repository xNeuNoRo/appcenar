import { timingSafeEqual } from 'node:crypto';
import { AuthService } from './auth.service.js';
import { getRoleHome } from './auth.constants.js';
import { destroySession, getSession } from './auth.session.js';

/** @typedef {import('./auth.service.js').AuthenticatedUser} AuthenticatedUser */

/** @param {import('express').Response} res @returns {AuthenticatedUser | undefined} */
export function getCurrentUser(res) {
  return res.locals.currentUser;
}

/**
 * Resuelve la identidad en el servidor. La sesión guarda el ID y la versión de credenciales,
 * nunca una copia de los permisos ni datos sensibles.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export async function loadCurrentUser(req, res, next) {
  const session = getSession(req);
  const userId = session.userId;

  if (userId) {
    res.set('Cache-Control', 'no-store');
    const user = await AuthService.findActiveUser(userId);

    if (!user || session.credentialVersion !== user.credentialVersion) {
      await destroySession(req, res);
      res.redirect(303, '/');
      return;
    }

    res.locals.currentUser = user;
  }

  next();
}

/** @type {import('express').RequestHandler} */
export const guestOnly = (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  const user = getCurrentUser(res);

  if (user) {
    return res.redirect(303, getRoleHome(user.role).path);
  }

  next();
};

/** @type {import('express').RequestHandler} */
export const requireAuthentication = (_req, res, next) => {
  res.set('Cache-Control', 'no-store');

  if (!getCurrentUser(res)) {
    return res.redirect(303, '/');
  }

  next();
};

/**
 * Debe colocarse después de requireAuthentication.
 *
 * @param {import('../users/user.constants.js').UserRole} role
 * @returns {import('express').RequestHandler}
 */
export function requireRole(role) {
  return (_req, res, next) => {
    if (getCurrentUser(res)?.role !== role) {
      return res.status(403).render('shared/error', {
        title: 'Acceso restringido',
        message: 'Tu cuenta no tiene permiso para acceder a este espacio.',
      });
    }

    next();
  };
}

/**
 * Token sincronizado con la sesión para las mutaciones HTML. No se
 * genera un token durante la validación de una petición POST.
 *
 * @type {import('express').RequestHandler}
 */
export const requireCsrf = (req, res, next) => {
  const expected = getSession(req).csrfToken;
  const actual = req.body?._csrf;

  if (
    !expected ||
    typeof actual !== 'string' ||
    !/^[a-f0-9]{64}$/.test(actual) ||
    !timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(actual, 'hex'))
  ) {
    return res.status(403).render('shared/error', {
      title: 'Formulario expirado',
      message: 'Vuelve al inicio y carga el formulario nuevamente.',
    });
  }

  next();
};
