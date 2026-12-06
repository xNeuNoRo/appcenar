import express from 'express';
import { createAccountMailer } from './infrastructure/mail/mailer.js';
import helmet from 'helmet';
import hbs from 'hbs';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { requestLogger } from './infrastructure/logger/logger.js';
import { createSessionMiddleware } from './infrastructure/session/session.js';
import { healthRoutes } from './modules/health/health.routes.js';
import adminRoutes from './modules/admin/admin.routes.js';
import clientRoutes from './modules/client/client.routes.js';
import commerceRoutes from './modules/commerce/commerce.routes.js';
import deliveryRoutes from './modules/delivery/delivery.routes.js';
import authRoutes from './modules/auth/auth.routes.js';
import accountLifecycleRoutes from './modules/auth/account-lifecycle.routes.js';
import registrationRoutes from './modules/auth/registration.routes.js';
import userRoutes from './modules/users/user.routes.js';
import { loadCurrentUser } from './modules/auth/auth.middleware.js';
import uiRoutes from './modules/ui/ui.routes.js';
import { errorHandler, notFound } from './shared/middlewares/error.middleware.js';

const views = fileURLToPath(new URL('../views/', import.meta.url));
const publicAssets = fileURLToPath(new URL('../public/', import.meta.url));
const bootstrapAssets = fileURLToPath(new URL('../node_modules/bootstrap/dist/', import.meta.url));

/**
 * Construye la aplicación HTTP sin abrir puertos ni conexiones.
 *
 * @param {object} options
 * @param {import('./config/environment.js').AppConfig} options.config
 * @param {import('pino').Logger} options.logger
 * @param {import('express-session').Store} options.sessionStore
 * @param {() => Promise<boolean>} options.isReady
 * @param {import('./infrastructure/mail/mailer.js').AccountMailer} [options.accountMailer]
 */
export function createApp({ config, logger, sessionStore, isReady, accountMailer }) {
  const app = express();
  app.locals.accountMailer = accountMailer ?? createAccountMailer(config, logger);

  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy ? 1 : false);
  app.set('views', views);
  app.set('view engine', 'hbs');
  app.set('view options', { layout: 'layout' });
  app.locals.uiPreviewEnabled = config.environment !== 'production';

  for (const name of [
    'brand',
    'navigation',
    'workspace-navigation',
    'field',
    'notice',
    'empty',
    'registration-passwords',
    'admin-navigation',
    'commerce-navigation',
    'client-navigation',
    'order-list',
    'order-detail',
    'personal-profile',
    'status-pill',
    'metric-card',
    'shell-header',
    'sign-out',
    'operational-navigation',
    'auth-flow-heading',
    'marketplace-search',
    'account-notice',
  ]) {
    hbs.registerPartial(
      name,
      readFileSync(new URL('../views/partials/' + name + '.hbs', import.meta.url), 'utf8'),
    );
  }

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: { upgradeInsecureRequests: config.secureCookies ? [] : null },
      },
      referrerPolicy: { policy: 'no-referrer' },
      strictTransportSecurity: config.secureCookies ? undefined : false,
    }),
  );
  app.use(requestLogger(logger));

  app.use('/health', healthRoutes(isReady));
  app.use('/assets/bootstrap', express.static(bootstrapAssets));
  app.use(
    '/assets/icons',
    express.static(fileURLToPath(new URL('../node_modules/lucide-static/icons/', import.meta.url))),
  );
  app.use(
    '/assets/motion',
    express.static(fileURLToPath(new URL('../node_modules/motion/dist/', import.meta.url))),
  );
  app.use('/assets', express.static(publicAssets));

  app.use(express.urlencoded({ extended: false, limit: '32kb' }));
  app.use(createSessionMiddleware(config, sessionStore));
  app.use(loadCurrentUser);
  app.use('/', authRoutes);
  app.use('/', accountLifecycleRoutes);
  app.use('/', registrationRoutes);
  app.use('/', userRoutes);
  app.use('/admin', adminRoutes);
  app.use('/commerce', commerceRoutes);
  app.use('/client', clientRoutes);
  app.use('/delivery', deliveryRoutes);
  if (app.locals.uiPreviewEnabled) app.use('/ui', uiRoutes);

  app.use(notFound);
  app.use(errorHandler(logger));

  return app;
}
