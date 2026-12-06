import { OrderConflict, OrderService } from './order.service.js';
import { AddressService } from '../client/address.service.js';
import { clientActor, renderClient } from '../client/client.presenter.js';
import { isClientResourceId } from '../client/marketplace.query.js';

/** @param {import('express').Response} res @param {unknown} error @param {string} id */
function conflict(res, error, id) {
  if (!(error instanceof OrderConflict)) throw error;
  res
    .status(409)
    .render('shared/error', {
      title: 'Pedido no disponible',
      message: error.message,
      backUrl: isClientResourceId(id) ? '/client/commerces/' + id : '/client',
    });
}

/** @param {import('express').Request} req @param {import('express').Response} res */
async function checkout(req, res) {
  const id = String(req.params.id);
  const clientId = clientActor(res);
  const quote = await OrderService.quote(clientId, id);
  const addresses = await AddressService.list(clientId);
  renderClient(req, res, 'checkout', 'Confirmar pedido', { ...quote, addresses });
}

export class OrderController {
  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async add(req, res) {
    const id = String(req.params.id);
    try {
      await OrderService.add(clientActor(res), id, req.body?.productId);
    } catch (error) {
      return conflict(res, error, id);
    }
    res.redirect(303, '/client/commerces/' + id);
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async remove(req, res) {
    const id = String(req.params.id);
    try {
      await OrderService.remove(clientActor(res), id, req.body?.productId);
    } catch (error) {
      return conflict(res, error, id);
    }
    res.redirect(303, '/client/commerces/' + id);
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async clear(req, res) {
    const id = String(req.params.id);
    if (!isClientResourceId(id)) return res.sendStatus(404);
    try {
      await OrderService.clear(clientActor(res));
    } catch (error) {
      return conflict(res, error, id);
    }
    res.redirect(303, '/client/commerces/' + id);
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async checkout(req, res) {
    try {
      await checkout(req, res);
    } catch (error) {
      return conflict(res, error, String(req.params.id));
    }
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async place(req, res) {
    const id = String(req.params.id);
    try {
      await OrderService.place(
        clientActor(res),
        id,
        req.body?.cartId,
        req.body?.addressId,
        req.body?.quote,
      );
    } catch (error) {
      return conflict(res, error, id);
    }
    res.redirect(303, '/client');
  }
}
