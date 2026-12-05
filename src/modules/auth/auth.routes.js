import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';

import { AuthController } from './auth.controller.js';
import { guestOnly, requireAuthentication, requireCsrf } from './auth.middleware.js';
import { loginValidation } from './auth.validator.js';
import { getCsrfToken } from './auth.session.js';

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  handler: (req, res) => {
    res.status(429).render('auth/login', {
      title: 'Inicia sesión',
      csrfToken: getCsrfToken(req),
      formError: 'Demasiados intentos. Inténtalo más tarde.',
    });
  },
});

// Consultas.
router.get('/', guestOnly, AuthController.loginForm);
router.get('/login', guestOnly, AuthController.loginForm);

// Mutaciones.
router.post('/login', guestOnly, loginLimiter, requireCsrf, loginValidation, AuthController.login);
router.post('/logout', requireAuthentication, requireCsrf, AuthController.logout);

export default router;
