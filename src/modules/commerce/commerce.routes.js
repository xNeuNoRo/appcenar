import { Router } from 'express';
import { requireAuthentication, requireRole, requireCsrf } from '../auth/auth.middleware.js';
import { USER_ROLE } from '../users/user.constants.js';
import { uploadSingleImage } from '../../infrastructure/storage/upload.middleware.js';
import { CommerceController } from './commerce.controller.js';
import {
  categoryValidation,
  productValidation,
  profileValidation,
  deleteValidation,
} from './commerce.validator.js';

const router = Router();
router.use(requireAuthentication, requireRole(USER_ROLE.COMMERCE));

router.get('/', CommerceController.home);
router.get('/profile', CommerceController.profile);
router.post(
  '/profile',
  uploadSingleImage('image'),
  requireCsrf,
  profileValidation,
  CommerceController.updateProfile,
);

router.get('/categories', CommerceController.categories);
router.get('/categories/new', CommerceController.categoryForm);
router.get('/categories/:id/edit', CommerceController.categoryForm);
router.post('/categories/new', requireCsrf, categoryValidation, CommerceController.saveCategory);
router.post(
  '/categories/:id/edit',
  requireCsrf,
  categoryValidation,
  CommerceController.saveCategory,
);
router.get('/categories/:id/delete', CommerceController.confirmCategory);
router.post(
  '/categories/:id/delete',
  requireCsrf,
  deleteValidation,
  CommerceController.removeCategory,
);

router.get('/products', CommerceController.products);
router.get('/products/new', CommerceController.productForm);
router.get('/products/:id/edit', CommerceController.productForm);
router.get('/products/:id/image', CommerceController.image);
router.post(
  '/products/new',
  uploadSingleImage('image'),
  requireCsrf,
  productValidation,
  CommerceController.saveProduct,
);
router.post(
  '/products/:id/edit',
  uploadSingleImage('image'),
  requireCsrf,
  productValidation,
  CommerceController.saveProduct,
);
router.get('/products/:id/delete', CommerceController.confirmProduct);
router.post(
  '/products/:id/delete',
  requireCsrf,
  deleteValidation,
  CommerceController.removeProduct,
);

export default router;
