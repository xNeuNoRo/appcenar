/**
 * Centraliza las respuestas de error. Los detalles internos nunca se
 * renderizan ni se escriben directamente en los logs.
 *
 * @param {import('pino').Logger} logger
 * @returns {import('express').ErrorRequestHandler}
 */
export function errorHandler(logger) {
  return (error, _req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }

    const status = Number(error?.status);
    const clientError = Number.isInteger(status) && status >= 400 && status < 500;

    if (!clientError) {
      logger.error(
        { errorType: error instanceof Error ? error.name : 'UnknownError' },
        'HTTP error',
      );
    }

    res.status(clientError ? status : 500).render('shared/error', {
      title: clientError ? 'Solicitud inválida' : 'Error del servidor',
      message: clientError
        ? 'No se pudo procesar esta solicitud.'
        : 'Ocurrió un problema inesperado. Inténtalo nuevamente.',
    });
  };
}

/**
 * @param {import('express').Request} _req
 * @param {import('express').Response} res
 * @returns {void}
 */
export const notFound = (_req, res) => {
  res.status(404).render('shared/error', {
    title: 'Página no encontrada',
    message: 'La página que buscas no está disponible.',
  });
};
