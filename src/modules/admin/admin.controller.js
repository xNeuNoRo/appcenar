import { matchedData, validationResult } from 'express-validator';
import { getCurrentUser } from '../auth/auth.middleware.js';
import { setAccountNotice, takeAccountNotice } from '../auth/auth.session.js';
import { getDirectory } from './admin.constants.js';
import { AdminConflict, AdminService, isUserId } from './admin.service.js';
import { AdminMetricsService } from './admin-metrics.service.js';
import { adminView, dashboardAccounts } from './admin.presenter.js';
import { directoryFilters, directorySuffix } from './directory.query.js';
import { USER_ROLE } from '../users/user.constants.js';
import { User } from '../users/user.model.js';
import { IMAGE_CONTENT_TYPE } from '../../infrastructure/storage/image.js';

/** @param {import('express').Response} res */
function actor(res) {
  const user = getCurrentUser(res);
  if (!user) throw new Error('Identidad requerida.');
  return user.id;
}

/** @param {import('express').Response} res @param {number} status @param {string} message */
function errorPage(res, status, message) {
  res.status(status).render('shared/error', {
    title: status === 404 ? 'Cuenta no encontrada' : 'Operación no permitida',
    message,
  });
}

/** @param {import('express').Request} req */
function values(req) {
  return Object.fromEntries(
    ['name', 'lastName', 'nationalId', 'username', 'email'].map((key) => [
      key,
      typeof req.body?.[key] === 'string' ? req.body[key].slice(0, 254) : '',
    ]),
  );
}

/** @param {import('express').Request} req @param {import('express').Response} res @param {Record<string, unknown>} data @param {number} [status] */
function renderForm(req, res, data, status = 200) {
  const title = data.editing ? 'Editar administrador' : 'Nuevo administrador';
  const view = adminView(req, title, {
    ...data,
    suffix: directorySuffix(directoryFilters(req.query)),
  });
  res.status(status).render('admin/administrator-form', view);
}

export class AdminController {
  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async home(req, res) {
    const metrics = await AdminMetricsService.dashboard();
    res.render(
      'admin/home',
      adminView(req, 'Administración', { metrics, accounts: dashboardAccounts(metrics) }),
    );
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async list(req, res) {
    const key = req.params.directory;
    const directory = getDirectory(key);
    if (!directory) return errorPage(res, 404, 'Listado no disponible.');

    const filters = directoryFilters(req.query);
    const result = await AdminService.list(directory.role, filters.cursor, filters);
    const base = '/admin/' + key;
    const suffix = directorySuffix(filters);
    const administrators = directory.role === USER_ROLE.ADMIN;
    const commerce = directory.role === USER_ROLE.COMMERCE;
    const deliveries = directory.role === USER_ROLE.DELIVERY;
    const rows = result.rows.map((user) => ({
      ...user,
      id: String(user._id),
      self: String(user._id) === actor(res),
      stateLabel: user.active ? 'Activo' : 'Inactivo',
      actionLabel: user.active ? 'Inactivar' : 'Activar',
    }));
    res.render(
      'admin/directory',
      adminView(req, directory.label, {
        rows,
        key,
        administrators,
        commerce,
        deliveries,
        accountNotice: takeAccountNotice(req, base),
        nextCursor: result.nextCursor,
        filters,
        suffix,
        filtered: Boolean(filters.q || filters.state),
        activeFilter: filters.state === 'active',
        inactiveFilter: filters.state === 'inactive',
        firstUrl: filters.cursor ? base + directorySuffix({ ...filters, cursor: '' }) : null,
        nextUrl: result.nextCursor
          ? base + directorySuffix({ ...filters, cursor: result.nextCursor })
          : null,
      }),
    );
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static newAdministrator(req, res) {
    renderForm(req, res, {});
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async editForm(req, res) {
    const id = String(req.params.id);
    if (id.toLowerCase() === actor(res))
      return errorPage(res, 403, 'No puedes editar tu propia cuenta.');
    const user = await AdminService.find(USER_ROLE.ADMIN, id);
    if (!user) return errorPage(res, 404, 'El administrador no existe.');
    renderForm(req, res, { editing: true, id, values: user });
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async saveAdministrator(req, res) {
    const editing = req.params.id !== undefined;
    const id = String(req.params.id ?? '');
    if (editing && id.toLowerCase() === actor(res))
      return errorPage(res, 403, 'No puedes editar tu propia cuenta.');
    if (editing && !(await AdminService.find(USER_ROLE.ADMIN, id)))
      return errorPage(res, 404, 'El administrador no existe.');

    const errors = validationResult(req);
    const data = { editing, id, values: values(req) };
    if (!errors.isEmpty()) {
      renderForm(
        req,
        res,
        {
          ...data,
          errors: Object.fromEntries(
            Object.entries(errors.mapped()).map(([key, error]) => [key, String(error.msg)]),
          ),
        },
        422,
      );
      return;
    }
    const input = matchedData(req, { locations: ['body'] });
    const profile = {
      name: input.name,
      lastName: input.lastName,
      nationalId: input.nationalId,
      username: input.username,
      email: input.email,
      password: input.password,
    };
    try {
      if (editing) {
        if (!(await AdminService.edit(actor(res), id, profile)))
          return errorPage(res, 404, 'El administrador no existe.');
      } else await AdminService.create(profile);
    } catch (error) {
      if (error instanceof AdminConflict) {
        renderForm(req, res, { ...data, formError: error.message }, 409);
        return;
      }
      throw error;
    }
    const base = '/admin/administrators';
    const suffix = directorySuffix(directoryFilters(req.query));
    setAccountNotice(req, base, editing ? 'Administrador actualizado.' : 'Administrador creado.');
    res.redirect(303, base + suffix);
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async confirmState(req, res) {
    const directory = getDirectory(req.params.directory);
    const id = String(req.params.id);
    if (!directory) return errorPage(res, 404, 'Listado no disponible.');
    if (id.toLowerCase() === actor(res))
      return errorPage(res, 403, 'No puedes cambiar tu propio estado.');
    const user = await AdminService.find(directory.role, id);
    if (!user) return errorPage(res, 404, 'La cuenta no existe.');
    res.render(
      'admin/confirm-state',
      adminView(req, user.active ? 'Inactivar cuenta' : 'Activar cuenta', {
        id,
        key: req.params.directory,
        name: user.name,
        desired: String(!user.active),
        deactivating: user.active,
        directoryLabel: directory.label,
        accountEmail: user.email,
        actionLabel: user.active ? 'Inactivar' : 'Activar',
        suffix: directorySuffix(directoryFilters(req.query)),
      }),
    );
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async changeState(req, res) {
    const directory = getDirectory(req.params.directory);
    const id = String(req.params.id);
    if (!directory) return errorPage(res, 404, 'Listado no disponible.');
    if (id.toLowerCase() === actor(res))
      return errorPage(res, 403, 'No puedes cambiar tu propio estado.');
    if (!validationResult(req).isEmpty()) return errorPage(res, 422, 'Estado inválido.');
    if (!(await AdminService.find(directory.role, id)))
      return errorPage(res, 404, 'La cuenta no existe.');
    const { active } = matchedData(req, { locations: ['body'] });
    try {
      const desired = active === 'true';
      const changed = await AdminService.setActive(actor(res), directory.role, id, desired);
      const message = changed
        ? active === 'true'
          ? 'Cuenta activada.'
          : 'Cuenta inactivada.'
        : 'La cuenta ya tenía el estado solicitado.';
      setAccountNotice(req, '/admin/' + req.params.directory, message);
    } catch (error) {
      if (!(error instanceof AdminConflict)) throw error;
      const suffix = directorySuffix(directoryFilters(req.query));
      const view = adminView(req, 'Operación no permitida', {
        message: error.message,
        backUrl: '/admin/' + req.params.directory + suffix,
        backLabel: 'Volver al directorio',
      });
      return res.status(409).render('shared/error', view);
    }
    const suffix = directorySuffix(directoryFilters(req.query));
    res.redirect(303, '/admin/' + req.params.directory + suffix);
  }

  /** @param {import('express').Request} req @param {import('express').Response} res */
  static async logo(req, res) {
    const id = req.params.id;
    if (!isUserId(id)) {
      res.sendStatus(404);
      return;
    }
    const user = await User.findOne({ _id: id, role: USER_ROLE.COMMERCE }).select('+image').exec();
    if (!user) {
      res.sendStatus(404);
      return;
    }
    if (!user.image) {
      res.redirect(302, '/assets/icons/store.svg');
      return;
    }
    res.set('Cache-Control', 'private, no-store').type(IMAGE_CONTENT_TYPE).send(user.image);
  }
}
