import { matchedData, validationResult } from 'express-validator';
import { setAccountNotice, takeAccountNotice } from '../auth/auth.session.js';
import { catalogFilterSuffix, catalogNavigation } from './catalog-navigation.js';
import { CatalogConflict, CatalogService } from './catalog.service.js';
import { CommerceProfileService } from './profile.service.js';
import { commerceActor, commerceView } from './commerce.presenter.js';
import { formatPrice, parsePriceCents } from './price.js';
import { IMAGE_CONTENT_TYPE, InvalidImageError } from '../../infrastructure/storage/image.js';

/** @param {import('express').Response} res */
function notFound(res) {
  res.status(404).render('shared/error', {
    title: 'Recurso no encontrado',
    message: 'El recurso solicitado no existe en tu comercio.',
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

/** @param {import('express').Request} req @param {import('express').Response} res @param {string} view @param {string} title @param {Record<string, unknown>} data @param {number} [status] */
function render(req, res, view, title, data, status = 200) {
  res.status(status).render('commerce/' + view, commerceView(req, title, data));
}

/** @param {unknown} error */
function formFailure(error) {
  if (error instanceof InvalidImageError) return { status: 422, errors: { image: error.message } };
  if (error instanceof CatalogConflict) return { status: 409, formError: error.message };
  throw error;
}

/** @param {import('express').Request} req @param {import('express').Response} res @param {unknown} error @param {'categories' | 'products'} collection */
function mutationFailure(req, res, error, collection) {
  if (!(error instanceof CatalogConflict)) throw error;
  const view = commerceView(req, 'Operación no disponible', {
    message: error.message,
    backUrl: catalogNavigation(collection, req.query).backUrl,
    backLabel: 'Volver al listado',
  });
  res.status(409).render('shared/error', view);
}

/** @param {string} commerceId @param {unknown} selected */
async function categoryOptions(commerceId, selected) {
  const categories = await CatalogService.options(commerceId);
  return categories.map((category) => ({
    id: String(category._id),
    name: category.name,
    selected: String(category._id) === String(selected),
  }));
}

export class CommerceController {
  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async profile(req, res) {
    const profile = await CommerceProfileService.find(commerceActor(res));
    if (!profile) return notFound(res);
    render(req, res, 'profile', 'Mi perfil', {
      values: profile,
      accountNotice: takeAccountNotice(req, '/commerce/profile'),
    });
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async updateProfile(req, res) {
    const data = { values: values(req, ['email', 'phone', 'openingTime', 'closingTime']) };
    const invalid = errors(req);
    if (Object.keys(invalid).length) {
      return render(req, res, 'profile', 'Mi perfil', { ...data, errors: invalid }, 422);
    }
    const input = matchedData(req, { locations: ['body'] });
    try {
      const updated = await CommerceProfileService.update(
        commerceActor(res),
        {
          email: input.email,
          phone: input.phone,
          openingTime: input.openingTime,
          closingTime: input.closingTime,
        },
        req.file?.buffer,
      );
      if (!updated) return notFound(res);
    } catch (error) {
      const failure = formFailure(error);
      return render(req, res, 'profile', 'Mi perfil', { ...data, ...failure }, failure.status);
    }
    setAccountNotice(req, '/commerce/profile', 'Perfil comercial actualizado.');
    res.redirect(303, '/commerce/profile');
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async categories(req, res) {
    const nav = catalogNavigation('categories', req.query);
    const data = await CatalogService.categories(commerceActor(res), nav.cursor, nav.q);
    render(req, res, 'categories', 'Categorías', {
      ...data,
      ...nav,
      nextUrl: data.nextCursor
        ? nav.clearUrl + catalogFilterSuffix({ ...nav, cursor: data.nextCursor })
        : null,
      accountNotice: takeAccountNotice(req, nav.clearUrl),
    });
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async categoryForm(req, res) {
    const editing = req.params.id !== undefined;
    const id = String(req.params.id ?? '');
    const category = editing ? await CatalogService.category(commerceActor(res), id) : null;
    if (editing && !category) return notFound(res);
    render(req, res, 'category-form', editing ? 'Editar categoría' : 'Nueva categoría', {
      editing,
      id,
      values: category,
      ...catalogNavigation('categories', req.query),
    });
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async saveCategory(req, res) {
    const editing = req.params.id !== undefined;
    const id = editing ? String(req.params.id) : undefined;
    const actor = commerceActor(res);
    if (editing && !(await CatalogService.category(actor, id))) return notFound(res);
    const title = editing ? 'Editar categoría' : 'Nueva categoría';
    const nav = catalogNavigation('categories', req.query);
    const data = { editing, id, ...nav, values: values(req, ['name', 'description']) };
    const invalid = errors(req);
    if (Object.keys(invalid).length) {
      return render(req, res, 'category-form', title, { ...data, errors: invalid }, 422);
    }
    const input = matchedData(req, { locations: ['body'] });
    try {
      if (
        !(await CatalogService.saveCategory(
          actor,
          { name: input.name, description: input.description },
          id,
        ))
      ) {
        return notFound(res);
      }
    } catch (error) {
      const failure = formFailure(error);
      return render(req, res, 'category-form', title, { ...data, ...failure }, failure.status);
    }
    setAccountNotice(req, nav.clearUrl, editing ? 'Categoría actualizada.' : 'Categoría creada.');
    res.redirect(303, nav.backUrl);
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async confirmCategory(req, res) {
    const category = await CatalogService.category(commerceActor(res), req.params.id);
    if (!category) return notFound(res);
    render(req, res, 'delete', 'Eliminar categoría', {
      id: String(category._id),
      name: category.name,
      collection: 'categories',
      category: true,
      productCount: await CatalogService.categoryProductCount(
        commerceActor(res),
        String(category._id),
      ),
      ...catalogNavigation('categories', req.query),
    });
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async removeCategory(req, res) {
    if (!validationResult(req).isEmpty()) return res.sendStatus(422);
    try {
      if (!(await CatalogService.removeCategory(commerceActor(res), String(req.params.id)))) {
        return notFound(res);
      }
    } catch (error) {
      return mutationFailure(req, res, error, 'categories');
    }
    const nav = catalogNavigation('categories', req.query);
    setAccountNotice(req, nav.clearUrl, 'Categoría y sus productos eliminados.');
    res.redirect(303, nav.backUrl);
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async products(req, res) {
    const actor = commerceActor(res);
    const nav = catalogNavigation('products', req.query);
    const [data, categories] = await Promise.all([
      CatalogService.products(actor, nav.cursor, nav.q, nav.categoryId),
      categoryOptions(actor, nav.categoryId),
    ]);
    render(req, res, 'products', 'Productos', {
      ...data,
      ...nav,
      categories,
      nextUrl: data.nextCursor
        ? nav.clearUrl + catalogFilterSuffix({ ...nav, cursor: data.nextCursor })
        : null,
      accountNotice: takeAccountNotice(req, nav.clearUrl),
      rows: data.rows.map((row) => ({ ...row, price: formatPrice(row.priceCents) })),
    });
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async productForm(req, res) {
    const actor = commerceActor(res);
    const editing = req.params.id !== undefined;
    const id = String(req.params.id ?? '');
    const product = editing ? await CatalogService.product(actor, id) : null;
    if (editing && !product) return notFound(res);
    const nav = catalogNavigation('products', req.query);
    const categories = await categoryOptions(actor, product?.categoryId ?? nav.categoryId);
    render(req, res, 'product-form', editing ? 'Editar producto' : 'Nuevo producto', {
      editing,
      id,
      categories,
      ...nav,
      values: product
        ? {
            name: product.name,
            description: product.description,
            price: formatPrice(product.priceCents),
          }
        : {},
    });
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async saveProduct(req, res) {
    const actor = commerceActor(res);
    const editing = req.params.id !== undefined;
    const id = editing ? String(req.params.id) : undefined;
    if (editing && !(await CatalogService.product(actor, id))) return notFound(res);
    const title = editing ? 'Editar producto' : 'Nuevo producto';
    const fields = values(req, ['name', 'description', 'price', 'categoryId']);
    const nav = catalogNavigation('products', req.query);
    const data = {
      editing,
      id,
      ...nav,
      values: fields,
      categories: await categoryOptions(actor, fields.categoryId),
    };
    const invalid = errors(req);
    if (!editing && !req.file) invalid.image = 'Selecciona una imagen del producto.';
    const input = matchedData(req, { locations: ['body'] });
    const priceCents = parsePriceCents(input.price);
    if (priceCents === null) invalid.price = 'Ingresa un precio válido.';
    if (Object.keys(invalid).length || priceCents === null) {
      return render(req, res, 'product-form', title, { ...data, errors: invalid }, 422);
    }
    try {
      const updated = await CatalogService.saveProduct(
        actor,
        {
          name: input.name,
          description: input.description,
          categoryId: input.categoryId,
          priceCents,
        },
        req.file?.buffer,
        id,
      );
      if (!updated) return notFound(res);
    } catch (error) {
      const failure = formFailure(error);
      return render(req, res, 'product-form', title, { ...data, ...failure }, failure.status);
    }
    setAccountNotice(req, nav.clearUrl, editing ? 'Producto actualizado.' : 'Producto creado.');
    res.redirect(303, nav.backUrl);
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async image(req, res) {
    const product = await CatalogService.product(commerceActor(res), req.params.id, true);
    if (!product?.image) return res.sendStatus(404);
    res.set('Cache-Control', 'private, no-store').type(IMAGE_CONTENT_TYPE).send(product.image);
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async confirmProduct(req, res) {
    const product = await CatalogService.product(commerceActor(res), req.params.id);
    if (!product) return notFound(res);
    render(req, res, 'delete', 'Eliminar producto', {
      id: String(product._id),
      name: product.name,
      collection: 'products',
      ...catalogNavigation('products', req.query),
    });
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async removeProduct(req, res) {
    if (!validationResult(req).isEmpty()) return res.sendStatus(422);
    try {
      if (!(await CatalogService.removeProduct(commerceActor(res), String(req.params.id)))) {
        return notFound(res);
      }
    } catch (error) {
      return mutationFailure(req, res, error, 'products');
    }
    const nav = catalogNavigation('products', req.query);
    setAccountNotice(req, nav.clearUrl, 'Producto eliminado.');
    res.redirect(303, nav.backUrl);
  }
}
