import { Router } from 'express';
import { requireAuthentication, requireRole, requireCsrf } from '../auth/auth.middleware.js';
import { USER_ROLE } from '../users/user.constants.js';
import { ClientController } from './client.controller.js';

const router = Router();
router.use(requireAuthentication, requireRole(USER_ROLE.CLIENT));

router.get('/', ClientController.home);
router.get('/types/:typeId', ClientController.commerces);
router.get('/types/:typeId/icon', ClientController.typeIcon);
router.post('/types/:typeId/commerces/:id/favorite', requireCsrf, ClientController.favorite);
router.get('/commerces/:id', ClientController.catalog);
router.get('/commerces/:id/logo', ClientController.logo);
router.get('/commerces/:id/products/:productId/image', ClientController.productImage);

export default router;
