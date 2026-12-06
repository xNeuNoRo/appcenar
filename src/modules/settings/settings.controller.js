import { matchedData, validationResult } from 'express-validator';
import { adminView } from '../admin/admin.presenter.js';
import { setAccountNotice, takeAccountNotice } from '../auth/auth.session.js';
import { SettingsService } from './settings.service.js';

export class SettingsController {
  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async index(req, res) {
    res.render(
      'admin/settings',
      adminView(req, 'Configuración', {
        ...(await SettingsService.get()),
        accountNotice: takeAccountNotice(req, '/admin/settings'),
      }),
    );
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async edit(req, res) {
    res.render(
      'admin/settings-form',
      adminView(req, 'Editar configuración', await SettingsService.get()),
    );
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async update(req, res) {
    if (!validationResult(req).isEmpty()) {
      res.status(422).render(
        'admin/settings-form',
        adminView(req, 'Editar configuración', {
          itbis: typeof req.body?.itbis === 'string' ? req.body.itbis.slice(0, 16) : '',
          error: 'Ingresa un porcentaje entre 0 y 100 con hasta dos decimales.',
        }),
      );
      return;
    }
    await SettingsService.update(matchedData(req, { locations: ['body'] }).itbis);
    setAccountNotice(req, '/admin/settings', 'Configuración guardada correctamente.');
    res.redirect(303, '/admin/settings');
  }
}
