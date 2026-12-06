import { body } from 'express-validator';
import { parsePriceCents } from './price.js';

/** @param {string} field @param {string} label @param {number} max */
function requiredText(field, label, max) {
  return body(field)
    .isString()
    .bail()
    .trim()
    .isLength({ min: 1, max })
    .withMessage(label + ' es obligatorio y admite hasta ' + max + ' caracteres.');
}

/** @param {string} field */
function time(field) {
  return requiredText(field, 'La hora', 5)
    .bail()
    .matches(/^(?:[01]\d|2[0-3]):[0-5]\d$/)
    .withMessage('Selecciona una hora válida.');
}

export const profileValidation = [
  requiredText('email', 'El correo', 254)
    .bail()
    .isEmail()
    .withMessage('Ingresa un correo válido.')
    .bail()
    .customSanitizer((value) => value.toLowerCase()),
  requiredText('phone', 'El teléfono', 32)
    .bail()
    .matches(/^[+0-9(). -]{7,32}$/)
    .bail()
    .custom((value) => value.replace(/\D/g, '').length >= 7)
    .withMessage('Ingresa un teléfono válido.'),
  time('openingTime'),
  time('closingTime'),
];

export const categoryValidation = [
  requiredText('name', 'El nombre', 100),
  requiredText('description', 'La descripción', 500),
];

export const productValidation = [
  ...categoryValidation,
  body('categoryId').isString().bail().isMongoId().withMessage('Selecciona una categoría.'),
  body('price')
    .isString()
    .bail()
    .trim()
    .custom((value) => parsePriceCents(value) !== null)
    .withMessage('Ingresa un precio positivo con hasta dos decimales.'),
];

export const deleteValidation = [
  body('confirm').isString().bail().equals('true').withMessage('Confirma la eliminación.'),
];
