import { Router } from 'express';
import { requireAuthentication } from '../auth/auth.middleware.js';
import { UserImageController } from './user-image.controller.js';

const router = Router();

// Consultas de la propia cuenta.
router.get('/account/image', requireAuthentication, UserImageController.own);

export default router;
