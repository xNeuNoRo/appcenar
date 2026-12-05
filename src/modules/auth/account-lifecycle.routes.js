import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { guestOnly, requireCsrf } from './auth.middleware.js';
import { identifierValidation, newPasswordValidation } from './auth.validator.js';
import { AccountLifecycleController } from './account-lifecycle.controller.js';

const router = Router();

const linkLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).render('shared/error', {
      title: 'Demasiados intentos',
      message: 'Inténtalo nuevamente más tarde.',
    });
  },
});

const consumeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
});

// Consultas: abrir el correo no modifica la cuenta (incluye escáneres de enlaces).
router.get('/forgot-password', guestOnly, AccountLifecycleController.resetRequestForm);
router.get('/resend-activation', guestOnly, AccountLifecycleController.activationRequestForm);
router.get('/activate', guestOnly, consumeLimiter, AccountLifecycleController.activationForm);
router.get('/reset-password', guestOnly, consumeLimiter, AccountLifecycleController.resetForm);

// Mutaciones.
router.post(
  '/forgot-password',
  guestOnly,
  linkLimiter,
  requireCsrf,
  identifierValidation,
  AccountLifecycleController.requestReset,
);
router.post(
  '/resend-activation',
  guestOnly,
  linkLimiter,
  requireCsrf,
  identifierValidation,
  AccountLifecycleController.requestActivation,
);
router.post(
  '/activate',
  guestOnly,
  consumeLimiter,
  requireCsrf,
  AccountLifecycleController.activate,
);
router.post(
  '/reset-password',
  guestOnly,
  consumeLimiter,
  requireCsrf,
  newPasswordValidation,
  AccountLifecycleController.resetPassword,
);

export default router;
