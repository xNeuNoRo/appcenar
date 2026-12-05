import { matchedData, validationResult } from 'express-validator';
import { getRoleHome } from './auth.constants.js';
import { AuthService } from './auth.service.js';
import { destroySession, establishSession, getCsrfToken } from './auth.session.js';

export class AuthController {
  /**
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  static loginForm(req, res) {
    res.render('auth/login', { title: 'Inicia sesión', csrfToken: getCsrfToken(req) });
  }

  /**
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  static async login(req, res) {
    const errors = validationResult(req);
    const identifier =
      typeof req.body?.identifier === 'string' ? req.body.identifier.slice(0, 254) : '';

    const view = {
      title: 'Inicia sesión',
      csrfToken: getCsrfToken(req),
      identifier,
    };

    if (!errors.isEmpty()) {
      const fields = errors.mapped();
      res.status(422).render('auth/login', {
        ...view,
        identifierError: fields.identifier?.msg,
        passwordError: fields.password?.msg,
      });
      return;
    }

    const data = matchedData(req, { locations: ['body'] });
    const result = await AuthService.authenticate(data.identifier, data.password);

    if (result.status !== 'authenticated') {
      res.status(result.status === 'inactive' ? 403 : 401).render('auth/login', {
        ...view,
        formError:
          result.status === 'inactive'
            ? 'Tu cuenta está inactiva. Revisa tu correo o contacta con un administrador.'
            : 'El correo, usuario o contraseña son incorrectos.',
      });
      return;
    }

    await establishSession(req, result.user.id, result.user.credentialVersion);
    res.redirect(303, getRoleHome(result.user.role).path);
  }

  /**
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  static async logout(req, res) {
    await destroySession(req, res);
    res.redirect(303, '/');
  }
}
