import { matchedData, validationResult } from 'express-validator';
import { InvalidImageError } from '../../infrastructure/storage/image.js';
import { getCurrentUser } from '../auth/auth.middleware.js';
import { setAccountNotice, takeAccountNotice } from '../auth/auth.session.js';
import { renderClient } from '../client/client.presenter.js';
import { deliveryView } from '../delivery/delivery.presenter.js';
import { USER_ROLE } from './user.constants.js';
import { PersonalProfileService } from './personal-profile.service.js';

/** @param {import('express').Response} res @returns {{id: string, role: import('./personal-profile.service.js').PersonalRole}} */
function identity(res) {
  const user = getCurrentUser(res);
  if (!user || (user.role !== USER_ROLE.CLIENT && user.role !== USER_ROLE.DELIVERY)) {
    throw new Error('Identidad personal requerida.');
  }
  return { id: user.id, role: user.role };
}

/** @param {import('express').Request} req @param {import('express').Response} res @param {Record<string, unknown>} data @param {number} [status] */
function render(req, res, data, status = 200) {
  const { role } = identity(res);
  if (role === USER_ROLE.CLIENT) {
    return renderClient(req, res, 'profile', 'Mi perfil', { ...data, homePath: '/client' }, status);
  }
  res
    .status(status)
    .render('delivery/profile', deliveryView(req, 'Mi perfil', { ...data, homePath: '/delivery' }));
}

/** @param {import('express').Response} res */
function missing(res) {
  res.status(404).render('shared/error', {
    title: 'Cuenta no encontrada',
    message: 'Tu cuenta no está disponible.',
  });
}

export class PersonalProfileController {
  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async profile(req, res) {
    const { id, role } = identity(res);
    const profile = await PersonalProfileService.find(id, role);
    if (!profile) return missing(res);
    render(req, res, {
      values: profile,
      accountNotice: takeAccountNotice(
        req,
        role === USER_ROLE.CLIENT ? '/client/profile' : '/delivery/profile',
      ),
    });
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async saveProfile(req, res) {
    const { id, role } = identity(res);
    const data = {
      values: Object.fromEntries(
        ['name', 'lastName', 'phone'].map((key) => [
          key,
          typeof req.body?.[key] === 'string' ? req.body[key].slice(0, 500) : '',
        ]),
      ),
    };
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return render(
        req,
        res,
        {
          ...data,
          errors: Object.fromEntries(
            Object.entries(errors.mapped()).map(([key, error]) => [key, String(error.msg)]),
          ),
        },
        422,
      );
    }
    const input = matchedData(req, { locations: ['body'] });
    try {
      const updated = await PersonalProfileService.update(
        id,
        role,
        {
          name: input.name,
          lastName: input.lastName,
          phone: input.phone,
        },
        req.file?.buffer,
      );
      if (!updated) return missing(res);
    } catch (error) {
      if (!(error instanceof InvalidImageError)) throw error;
      return render(req, res, { ...data, errors: { image: error.message } }, 422);
    }
    const path = role === USER_ROLE.CLIENT ? '/client/profile' : '/delivery/profile';
    setAccountNotice(req, path, 'Tus datos se guardaron correctamente.');
    res.redirect(303, path);
  }
}
