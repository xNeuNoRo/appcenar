import { matchedData, validationResult } from 'express-validator';
import { InvalidImageError } from '../../infrastructure/storage/image.js';
import { clientActor, renderClient } from './client.presenter.js';
import { ClientProfileService } from './client-profile.service.js';
import { AddressService } from './address.service.js';
import { FavoriteService } from './favorite.service.js';

/** @param {import('express').Response} res */
function missing(res) {
  res.status(404).render('shared/error', {
    title: 'Recurso no encontrado',
    message: 'El recurso solicitado no existe en tu cuenta.',
  });
}

/** @param {import('express').Request} req */
function errors(req) {
  return Object.fromEntries(
    Object.entries(validationResult(req).mapped()).map(([key, error]) => [key, String(error.msg)]),
  );
}

/** @param {import('express').Request} req @param {string[]} fields */
function values(req, fields) {
  return Object.fromEntries(
    fields.map((key) => [
      key,
      typeof req.body?.[key] === 'string' ? req.body[key].slice(0, 500) : '',
    ]),
  );
}

export class ClientAccountController {
  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async profile(req, res) {
    const profile = await ClientProfileService.find(clientActor(res));
    if (!profile) return missing(res);
    renderClient(req, res, 'profile', 'Mi perfil', { values: profile });
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async saveProfile(req, res) {
    const data = { values: values(req, ['name', 'lastName', 'phone']) };
    const invalid = errors(req);
    if (Object.keys(invalid).length) {
      return renderClient(req, res, 'profile', 'Mi perfil', { ...data, errors: invalid }, 422);
    }
    const input = matchedData(req, { locations: ['body'] });
    try {
      const updated = await ClientProfileService.update(
        clientActor(res),
        { name: input.name, lastName: input.lastName, phone: input.phone },
        req.file?.buffer,
      );
      if (!updated) return missing(res);
    } catch (error) {
      if (!(error instanceof InvalidImageError)) throw error;
      return renderClient(
        req,
        res,
        'profile',
        'Mi perfil',
        { ...data, errors: { image: error.message } },
        422,
      );
    }
    res.redirect(303, '/client/profile');
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async addresses(req, res) {
    const rows = await AddressService.list(clientActor(res));
    renderClient(req, res, 'addresses', 'Mis direcciones', { rows });
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async addressForm(req, res) {
    const editing = req.params.id !== undefined;
    const id = String(req.params.id ?? '');
    const address = editing ? await AddressService.find(clientActor(res), id) : null;
    if (editing && !address) return missing(res);
    renderClient(req, res, 'address-form', editing ? 'Editar dirección' : 'Nueva dirección', {
      editing,
      id,
      values: address,
    });
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async saveAddress(req, res) {
    const clientId = clientActor(res);
    const editing = req.params.id !== undefined;
    const id = editing ? String(req.params.id) : undefined;
    if (editing && !(await AddressService.find(clientId, id))) return missing(res);
    const invalid = errors(req);
    if (Object.keys(invalid).length) {
      return renderClient(
        req,
        res,
        'address-form',
        editing ? 'Editar dirección' : 'Nueva dirección',
        {
          editing,
          id,
          values: values(req, ['name', 'description']),
          errors: invalid,
        },
        422,
      );
    }
    const input = matchedData(req, { locations: ['body'] });
    if (
      !(await AddressService.save(
        clientId,
        { name: input.name, description: input.description },
        id,
      ))
    )
      return missing(res);
    res.redirect(303, '/client/addresses');
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async confirmAddress(req, res) {
    const address = await AddressService.find(clientActor(res), req.params.id);
    if (!address) return missing(res);
    renderClient(req, res, 'account-delete', 'Eliminar dirección', {
      id: String(address._id),
      name: address.name,
      address: true,
      collection: 'addresses',
    });
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async removeAddress(req, res) {
    if (!validationResult(req).isEmpty()) return res.sendStatus(422);
    if (!(await AddressService.remove(clientActor(res), req.params.id))) return missing(res);
    res.redirect(303, '/client/addresses');
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async favorites(req, res) {
    const rows = await FavoriteService.list(clientActor(res));
    renderClient(req, res, 'favorites', 'Mis favoritos', { rows });
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async confirmFavorite(req, res) {
    const favorite = await FavoriteService.find(clientActor(res), req.params.id);
    if (!favorite) return missing(res);
    renderClient(req, res, 'account-delete', 'Quitar favorito', {
      ...favorite,
      collection: 'favorites',
    });
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async removeFavorite(req, res) {
    if (!validationResult(req).isEmpty()) return res.sendStatus(422);
    if (!(await FavoriteService.remove(clientActor(res), req.params.id))) return missing(res);
    res.redirect(303, '/client/favorites');
  }
}
