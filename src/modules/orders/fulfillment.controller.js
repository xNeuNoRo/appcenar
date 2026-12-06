import { commerceActor, commerceView } from '../commerce/commerce.presenter.js';
import { deliveryActor, deliveryView } from '../delivery/delivery.presenter.js';
import { OrderHistoryService } from './order-history.service.js';
import { FulfillmentService } from './fulfillment.service.js';

/** @param {import('express').Response} res */
function missing(res) {
  res
    .status(404)
    .render('shared/error', {
      title: 'Pedido no encontrado',
      message: 'El pedido solicitado no existe en tu cuenta.',
    });
}

export class FulfillmentController {
  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async assign(req, res) {
    const commerceId = commerceActor(res);
    const id = String(req.params.id);
    const result = await FulfillmentService.assign(commerceId, id);
    if (result === 'missing') return missing(res);
    if (result === 'success') return res.redirect(303, '/commerce/orders/' + id);
    const data = await OrderHistoryService.detail('commerce', commerceId, id);
    if (!data) return missing(res);
    const actionError =
      result === 'unavailable'
        ? 'No hay delivery disponible en este momento. Intenta más tarde.'
        : 'El pedido ya no puede asignarse. Revisa su estado.';
    res
      .status(409)
      .render(
        'commerce/order-detail',
        commerceView(req, 'Detalle del pedido', { ...data, actionError }),
      );
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async complete(req, res) {
    const deliveryId = deliveryActor(res);
    const id = String(req.params.id);
    const result = await FulfillmentService.complete(deliveryId, id);
    if (result === 'missing') return missing(res);
    if (result === 'success') return res.redirect(303, '/delivery/orders/' + id);
    const data = await OrderHistoryService.detail('delivery', deliveryId, id);
    if (!data) return missing(res);
    res
      .status(409)
      .render(
        'delivery/order-detail',
        deliveryView(req, 'Detalle del pedido', {
          ...data,
          actionError: 'El pedido ya no puede completarse. Revisa su estado.',
        }),
      );
  }
}
