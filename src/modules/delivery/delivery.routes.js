import { Router } from 'express';
import { requireAuthentication, requireRole, requireCsrf } from '../auth/auth.middleware.js';
import { USER_ROLE } from '../users/user.constants.js';
import { uploadSingleImage } from '../../infrastructure/storage/upload.middleware.js';
import { PersonalProfileController } from '../users/personal-profile.controller.js';
import { personalProfileValidation } from '../users/personal-profile.validator.js';
import { OrderHistoryController } from '../orders/order-history.controller.js';
import { FulfillmentController } from '../orders/fulfillment.controller.js';

const router = Router();
router.use(requireAuthentication, requireRole(USER_ROLE.DELIVERY));
router.get('/', OrderHistoryController.deliveryList);
router.get('/profile', PersonalProfileController.profile);
router.post(
  '/profile',
  uploadSingleImage('image'),
  requireCsrf,
  personalProfileValidation,
  PersonalProfileController.saveProfile,
);
router.get('/orders/:id', OrderHistoryController.deliveryDetail);
router.get('/orders/:id/logo', OrderHistoryController.deliveryLogo);
router.get('/orders/:id/products/:productId/image', OrderHistoryController.deliveryImage);
router.get('/orders/:id/complete', FulfillmentController.confirmDelivery);
router.post('/orders/:id/complete', requireCsrf, FulfillmentController.complete);

export default router;
