import { commerceActor } from '../commerce/commerce.presenter.js';
import { setAccountNotice } from '../auth/auth.session.js';
import { commerceOrderView } from './commerce-order.presenter.js';
import { safeHistorySuffix } from './order-history.query.js';
import { deliveryActor } from '../delivery/delivery.presenter.js';
import { deliveryOrderView, deliveryHistorySuffix } from './delivery-order.presenter.js';
import { OrderHistoryService } from './order-history.service.js';
import { FulfillmentService } from './fulfillment.service.js';

/** @param {import('express').Response} res */
function missing(res) {
  res.status(404).render('shared/error', {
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
    if (result === 'success') {
      const path = '/commerce/orders/' + id;
      setAccountNotice(req, path, 'Delivery asignado correctamente.');
      return res.redirect(303, path + safeHistorySuffix(req.query));
    }
    const data = await OrderHistoryService.detail('commerce', commerceId, id);
    if (!data) return missing(res);
    const actionError =
      result === 'unavailable'
        ? 'No hay delivery disponible en este momento. Intenta más tarde.'
        : 'El pedido ya no puede asignarse. Revisa su estado.';
    const view = commerceOrderView(req, data, actionError);
    res.status(409).render('commerce/order-detail', view);
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async confirmDelivery(req, res) {
    const data = await OrderHistoryService.detail('delivery', deliveryActor(res), req.params.id);
    if (!data) return missing(res);
    const view = deliveryOrderView(req, data);
    if (!data.canComplete) {
      return res.redirect(303, view.refreshUrl);
    }
    return res.render('delivery/confirm', view);
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async complete(req, res) {
    const deliveryId = deliveryActor(res);
    const id = String(req.params.id);
    const result = await FulfillmentService.complete(deliveryId, id);
    if (result === 'missing') return missing(res);
    if (result === 'success') {
      const path = '/delivery/orders/' + id;
      setAccountNotice(req, path, 'Entrega confirmada correctamente.');
      return res.redirect(303, path + deliveryHistorySuffix(req.query));
    }
    const data = await OrderHistoryService.detail('delivery', deliveryId, id);
    if (!data) return missing(res);
    const view = deliveryOrderView(
      req,
      data,
      'El pedido ya no puede completarse. Revisa su estado.',
    );
    res.status(409).render('delivery/order-detail', view);
  }
}
