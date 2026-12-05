import { body } from 'express-validator';
import { USER_ROLE } from '../users/user.constants.js';

/**
 * @param {string} field
 * @param {string} label
 * @param {number} max
 */
function requiredText(field, label, max) {
  return body(field)
    .isString()
    .withMessage(label + ' es obligatorio.')
    .bail()
    .trim()
    .isLength({ min: 1, max })
    .withMessage(label + ' es obligatorio y admite hasta ' + max + ' caracteres.');
}

function commonValidation() {
  return [
    requiredText('phone', 'El teléfono', 32)
      .bail()
      .matches(/^[+0-9(). -]{7,32}$/)
      .withMessage('Ingresa un teléfono válido.')
      .bail()
      .custom((value) => value.replace(/\D/g, '').length >= 7)
      .withMessage('Ingresa un teléfono válido.'),
    requiredText('email', 'El correo', 254)
      .bail()
      .isEmail()
      .withMessage('Ingresa un correo válido.')
      .bail()
      .customSanitizer((value) => value.toLowerCase()),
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
}

/** @param {string} field @param {string} label */
function time(field, label) {
  return requiredText(field, label, 5)
    .bail()
    .matches(/^(?:[01]\d|2[0-3]):[0-5]\d$/)
    .withMessage('Selecciona una hora válida.');
}

export const personalRegistrationValidation = [
  requiredText('name', 'El nombre', 80),
  requiredText('lastName', 'El apellido', 80),
  ...commonValidation(),
  requiredText('username', 'El nombre de usuario', 64)
    .bail()
    .customSanitizer((value) => value.toLowerCase())
    .matches(/^[a-z0-9._-]{3,64}$/)
    .withMessage('Usa de 3 a 64 letras, números, puntos, guiones o guiones bajos.'),
  body('role')
    .isString()
    .bail()
    .isIn([USER_ROLE.CLIENT, USER_ROLE.DELIVERY])
    .withMessage('Selecciona cliente o delivery.'),
];

export const commerceRegistrationValidation = [
  requiredText('name', 'El nombre del comercio', 160),
  ...commonValidation(),
  body('commerceType')
    .isString()
    .bail()
    .isMongoId()
    .withMessage('Selecciona un tipo de comercio.'),
  time('openingTime', 'La hora de apertura'),
  time('closingTime', 'La hora de cierre'),
];
