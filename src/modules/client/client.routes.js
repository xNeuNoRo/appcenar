import { Router } from 'express';
import { requireAuthentication, requireRole, requireCsrf } from '../auth/auth.middleware.js';
import { USER_ROLE } from '../users/user.constants.js';
import { OrderHistoryController } from '../orders/order-history.controller.js';
import { OrderController } from '../orders/order.controller.js';
import { ClientController } from './client.controller.js';
import { PersonalProfileController } from '../users/personal-profile.controller.js';
import { personalProfileValidation } from '../users/personal-profile.validator.js';
import { ClientAccountController } from './client-account.controller.js';
import { uploadSingleImage } from '../../infrastructure/storage/upload.middleware.js';
import { addressValidation, confirmationValidation } from './client-account.validator.js';

const router = Router();
router.use(requireAuthentication, requireRole(USER_ROLE.CLIENT));

router.get('/', ClientController.home);
router.get('/orders', OrderHistoryController.clientList);
router.get('/orders/:id', OrderHistoryController.clientDetail);
router.get('/orders/:id/logo', OrderHistoryController.clientLogo);
router.get('/orders/:id/products/:productId/image', OrderHistoryController.clientImage);
router.get('/profile', PersonalProfileController.profile);
router.post(
  '/profile',
  uploadSingleImage('image'),
  requireCsrf,
  personalProfileValidation,
  PersonalProfileController.saveProfile,
);
router.get('/addresses', ClientAccountController.addresses);
router.get('/addresses/new', ClientAccountController.addressForm);
router.get('/addresses/:id/edit', ClientAccountController.addressForm);
router.post('/addresses/new', requireCsrf, addressValidation, ClientAccountController.saveAddress);
router.post(
  '/addresses/:id/edit',
  requireCsrf,
  addressValidation,
  ClientAccountController.saveAddress,
);
router.get('/addresses/:id/delete', ClientAccountController.confirmAddress);
router.post(
  '/addresses/:id/delete',
  requireCsrf,
  confirmationValidation,
  ClientAccountController.removeAddress,
);
router.get('/favorites', ClientAccountController.favorites);
router.get('/favorites/:id/delete', ClientAccountController.confirmFavorite);
router.post(
  '/favorites/:id/delete',
  requireCsrf,
  confirmationValidation,
  ClientAccountController.removeFavorite,
);
router.get('/types/:typeId', ClientController.commerces);
router.get('/types/:typeId/icon', ClientController.typeIcon);
router.post('/types/:typeId/commerces/:id/favorite', requireCsrf, ClientController.favorite);
router.get('/commerces', ClientController.discover);
router.get('/commerces/:id', ClientController.catalog);
router.post('/commerces/:id/cart/add', requireCsrf, OrderController.add);
router.post('/commerces/:id/cart/remove', requireCsrf, OrderController.remove);
router.post('/commerces/:id/cart/clear', requireCsrf, OrderController.clear);
router.get('/commerces/:id/checkout', OrderController.checkout);
router.post('/commerces/:id/checkout', requireCsrf, OrderController.place);
router.get('/commerces/:id/logo', ClientController.logo);
router.get('/commerces/:id/products/:productId/image', ClientController.productImage);

export default router;
