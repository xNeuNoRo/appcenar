import { matchedData, validationResult } from 'express-validator';
import { setAccountNotice, takeAccountNotice } from '../auth/auth.session.js';
import { clientActor, renderClient } from './client.presenter.js';
import { AddressService } from './address.service.js';
import { FavoriteService } from './favorite.service.js';
import { catalogContext, checkoutUrl, isClientResourceId } from './marketplace.query.js';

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

/**
 * El retorno al checkout acepta exclusivamente un ID, nunca una URL del cliente.
 * @param {Record<string, unknown>} input
 * @param {boolean} editing
 */
function checkoutContext(input, editing) {
  const commerceId = input.checkoutCommerceId;
  if (editing || !isClientResourceId(commerceId)) return {};
  return {
    checkoutCommerceId: commerceId,
    catalogContext: catalogContext(input),
    checkoutUrl: checkoutUrl(commerceId, input),
  };
}

export class ClientAccountController {
  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async addresses(req, res) {
    const rows = await AddressService.list(clientActor(res));
    renderClient(req, res, 'addresses', 'Mis direcciones', {
      rows,
      accountNotice: takeAccountNotice(req, '/client/addresses'),
    });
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
      ...checkoutContext(req.query, editing),
    });
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async saveAddress(req, res) {
    const clientId = clientActor(res);
    const editing = req.params.id !== undefined;
    const id = editing ? String(req.params.id) : undefined;
    if (editing && !(await AddressService.find(clientId, id))) return missing(res);
    const context = checkoutContext(req.body ?? {}, editing);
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
          ...context,
        },
        422,
      );
    }
    const input = matchedData(req, { locations: ['body'] });
    const saved = await AddressService.save(
      clientId,
      { name: input.name, description: input.description },
      id,
    );
    if (!saved) return missing(res);
    if (context.checkoutUrl) {
      const separator = context.checkoutUrl.includes('?') ? '&' : '?';
      return res.redirect(303, context.checkoutUrl + separator + 'addressId=' + saved);
    }
    setAccountNotice(
      req,
      '/client/addresses',
      editing ? 'Dirección actualizada.' : 'Dirección creada.',
    );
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
    setAccountNotice(req, '/client/addresses', 'Dirección eliminada.');
    res.redirect(303, '/client/addresses');
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async favorites(req, res) {
    const rows = await FavoriteService.list(clientActor(res));
    renderClient(req, res, 'favorites', 'Mis favoritos', {
      rows,
      availableCount: rows.filter((row) => row.available).length,
      unavailableCount: rows.filter((row) => !row.available).length,
      accountNotice: takeAccountNotice(req, '/client/favorites'),
    });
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
    setAccountNotice(req, '/client/favorites', 'Comercio retirado de tus favoritos.');
    res.redirect(303, '/client/favorites');
  }
}
