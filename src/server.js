import { createApp } from './app.js';
import { loadEnvironment } from './config/environment.js';
import {
  connectDatabase,
  disconnectDatabase,
  isDatabaseReady,
} from './infrastructure/database/mongoose.js';
import { createLogger } from './infrastructure/logger/logger.js';
import { createSessionStore } from './infrastructure/session/session.js';
import { Settings } from './modules/settings/settings.model.js';
import { User } from './modules/users/user.model.js';
import { CommerceType } from './modules/commerce-types/commerce-type.model.js';

import { Category } from './modules/commerce/category.model.js';
import { Cart } from './modules/orders/cart.model.js';
import { Order } from './modules/orders/order.model.js';
import { Address } from './modules/client/address.model.js';
import { Favorite } from './modules/client/favorite.model.js';
import { Product } from './modules/commerce/product.model.js';

async function start() {
  const config = loadEnvironment();
  const logger = createLogger(config);
  const connection = await connectDatabase(config);
  await Promise.all([
    User.init(),
    CommerceType.init(),
    Settings.init(),
    Category.init(),
    Product.init(),
    Favorite.init(),
    Address.init(),
    Cart.init(),
    Order.init(),
  ]);

  connection.on('error', () => logger.error('MongoDB connection error'));

  const sessionStore = createSessionStore(connection);
  sessionStore.on('error', () => logger.error('Session store error'));

  const app = createApp({
    config,
    logger,
    sessionStore,
    isReady: () => isDatabaseReady(connection),
  });

  const server = app.listen(config.port, '0.0.0.0', () => {
    logger.info({ port: config.port, environment: config.environment }, 'AppCenar started');
  });

  let shuttingDown = false;

  /** @param {number} exitCode */
  async function shutdown(exitCode) {
    if (shuttingDown) return;
    shuttingDown = true;

    const deadline = setTimeout(() => process.exit(1), 10_000);
    deadline.unref();

    server.close(async () => {
      try {
        // El store comparte el cliente de Mongoose; se cierra una sola vez.
        await disconnectDatabase();
        clearTimeout(deadline);
        process.exitCode = exitCode;
      } catch {
        process.exit(1);
      }
    });
  }

  server.on('error', () => {
    logger.error('HTTP server error');
    void shutdown(1);
  });

  process.once('SIGTERM', () => void shutdown(0));
  process.once('SIGINT', () => void shutdown(0));
}

start().catch(async (error) => {
  // No imprimir errores de conexión: pueden contener credenciales.
  console.error(
    error instanceof Error && error.message.startsWith('Configuración inválida:')
      ? error.message
      : 'No se pudo iniciar AppCenar.',
  );
  await disconnectDatabase().catch(() => {});
  process.exitCode = 1;
});
