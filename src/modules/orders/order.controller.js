import { OrderConflict, OrderService } from './order.service.js';
import { AddressService } from '../client/address.service.js';
import { clientActor, renderClient } from '../client/client.presenter.js';
import {
  catalogContext,
  catalogUrl,
  checkoutUrl,
  isClientResourceId,
} from '../client/marketplace.query.js';

/** @param {import('express').Request} req @param {import('express').Response} res @param {unknown} error @param {string} id */
function conflict(req, res, error, id) {
  if (!(error instanceof OrderConflict)) throw error;
  res.status(409).render('shared/error', {
    title: 'Pedido no disponible',
    message: error.message,
    backUrl: isClientResourceId(id) ? catalogUrl(id, req.query) : '/client',
    backLabel: isClientResourceId(id) ? 'Volver al catálogo' : 'Volver al inicio',
  });
}

/**
 * Se emite una cotización nueva para revisar, nunca para confirmar automáticamente.
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {string} [message]
 */
async function checkout(req, res, message) {
  const id = String(req.params.id);
  const clientId = clientActor(res);
  const [quote, addresses] = await Promise.all([
    OrderService.quote(clientId, id),
    AddressService.list(clientId),
  ]);
  const context = catalogContext(req.query);
  const selected = message ? req.body?.addressId : req.query.addressId;
  renderClient(
    req,
    res,
    'checkout',
    'Confirmar pedido',
    {
      ...quote,
      addresses: addresses.map((address) => ({ ...address, selected: address.id === selected })),
      catalogUrl: catalogUrl(id, req.query),
      checkoutUrl: checkoutUrl(id, req.query),
      addressUrl:
        '/client/addresses/new?checkoutCommerceId=' + id + context.suffix.replace('?', '&'),
      checkoutError: message,
      selectedAddress: addresses.some((address) => address.id === selected),
    },
    message ? 409 : 200,
  );
}

export class OrderController {
  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async add(req, res) {
    const id = String(req.params.id);
    try {
      await OrderService.add(clientActor(res), id, req.body?.productId);
    } catch (error) {
      return conflict(req, res, error, id);
    }
    res.redirect(303, catalogUrl(id, req.query));
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async remove(req, res) {
    const id = String(req.params.id);
    try {
      await OrderService.remove(clientActor(res), id, req.body?.productId);
    } catch (error) {
      return conflict(req, res, error, id);
    }
    res.redirect(303, catalogUrl(id, req.query));
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async clear(req, res) {
    const id = String(req.params.id);
    if (!isClientResourceId(id)) return res.sendStatus(404);
    try {
      await OrderService.clear(clientActor(res), req.body?.cartId);
    } catch (error) {
      return conflict(req, res, error, id);
    }
    res.redirect(303, catalogUrl(id, req.query));
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async checkout(req, res) {
    try {
      await checkout(req, res);
    } catch (error) {
      return conflict(req, res, error, String(req.params.id));
    }
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async place(req, res) {
    const id = String(req.params.id);
    try {
      const orderId = await OrderService.place(
        clientActor(res),
        id,
        req.body?.cartId,
        req.body?.addressId,
        req.body?.quote,
      );
      res.redirect(303, '/client?placed=' + orderId);
    } catch (error) {
      if (!(error instanceof OrderConflict)) throw error;
      try {
        return await checkout(req, res, error.message);
      } catch (refreshError) {
        return conflict(req, res, refreshError, id);
      }
    }
  }
}
