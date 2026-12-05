import { matchedData, validationResult } from 'express-validator';
import { AccountLifecycleService } from './account-lifecycle.service.js';
import { getCsrfToken } from './auth.session.js';
import { getAccountMailer } from '../../infrastructure/mail/mailer.js';

/** @typedef {'activation' | 'reset'} LinkKind */

/** @param {import('express').Request} req @param {import('express').Response} res @param {LinkKind} kind @param {{status?: number, sent?: boolean, error?: string}} [options] */
function renderRequest(req, res, kind, options = {}) {
  res.status(options.status ?? 200).render('auth/request-link', {
    title: kind === 'activation' ? 'Solicita otro enlace de activación' : 'Recupera tu contraseña',
    activation: kind === 'activation',
    csrfToken: getCsrfToken(req),
    identifier: typeof req.body?.identifier === 'string' ? req.body.identifier.slice(0, 254) : '',
    error: options.error,
    sent: options.sent,
  });
}

/** @param {import('express').Response} res */
function invalidLink(res) {
  res.status(400).render('auth/account-result', {
    title: 'Enlace no disponible',
    message:
      'El enlace no es válido, ya fue utilizado o expiró. Solicita uno nuevo si lo necesitas.',
    invalid: true,
  });
}

/** @param {import('express').Request} req @param {import('express').Response} res @param {LinkKind} kind */
async function requestLink(req, res, kind) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    renderRequest(req, res, kind, {
      status: 422,
      error: String(errors.mapped().identifier?.msg ?? 'Ingresa un identificador válido.'),
    });
    return;
  }

  const { identifier } = matchedData(req, { locations: ['body'] });
  if (kind === 'activation') {
    await AccountLifecycleService.requestActivation(identifier, getAccountMailer(req));
  } else {
    await AccountLifecycleService.requestReset(identifier, getAccountMailer(req));
  }

  // La respuesta no confirma la existencia de una cuenta ni el estado del SMTP.
  renderRequest(req, res, kind, { sent: true });
}

export class AccountLifecycleController {
  /** @param {import('express').Request} req @param {import('express').Response} res */
  static resetRequestForm(req, res) {
    renderRequest(req, res, 'reset');
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static requestReset(req, res) {
    return requestLink(req, res, 'reset');
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static activationRequestForm(req, res) {
    renderRequest(req, res, 'activation');
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static requestActivation(req, res) {
    return requestLink(req, res, 'activation');
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async activationForm(req, res) {
    const token = req.query.token;
    if (!(await AccountLifecycleService.canActivate(token))) {
      invalidLink(res);
      return;
    }
    res.render('auth/activate', { title: 'Activa tu cuenta', token, csrfToken: getCsrfToken(req) });
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async activate(req, res) {
    if (!(await AccountLifecycleService.activate(req.body?.token))) {
      invalidLink(res);
      return;
    }
    res.render('auth/account-result', {
      title: 'Cuenta activada',
      message: 'Ya puedes iniciar sesión con tus credenciales.',
    });
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async resetForm(req, res) {
    const token = req.query.token;
    if (!(await AccountLifecycleService.canReset(token))) {
      invalidLink(res);
      return;
    }
    res.render('auth/reset-password', {
      title: 'Crea una nueva contraseña',
      token,
      csrfToken: getCsrfToken(req),
    });
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async resetPassword(req, res) {
    const token = req.body?.token;
    if (!(await AccountLifecycleService.canReset(token))) {
      invalidLink(res);
      return;
    }
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(422).render('auth/reset-password', {
        title: 'Crea una nueva contraseña',
        token,
        csrfToken: getCsrfToken(req),
        errors: Object.fromEntries(
          Object.entries(errors.mapped()).map(([key, error]) => [key, String(error.msg)]),
        ),
      });
      return;
    }

    const { password } = matchedData(req, { locations: ['body'] });
    if (!(await AccountLifecycleService.resetPassword(token, password))) {
      invalidLink(res);
      return;
    }
    res.render('auth/account-result', {
      title: 'Contraseña actualizada',
      message: 'Inicia sesión con tu nueva contraseña. Las sesiones anteriores ya no son válidas.',
    });
  }
}
