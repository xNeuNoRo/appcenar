import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';

import { uploadSingleImage } from '../../infrastructure/storage/upload.middleware.js';
import { guestOnly, requireCsrf } from './auth.middleware.js';
import { RegistrationController } from './registration.controller.js';
import {
  commerceRegistrationValidation,
  personalRegistrationValidation,
} from './registration.validator.js';

const router = Router();

const registrationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).render('shared/error', {
      title: 'Demasiados intentos',
      message: 'Inténtalo nuevamente más tarde.',
    });
  },
});

// Consultas.
router.get('/register', guestOnly, RegistrationController.personalForm);
router.get('/register/commerce', guestOnly, RegistrationController.commerceForm);
router.get('/register/complete', guestOnly, RegistrationController.complete);

// Mutaciones. Multer usa memoria; no persiste nada antes de verificar CSRF.
router.post(
  '/register',
  guestOnly,
  registrationLimiter,
  uploadSingleImage('image'),
  requireCsrf,
  personalRegistrationValidation,
  RegistrationController.registerPersonal,
);
router.post(
  '/register/commerce',
  guestOnly,
  registrationLimiter,
  uploadSingleImage('image'),
  requireCsrf,
  commerceRegistrationValidation,
  RegistrationController.registerCommerce,
);

export default router;
