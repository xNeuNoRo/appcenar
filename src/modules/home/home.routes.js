import { Router } from 'express';

import { HomeController } from './home.controller.js';
import { requireAuthentication, requireRole } from '../auth/auth.middleware.js';
import { USER_ROLE } from '../users/user.constants.js';

const router = Router();

// Consultas protegidas por rol.
router.get('/client', requireAuthentication, requireRole(USER_ROLE.CLIENT), HomeController.index);
router.get(
  '/commerce',
  requireAuthentication,
  requireRole(USER_ROLE.COMMERCE),
  HomeController.index,
);
router.get(
  '/delivery',
  requireAuthentication,
  requireRole(USER_ROLE.DELIVERY),
  HomeController.index,
);
router.get('/admin', requireAuthentication, requireRole(USER_ROLE.ADMIN), HomeController.index);

export default router;
