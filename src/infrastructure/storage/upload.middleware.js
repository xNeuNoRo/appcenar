import multer from 'multer';
import { MAX_UPLOAD_BYTES } from './image.js';

const uploader = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
    files: 1,
    fields: 12,
    parts: 14,
    fieldSize: 2048,
  },
});

/**
 * Los datos quedan en memoria hasta superar CSRF y validación. Los errores
 * de parsing se convierten en un mensaje de formulario, sin escribir archivos.
 *
 * @param {string} field
 * @returns {import('express').RequestHandler}
 */
export function uploadSingleImage(field) {
  const middleware = uploader.single(field);

  return (req, res, next) => {
    middleware(req, res, (error) => {
      if (!error) {
        next();
        return;
      }

      if (error instanceof multer.MulterError || error instanceof Error) {
        res.status(400).render('shared/error', {
          title: 'No se pudo cargar la imagen',
          message: 'Selecciona un solo archivo de hasta 2 MB y vuelve a completar el formulario.',
        });
        return;
      }

      next(error);
    });
  };
}
