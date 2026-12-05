import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  digestToken,
  issueToken,
  ACTIVATION_TTL_MS,
  RESET_TTL_MS,
} from '../../src/modules/auth/account-token.js';

test('los tokens tienen entropía, hash separado y caducidad', () => {
  const before = Date.now();
  const first = issueToken(ACTIVATION_TTL_MS);
  const second = issueToken(RESET_TTL_MS);
  assert.match(first.token, /^[a-f0-9]{64}$/);
  assert.equal(first.hash, digestToken(first.token));
  assert.notEqual(first.hash, first.token);
  assert.notEqual(first.token, second.token);
  assert.ok(first.expiresAt.getTime() >= before + ACTIVATION_TTL_MS);
  assert.ok(second.expiresAt.getTime() < first.expiresAt.getTime());
});

test('rechaza tokens no escalares o de formato inválido', () => {
  for (const value of [null, undefined, [], {}, '', 'abc', 'x'.repeat(64)]) {
    assert.equal(digestToken(value), null);
  }
});
