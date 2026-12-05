import { body } from 'express-validator';

export const identifierValidation = [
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
];

export const loginValidation = [
  ...identifierValidation,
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

export const newPasswordValidation = [
    body('password')
      .isString()
      .withMessage('Ingresa una contraseña.')
      .bail()
      .isLength({ min: 8, max: 128 })
      .withMessage('Usa entre 8 y 128 caracteres.'),
    body('confirmPassword')
      .isString()
      .withMessage('Confirma la contraseña.')
      .bail()
      .notEmpty()
      .withMessage('Confirma la contraseña.')
      .bail()
      .custom((value, { req }) => value === req.body.password)
      .withMessage('Las contraseñas no coinciden.'),
];
