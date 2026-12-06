import { body } from 'express-validator';

import { requiredText } from '../users/personal-profile.validator.js';

export const addressValidation = [
  requiredText('name', 'El nombre', 100),
  requiredText('description', 'La descripción', 500),
];

export const confirmationValidation = [
  body('confirm').isString().bail().equals('true').withMessage('Confirma la eliminación.'),
];
