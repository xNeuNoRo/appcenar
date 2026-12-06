import { body } from 'express-validator';

/** @param {string} field @param {string} label @param {number} max */
export function requiredText(field, label, max) {
  return body(field)
    .isString()
    .withMessage(label + ' es obligatorio.')
    .bail()
    .trim()
    .isLength({ min: 1, max })
    .withMessage(label + ' es obligatorio y admite hasta ' + max + ' caracteres.');
}

export const personalProfileValidation = [
  requiredText('name', 'El nombre', 80),
  requiredText('lastName', 'El apellido', 80),
  requiredText('phone', 'El teléfono', 32)
    .bail()
    .matches(/^[+0-9(). -]{7,32}$/)
    .withMessage('Ingresa un teléfono válido.')
    .bail()
    .custom((value) => value.replace(/\D/g, '').length >= 7)
    .withMessage('Ingresa un teléfono válido.'),
];
