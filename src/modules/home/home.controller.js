import { getCurrentUser } from '../auth/auth.middleware.js';
import { getRoleHome } from '../auth/auth.constants.js';
import { getCsrfToken } from '../auth/auth.session.js';

export class HomeController {
  /**
   * Inicio protegido. Los módulos de negocio reemplazarán esta vista.
   *
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   */
  static index(req, res) {
    const user = getCurrentUser(res);
    if (!user) throw new Error('Identidad requerida.');

    res.render('home', {
      title: getRoleHome(user.role).label,
      roleLabel: getRoleHome(user.role).label,
      csrfToken: getCsrfToken(req),
    });
  }
}
