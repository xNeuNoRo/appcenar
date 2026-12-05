import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const KEY_LENGTH = 64;
const SALT_LENGTH = 16;
const OPTIONS = Object.freeze({ N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 });

/**
 * Deriva una clave sin bloquear el event loop. El formato identifica
 * explícitamente los parámetros utilizados para futuras migraciones.
 *
 * @param {string} password
 * @param {Buffer} salt
 * @returns {Promise<Buffer>}
 */
function derive(password, salt) {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, KEY_LENGTH, OPTIONS, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

const PREFIX = 'scrypt:32768:8:3';
const HASH_PATTERN = /^scrypt:32768:8:3:([a-f0-9]{32}):([a-f0-9]{128})$/;

// La verificación cuesta lo mismo aunque el identificador no exista.
export const DUMMY_PASSWORD_HASH = PREFIX + ':' + '0'.repeat(32) + ':' + '0'.repeat(128);

/** @param {string} password */
export async function hashPassword(password) {
  if (password.length < 1 || password.length > 128) {
    throw new RangeError('Longitud de contraseña inválida.');
  }

  const salt = randomBytes(SALT_LENGTH);
  const key = await derive(password, salt);
  return [PREFIX, salt.toString('hex'), key.toString('hex')].join(':');
}

/**
 * @param {string} password
 * @param {string} stored
 */
export async function verifyPassword(password, stored) {
  if (password.length < 1 || password.length > 128) return false;

  const match = HASH_PATTERN.exec(stored);
  const [, salt, key] = match ?? HASH_PATTERN.exec(DUMMY_PASSWORD_HASH) ?? [];
  if (!salt || !key) return false;

  const actual = await derive(password, Buffer.from(salt, 'hex'));
  return timingSafeEqual(actual, Buffer.from(key, 'hex')) && match !== null;
}
