import { body } from 'express-validator';
import { newPasswordValidation } from '../auth/auth.validator.js';

/** @param {string} key @param {string} label */
function name(key, label) {
  return body(key)
    .isString()
    .bail()
    .trim()
    .isLength({ min: 1, max: 80 })
    .withMessage(label + ' es obligatorio y admite hasta 80 caracteres.');
}

export const administratorValidation = [
  name('name', 'El nombre'),
  name('lastName', 'El apellido'),
  body('nationalId')
    .isString()
    .bail()
    .trim()
    .matches(/^(?:\d{11}|\d{3}-\d{7}-\d)$/)
    .withMessage('Ingresa una cédula de 11 dígitos.')
    .bail()
    .customSanitizer((value) => value.replaceAll('-', '')),
  body('email')
    .isString()
    .bail()
    .trim()
    .isEmail()
    .withMessage('Ingresa un correo válido.')
    .bail()
    .isLength({ max: 254 })
    .bail()
    .customSanitizer((value) => value.toLowerCase()),
  body('username')
    .isString()
    .bail()
    .trim()
    .customSanitizer((value) => value.toLowerCase())
    .matches(/^[a-z0-9._-]{3,64}$/)
    .withMessage('Usa de 3 a 64 letras, números, puntos o guiones.'),
  ...newPasswordValidation,
];

export const stateValidation = [
  body('active')
    .isString()
    .bail()
    .isIn(['true', 'false'])
    .withMessage('Selecciona un estado válido.'),
];

export const settingsValidation = [
  body('itbis')
    .isString()
    .bail()
    .trim()
    .matches(/^(?:\d{1,2}|100)(?:\.\d{1,2})?$/)
    .bail()
    .isFloat({ min: 0, max: 100 })
    .withMessage('Ingresa un porcentaje entre 0 y 100 con hasta dos decimales.'),
];
