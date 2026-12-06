import { getCurrentUser } from '../auth/auth.middleware.js';
import { getCsrfToken } from '../auth/auth.session.js';
import { IMAGE_CONTENT_TYPE } from '../../infrastructure/storage/image.js';
import { MarketplaceService } from './marketplace.service.js';
import { searchText } from './marketplace.query.js';

/** @param {import('express').Response} res */
function actor(res) {
  const user = getCurrentUser(res);
  if (!user) throw new Error('Identidad requerida.');
  return user.id;
}

/** @param {import('express').Response} res */
function missing(res) {
  res.status(404).render('shared/error', {
    title: 'Comercio no disponible',
    message: 'El recurso solicitado no está disponible.',
  });
}

/** @param {import('express').Request} req @param {import('express').Response} res @param {string} page @param {string} title @param {Record<string, unknown>} data */
function render(req, res, page, title, data) {
  res.render('client/' + page, {
    ...data,
    title,
    clientWorkspace: true,
    csrfToken: getCsrfToken(req),
  });
}

/** @param {import('express').Response} res @param {Buffer | null} image */
function sendImage(res, image) {
  if (!image) {
    res.sendStatus(404);
    return;
  }
  res.set('Cache-Control', 'private, no-store').type(IMAGE_CONTENT_TYPE).send(image);
}

export class ClientController {
  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async home(req, res) {
    const types = await MarketplaceService.types();
    render(req, res, 'home', 'Inicio', {
      types: types.map((type) => ({ id: String(type._id), name: type.name })),
    });
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async commerces(req, res) {
    const result = await MarketplaceService.commerces(
      actor(res),
      req.params.typeId,
      req.query.q,
      req.query.cursor,
    );
    if (!result) return missing(res);
    const query = new URLSearchParams({ q: result.search });
    if (result.nextCursor) query.set('cursor', result.nextCursor);
    render(req, res, 'commerces', result.type.name, {
      ...result,
      nextUrl: result.nextCursor
        ? '/client/types/' + result.type.id + '?' + query.toString()
        : null,
    });
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async catalog(req, res) {
    const result = await MarketplaceService.catalog(req.params.id);
    if (!result) return missing(res);
    render(req, res, 'catalog', result.commerce.name, result);
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async favorite(req, res) {
    const id = String(req.params.id);
    const typeId = String(req.params.typeId);
    if (!(await MarketplaceService.addFavorite(actor(res), id, typeId))) return missing(res);
    const query = new URLSearchParams({ q: searchText(req.body?.q) });
    res.redirect(303, '/client/types/' + typeId + '?' + query.toString());
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async typeIcon(req, res) {
    sendImage(res, await MarketplaceService.typeIcon(req.params.typeId));
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async logo(req, res) {
    sendImage(res, await MarketplaceService.logo(req.params.id));
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async productImage(req, res) {
    sendImage(res, await MarketplaceService.productImage(req.params.id, req.params.productId));
  }
}
