import { body } from 'express-validator';

export const loginValidation = [
  body('identifier')
    .isString()
    .withMessage('Ingresa tu correo o nombre de usuario.')
    .bail()
    .trim()
    .notEmpty()
    .withMessage('Ingresa tu correo o nombre de usuario.')
    .bail()
    .isLength({ max: 254 })
    .withMessage('El identificador es demasiado largo.'),
  body('password')
    .isString()
    .withMessage('Ingresa tu contraseña.')
    .bail()
    .notEmpty()
    .withMessage('Ingresa tu contraseña.')
    .bail()
    .isLength({ max: 128 })
    .withMessage('La contraseña es demasiado larga.'),
];
