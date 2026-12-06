import { matchedData, validationResult } from 'express-validator';
import { adminView } from '../admin/admin.presenter.js';
import { setAccountNotice, takeAccountNotice } from '../auth/auth.session.js';
import { typeNavigation } from './commerce-type.query.js';
import { IMAGE_CONTENT_TYPE, InvalidImageError } from '../../infrastructure/storage/image.js';
import { CommerceTypeConflict, CommerceTypeService } from './commerce-type.service.js';

const BASE_PATH = '/admin/commerce-types';

/** @param {import('express').Response} res */
function notFound(res) {
  res.status(404).render('shared/error', {
    title: 'Tipo de comercio no encontrado',
    message: 'El tipo de comercio solicitado no existe.',
  });
}

/** @param {import('express').Request} req */
function values(req) {
  return Object.fromEntries(
    ['name', 'description'].map((key) => [
      key,
      typeof req.body?.[key] === 'string' ? req.body[key].slice(0, 500) : '',
    ]),
  );
}

/** @param {import('express').Request} req @param {import('express').Response} res @param {Record<string, unknown>} data @param {number} [status] */
function renderForm(req, res, data, status = 200) {
  const title = data.editing ? 'Editar tipo de comercio' : 'Nuevo tipo de comercio';
  const view = adminView(req, title, { ...data, ...typeNavigation(req.query) });
  res.status(status).render('admin/commerce-type-form', view);
}

export class CommerceTypeController {
  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async list(req, res) {
    const navigation = typeNavigation(req.query);
    const result = await CommerceTypeService.list(navigation.cursor, navigation.q);
    res.render(
      'admin/commerce-types',
      adminView(req, 'Tipos de comercio', {
        ...result,
        ...navigation,
        nextUrl: result.nextCursor
          ? typeNavigation({ q: navigation.q, cursor: result.nextCursor }).backUrl
          : null,
        accountNotice: takeAccountNotice(req, BASE_PATH),
      }),
    );
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static newForm(req, res) {
    renderForm(req, res, {});
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async editForm(req, res) {
    const type = await CommerceTypeService.find(req.params.id);
    if (!type) return notFound(res);
    renderForm(req, res, { editing: true, id: String(type._id), values: type });
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async save(req, res) {
    const editing = req.params.id !== undefined;
    const id = String(req.params.id ?? '');
    if (editing && !(await CommerceTypeService.find(id))) return notFound(res);

    const data = { editing, id, values: values(req) };
    const errors = Object.fromEntries(
      Object.entries(validationResult(req).mapped()).map(([key, error]) => [
        key,
        String(error.msg),
      ]),
    );
    if (!editing && !req.file) errors.icon = 'Selecciona el icono del tipo de comercio.';
    if (Object.keys(errors).length) {
      return renderForm(req, res, { ...data, errors }, 422);
    }

    const input = matchedData(req, { locations: ['body'] });
    const profile = { name: input.name, description: input.description };
    try {
      if (editing) {
        if (!(await CommerceTypeService.edit(id, profile, req.file?.buffer))) return notFound(res);
      } else if (req.file) {
        await CommerceTypeService.create(profile, req.file.buffer);
      } else {
        return renderForm(req, res, { ...data, formError: 'Selecciona un icono.' }, 422);
      }
    } catch (error) {
      if (error instanceof InvalidImageError) {
        return renderForm(req, res, { ...data, errors: { icon: error.message } }, 422);
      }
      if (error instanceof CommerceTypeConflict) {
        return renderForm(req, res, { ...data, formError: error.message }, 409);
      }
      throw error;
    }

    setAccountNotice(
      req,
      BASE_PATH,
      editing ? 'Tipo de comercio actualizado.' : 'Tipo de comercio creado.',
    );
    res.redirect(303, typeNavigation(req.query).backUrl);
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async icon(req, res) {
    const type = await CommerceTypeService.icon(req.params.id);
    if (!type?.icon) {
      res.sendStatus(404);
      return;
    }
    res.set('Cache-Control', 'private, no-store').type(IMAGE_CONTENT_TYPE).send(type.icon);
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async confirmDelete(req, res) {
    const type = await CommerceTypeService.find(req.params.id);
    if (!type) return notFound(res);
    const id = String(type._id);
    const commerceCount = await CommerceTypeService.countCommerces(id);
    res.render(
      'admin/commerce-type-delete',
      adminView(req, 'Eliminar tipo de comercio', {
        id,
        name: type.name,
        commerceCount,
        ...typeNavigation(req.query),
      }),
    );
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async remove(req, res) {
    if (!validationResult(req).isEmpty()) {
      res.status(422).render('shared/error', {
        title: 'Confirmación requerida',
        message: 'Confirma la eliminación antes de continuar.',
      });
      return;
    }
    try {
      if (!(await CommerceTypeService.remove(String(req.params.id)))) return notFound(res);
    } catch (error) {
      if (!(error instanceof CommerceTypeConflict)) throw error;
      const view = adminView(req, 'Eliminación no disponible', {
        message: error.message,
        backUrl: typeNavigation(req.query).backUrl,
        backLabel: 'Volver a tipos de comercio',
      });
      res.status(409).render('shared/error', view);
      return;
    }
    setAccountNotice(req, BASE_PATH, 'Tipo de comercio y sus dependencias eliminados.');
    res.redirect(303, typeNavigation(req.query).backUrl);
  }
}
