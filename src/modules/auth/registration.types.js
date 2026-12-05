/** @typedef {import('../users/user.constants.js').UserRole} UserRole */

/**
 * @typedef {object} PersonalRegistration
 * @property {string} name
 * @property {string} lastName
 * @property {string} phone
 * @property {string} email
 * @property {string} username
 * @property {'Client' | 'Delivery'} role
 * @property {string} password
 */

/**
 * @typedef {object} CommerceRegistration
 * @property {string} name
 * @property {string} phone
 * @property {string} email
 * @property {string} commerceType
 * @property {string} openingTime
 * @property {string} closingTime
 * @property {string} password
 */

/** @typedef {'personal' | 'commerce'} RegistrationKind */
