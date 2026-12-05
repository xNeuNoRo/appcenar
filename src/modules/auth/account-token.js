import { createHash, randomBytes } from 'node:crypto';

export const ACTIVATION_TTL_MS = 24 * 60 * 60 * 1000;
export const RESET_TTL_MS = 30 * 60 * 1000;

/** @param {unknown} token */
export function digestToken(token) {
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return null;

  return createHash('sha256').update(token).digest('hex');
}

/** @param {number} ttl */
export function issueToken(ttl) {
  const token = randomBytes(32).toString('hex');

  return {
    token,
    hash: createHash('sha256').update(token).digest('hex'),
    expiresAt: new Date(Date.now() + ttl),
  };
}
