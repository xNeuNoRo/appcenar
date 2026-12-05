import { Router } from 'express';
import { requireAuthentication, requireRole, requireCsrf } from '../auth/auth.middleware.js';
import { USER_ROLE } from '../users/user.constants.js';
import { AdminController } from './admin.controller.js';
import { administratorValidation, settingsValidation, stateValidation } from './admin.validator.js';
import { SettingsController } from '../settings/settings.controller.js';
import commerceTypeRoutes from '../commerce-types/commerce-type.routes.js';

const router = Router();
router.use(requireAuthentication, requireRole(USER_ROLE.ADMIN));
router.use('/commerce-types', commerceTypeRoutes);

// Consultas.
router.get('/', AdminController.home);
router.get('/settings', SettingsController.index);
router.get('/settings/edit', SettingsController.edit);
router.get('/administrators/new', AdminController.newAdministrator);
router.get('/administrators/:id/edit', AdminController.editForm);
router.get('/commerces/:id/logo', AdminController.logo);
router.get('/:directory/:id/state', AdminController.confirmState);
router.get('/:directory', AdminController.list);

// Mutaciones.
router.post('/settings/edit', requireCsrf, settingsValidation, SettingsController.update);
router.post(
  '/administrators/new',
  requireCsrf,
  administratorValidation,
  AdminController.saveAdministrator,
);
router.post(
  '/administrators/:id/edit',
  requireCsrf,
  administratorValidation,
  AdminController.saveAdministrator,
);
router.post('/:directory/:id/state', requireCsrf, stateValidation, AdminController.changeState);

export default router;
