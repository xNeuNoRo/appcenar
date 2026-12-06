import { clientActor as actor, renderClient as render } from './client.presenter.js';
import { IMAGE_CONTENT_TYPE } from '../../infrastructure/storage/image.js';
import { OrderService } from '../orders/order.service.js';
import { OrderHistoryService } from '../orders/order-history.service.js';
import { MarketplaceService } from './marketplace.service.js';
import { catalogContext, catalogUrl, literalSearch, marketplaceUrl } from './marketplace.query.js';
import { FavoriteService } from './favorite.service.js';

/** @param {import('express').Response} res */
function missing(res) {
  res.status(404).render('shared/error', {
    title: 'Comercio no disponible',
    message: 'El recurso solicitado no está disponible.',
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
    const [types, placedOrder] = await Promise.all([
      MarketplaceService.types(),
      OrderHistoryService.detail('client', actor(res), req.query.placed),
    ]);
    render(req, res, 'home', 'Inicio', {
      placedOrder,
      types: types.map((type) => ({ id: String(type._id), name: type.name })),
    });
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async commerces(req, res) {
    return ClientController.renderMarketplace(req, res, String(req.params.typeId));
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async discover(req, res) {
    return ClientController.renderMarketplace(req, res, null);
  }

  /**
   * @private
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   * @param {string | null} typeId
   */
  static async renderMarketplace(req, res, typeId) {
    const result = await MarketplaceService.commerces(
      actor(res),
      typeId,
      req.query.q,
      req.query.cursor,
    );
    if (!result) return missing(res);

    const { type, search, cursor, nextCursor, types, total, matching } = result;
    const selectedType = type?.id ?? null;
    const action = marketplaceUrl(selectedType, '');
    render(req, res, 'commerces', type?.name ?? 'Explora comercios', {
      ...result,
      allTypes: !type,
      rows: result.rows.map((row) => ({
        ...row,
        catalogHref: catalogUrl(row.id, { from: type ? 'type' : 'all', q: search, cursor }),
      })),
      action,
      totalLabel: total === 1 ? '1 comercio disponible' : total + ' comercios disponibles',
      matchingLabel:
        matching === 1 ? '1 resultado de búsqueda' : matching + ' resultados de búsqueda',
      typeLinks: [
        { name: 'Todos', href: marketplaceUrl(null, search), current: !type },
        ...types.map((item) => ({
          ...item,
          href: marketplaceUrl(item.id, search),
          current: item.id === selectedType,
        })),
      ],
      clearUrl: action,
      firstUrl: cursor ? marketplaceUrl(selectedType, search) : null,
      nextUrl: nextCursor ? marketplaceUrl(selectedType, search, nextCursor) : null,
    });
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async catalog(req, res) {
    const result = await MarketplaceService.catalog(req.params.id);
    if (!result) return missing(res);
    const clientId = actor(res);
    const { commerce, categories } = result;
    const [cart, favorite] = await Promise.all([
      OrderService.cartView(clientId, commerce.id),
      FavoriteService.find(clientId, commerce.id),
    ]);
    const context = catalogContext(req.query);
    const pattern = context.productSearch ? literalSearch(context.productSearch) : null;
    const selected = new Set(cart.rows.map((row) => row.id));
    const groups = categories
      .map((category) => ({
        ...category,
        products: category.products
          .filter((product) => !pattern || pattern.test(product.name))
          .map((product) => ({ ...product, selected: selected.has(product.id) })),
      }))
      .filter((category) => category.products.length > 0);
    const totalProducts = categories.reduce((sum, category) => sum + category.products.length, 0);
    const visibleProducts = groups.reduce((sum, category) => sum + category.products.length, 0);
    const backUrl =
      context.from === 'favorites'
        ? '/client/favorites'
        : marketplaceUrl(
            context.from === 'all' ? null : commerce.typeId || null,
            context.search,
            context.cursor,
          );
    render(req, res, 'catalog', commerce.name, {
      commerce,
      cart,
      checkoutHref: '/client/commerces/' + commerce.id + '/checkout' + context.suffix,
      favorite: Boolean(favorite),
      context,
      backUrl,
      backLabel: context.from === 'favorites' ? 'Volver a favoritos' : 'Volver a comercios',
      totalProducts,
      visibleProducts,
      categories: groups,
      clearProductUrl: catalogUrl(commerce.id, {
        from: context.from,
        q: context.search,
        cursor: context.cursor,
      }),
    });
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async favorite(req, res) {
    const id = String(req.params.id);
    const typeId = String(req.params.typeId);
    if (!(await MarketplaceService.addFavorite(actor(res), id, typeId))) return missing(res);
    if (req.body?.returnToCatalog === 'true') {
      return res.redirect(303, catalogUrl(id, req.query));
    }
    const scope = req.body?.scope === 'all' ? null : typeId;
    res.redirect(303, marketplaceUrl(scope, req.body?.q, req.body?.cursor));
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
