import { AccountLifecycleService } from './account-lifecycle.service.js';
import { getAccountMailer } from '../../infrastructure/mail/mailer.js';
import { matchedData, validationResult } from 'express-validator';

import { getCsrfToken, getSession } from './auth.session.js';
import { RegistrationError, RegistrationService } from './registration.service.js';
import { InvalidImageError } from '../../infrastructure/storage/image.js';

/** @typedef {import('./registration.types.js').RegistrationKind} RegistrationKind */

/**
 * Conserva únicamente los campos no sensibles que pertenecen al formulario.
 *
 * @param {import('express').Request} req
 * @param {RegistrationKind} kind
 */
function formValues(req, kind) {
  const fields =
    kind === 'personal'
      ? ['name', 'lastName', 'phone', 'email', 'username', 'role']
      : ['name', 'phone', 'email', 'commerceType', 'openingTime', 'closingTime'];

  return Object.fromEntries(
    fields.map((field) => [
      field,
      typeof req.body?.[field] === 'string' ? req.body[field].slice(0, 254) : '',
    ]),
  );
}

export class RegistrationController {
  /** @param {import('express').Request} req @param {import('express').Response} res */
  static personalForm(req, res) {
    return RegistrationController.renderForm(req, res, 'personal');
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static commerceForm(req, res) {
    return RegistrationController.renderForm(req, res, 'commerce');
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static registerPersonal(req, res) {
    return RegistrationController.register(req, res, 'personal');
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static registerCommerce(req, res) {
    return RegistrationController.register(req, res, 'commerce');
  }

  /** @param {import('express').Request} _req @param {import('express').Response} res */
  static complete(_req, res) {
    const session = getSession(_req);
    if (!session.registrationComplete) {
      res.redirect(303, '/');
      return;
    }

    delete session.registrationComplete;
    res.render('auth/registration-complete', { title: 'Registro recibido' });
  }

  /**
   * @private
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   * @param {RegistrationKind} kind
   * @param {{status?: number, errors?: Record<string, string>, formError?: string}} [options]
   */
  static async renderForm(req, res, kind, options = {}) {
    const values = formValues(req, kind);
    const commerce = kind === 'commerce';
    const types = commerce ? await RegistrationService.listCommerceTypes() : [];

    res.status(options.status ?? 200).render('auth/register', {
      title: commerce ? 'Registra tu comercio' : 'Crea tu cuenta',
      commerce,
      csrfToken: getCsrfToken(req),
      values,
      errors: options.errors ?? {},
      formError: options.formError,
      types: types.map((type) => ({ ...type, selected: type.id === values.commerceType })),
      hasTypes: types.length > 0,
      clientSelected: values.role === 'Client',
      deliverySelected: values.role === 'Delivery',
    });
  }

  /**
   * @private
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   * @param {RegistrationKind} kind
   */
  static async register(req, res, kind) {
    const errors = Object.fromEntries(
      Object.entries(validationResult(req).mapped()).map(([key, error]) => [
        key,
        String(error.msg),
      ]),
    );

    if (!req.file) errors.image = 'Selecciona una imagen de perfil o logo.';

    if (Object.keys(errors).length || !req.file) {
      await RegistrationController.renderForm(req, res, kind, { status: 422, errors });
      return;
    }

    try {
      if (kind === 'personal') {
        await RegistrationService.registerPersonal(
          matchedData(req, { locations: ['body'] }),
          req.file.buffer,
        );
      } else {
        await RegistrationService.registerCommerce(
          matchedData(req, { locations: ['body'] }),
          req.file.buffer,
        );
      }
    } catch (error) {
      if (error instanceof InvalidImageError) {
        await RegistrationController.renderForm(req, res, kind, {
          status: 422,
          errors: { image: error.message },
        });
        return;
      }

      if (error instanceof RegistrationError) {
        await RegistrationController.renderForm(req, res, kind, {
          status: 422,
          formError: error.message,
        });
        return;
      }

      throw error;
    }

    await AccountLifecycleService.requestActivation(
      matchedData(req, { locations: ['body'] }).email,
      getAccountMailer(req),
    );
    getSession(req).registrationComplete = true;
    res.redirect(303, '/register/complete');
  }
}
