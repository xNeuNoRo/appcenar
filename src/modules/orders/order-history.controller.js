import { clientActor, renderClient } from '../client/client.presenter.js';
import { deliveryActor, deliveryView } from '../delivery/delivery.presenter.js';
import { commerceActor, commerceView } from '../commerce/commerce.presenter.js';
import { IMAGE_CONTENT_TYPE } from '../../infrastructure/storage/image.js';
import { OrderHistoryService } from './order-history.service.js';
import * as historyQuery from './order-history.query.js';
import { commerceOrderView, commerceQueueView } from './commerce-order.presenter.js';
import { deliveryOrderView, deliveryQueueView } from './delivery-order.presenter.js';
import { ORDER_STATUS } from './order.constants.js';

/** @typedef {import('./order-history.service.js').OrderAudience} OrderAudience */

/** @param {import('express').Response} res @param {OrderAudience} audience */
function actor(res, audience) {
  if (audience === 'client') return clientActor(res);
  if (audience === 'commerce') return commerceActor(res);
  return deliveryActor(res);
}

/** @param {import('express').Request} req @param {import('express').Response} res @param {OrderAudience} audience */
async function list(req, res, audience) {
  let query;
  try {
    query = historyQuery.parseOrderHistoryQuery(
      audience === 'delivery' ? { cursor: req.query.cursor } : req.query,
    );
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    res.status(400).render('shared/error', { title: 'Filtros inválidos', message: error.message });
    return;
  }
  const actorId = actor(res, audience);
  if (audience === 'delivery') {
    const history = { ...query, status: ORDER_STATUS.COMPLETED };
    const [data, active] = await Promise.all([
      OrderHistoryService.list('delivery', actorId, history),
      OrderHistoryService.activeDelivery(actorId),
    ]);
    return res.render(
      'delivery/home',
      deliveryView(req, 'Delivery', { ...data, ...deliveryQueueView(data, active, query) }),
    );
  }
  const data = await OrderHistoryService.list(audience, actorId, query);
  if (audience === 'client') {
    const suffix = historyQuery.orderHistorySuffix(query);
    return renderClient(req, res, 'orders', 'Mis pedidos', {
      ...data,
      rows: data.rows.map((row) => ({ ...row, href: row.href + suffix })),
      firstUrl: query.cursor
        ? '/client/orders' + historyQuery.orderHistorySuffix({ ...query, cursor: null })
        : null,
      pageCount: data.rows.length,
    });
  }
  const counts = await OrderHistoryService.commerceCounts(actorId, query);
  res.render(
    'commerce/home',
    commerceView(req, 'Pedidos recibidos', {
      ...data,
      ...commerceQueueView(data.rows, query, counts),
    }),
  );
}

/** @param {import('express').Request} req @param {import('express').Response} res @param {OrderAudience} audience */
async function detail(req, res, audience) {
  const data = await OrderHistoryService.detail(audience, actor(res, audience), req.params.id);
  if (!data) {
    res.status(404).render('shared/error', {
      title: 'Pedido no encontrado',
      message: 'El pedido solicitado no existe en tu cuenta.',
    });
    return;
  }
  if (audience === 'client') {
    const suffix = historyQuery.safeHistorySuffix(req.query);
    const backUrl = data.backUrl + suffix;
    const refreshUrl = data.href + suffix;
    return renderClient(req, res, 'order-detail', 'Detalle del pedido', {
      ...data,
      backUrl,
      refreshUrl,
    });
  }
  if (audience === 'delivery')
    return res.render('delivery/order-detail', deliveryOrderView(req, data));
  res.render('commerce/order-detail', commerceOrderView(req, data));
}

/** @param {import('express').Request} req @param {import('express').Response} res @param {OrderAudience} audience @param {boolean} product */
async function image(req, res, audience, product) {
  const result = await OrderHistoryService.image(
    audience,
    actor(res, audience),
    req.params.id,
    product ? req.params.productId : undefined,
  );
  if (!result) return res.sendStatus(404);
  res.set('Cache-Control', 'private, no-store').type(IMAGE_CONTENT_TYPE).send(result);
}

export class OrderHistoryController {
  /** @param {import('express').Request} req @param {import('express').Response} res */
  static deliveryList(req, res) {
    return list(req, res, 'delivery');
  }
  /** @param {import('express').Request} req @param {import('express').Response} res */
  static deliveryDetail(req, res) {
    return detail(req, res, 'delivery');
  }
  /** @param {import('express').Request} req @param {import('express').Response} res */
  static deliveryLogo(req, res) {
    return image(req, res, 'delivery', false);
  }
  /** @param {import('express').Request} req @param {import('express').Response} res */
  static deliveryImage(req, res) {
    return image(req, res, 'delivery', true);
  }
  /** @param {import('express').Request} req @param {import('express').Response} res */
  static clientList(req, res) {
    return list(req, res, 'client');
  }
  /** @param {import('express').Request} req @param {import('express').Response} res */
  static commerceList(req, res) {
    return list(req, res, 'commerce');
  }
  /** @param {import('express').Request} req @param {import('express').Response} res */
  static clientDetail(req, res) {
    return detail(req, res, 'client');
  }
  /** @param {import('express').Request} req @param {import('express').Response} res */
  static commerceDetail(req, res) {
    return detail(req, res, 'commerce');
  }
  /** @param {import('express').Request} req @param {import('express').Response} res */
  static clientLogo(req, res) {
    return image(req, res, 'client', false);
  }
  /** @param {import('express').Request} req @param {import('express').Response} res */
  static commerceLogo(req, res) {
    return image(req, res, 'commerce', false);
  }
  /** @param {import('express').Request} req @param {import('express').Response} res */
  static clientImage(req, res) {
    return image(req, res, 'client', true);
  }
  /** @param {import('express').Request} req @param {import('express').Response} res */
  static commerceImage(req, res) {
    return image(req, res, 'commerce', true);
  }
}
