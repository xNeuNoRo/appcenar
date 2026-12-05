import { Router } from 'express';
import { requireCsrf } from '../auth/auth.middleware.js';
import { uploadSingleImage } from '../../infrastructure/storage/upload.middleware.js';
import { CommerceTypeController } from './commerce-type.controller.js';
import { commerceTypeValidation, deleteCommerceTypeValidation } from './commerce-type.validator.js';

const router = Router();

// El router administrativo padre exige sesión activa y rol Admin.
router.get('/', CommerceTypeController.list);
router.get('/new', CommerceTypeController.newForm);
router.get('/:id/edit', CommerceTypeController.editForm);
router.get('/:id/icon', CommerceTypeController.icon);
router.get('/:id/delete', CommerceTypeController.confirmDelete);

router.post(
  '/new',
  uploadSingleImage('icon'),
  requireCsrf,
  commerceTypeValidation,
  CommerceTypeController.save,
);
router.post(
  '/:id/edit',
  uploadSingleImage('icon'),
  requireCsrf,
  commerceTypeValidation,
  CommerceTypeController.save,
);
router.post(
  '/:id/delete',
  requireCsrf,
  deleteCommerceTypeValidation,
  CommerceTypeController.remove,
);

export default router;
