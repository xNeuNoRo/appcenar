import session from 'express-session';
import MongoStore from 'connect-mongo';

/**
 * Reutiliza la conexión MongoDB de Mongoose. El almacenamiento de sesiones
 * pertenece a la misma base que los datos del entorno.
 *
 * @param {import('mongoose').Connection} connection
 */
export function createSessionStore(connection) {
  return MongoStore.create({
    client: connection.getClient(),
    dbName: connection.name,
    collectionName: 'sessions',
  });
}

/**
 * @param {import('../../config/environment.js').AppConfig} config
 * @param {import('express-session').Store} store
 */
export function createSessionMiddleware(config, store) {
  return session({
    name: 'appcenar.sid',
    secret: config.sessionSecret,
    store,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: config.secureCookies,
      sameSite: 'lax',
      maxAge: 8 * 60 * 60 * 1000,
    },
  });
}
