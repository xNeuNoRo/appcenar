import pino from 'pino';

/** @param {import('../../config/environment.js').AppConfig} config */
export function createLogger(config) {
  return pino({ level: config.logLevel });
}

/**
 * Registra metadatos operativos, sin cuerpos, cookies, query strings ni URLs
 * que pudieran contener tokens de activación o recuperación.
 *
 * @param {import('pino').Logger} logger
 * @returns {import('express').RequestHandler}
 */
export function requestLogger(logger) {
  return (req, res, next) => {
    const start = performance.now();

    res.once('finish', () => {
      logger.info(
        {
          method: req.method,
          statusCode: res.statusCode,
          durationMs: Math.round(performance.now() - start),
        },
        'HTTP request',
      );
    });

    next();
  };
}
