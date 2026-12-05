import { body } from 'express-validator';

export const commerceTypeValidation = [
  body('name')
    .isString()
    .bail()
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('El nombre es obligatorio y admite hasta 100 caracteres.'),
  body('description')
    .isString()
    .bail()
    .trim()
    .isLength({ min: 1, max: 500 })
    .withMessage('La descripción es obligatoria y admite hasta 500 caracteres.'),
];

export const deleteCommerceTypeValidation = [
  body('confirm').isString().bail().equals('true').withMessage('Confirma la eliminación.'),
];
