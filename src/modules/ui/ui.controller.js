import { getUiPreview } from './ui.presenter.js';

export class UiController {
  /**
   * @param {import('express').Request} _req
   * @param {import('express').Response} res
   */
  static index(_req, res) {
    res.render('ui/index', { title: 'Referencias visuales', preview: true });
  }

  /**
   * @param {import('express').Request} _req
   * @param {import('express').Response} res
   */
  static components(_req, res) {
    res.render('ui/components', { title: 'Sistema de diseño', preview: true });
  }

  /**
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   * @param {import('express').NextFunction} next
   */
  static preview(req, res, next) {
    const role = req.params.role;
    const model = typeof role === 'string' ? getUiPreview(role) : null;

    if (!model) {
      next();
      return;
    }

    res.render('ui/preview', model);
  }
}
