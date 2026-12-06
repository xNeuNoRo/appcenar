import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  isClientResourceId,
  literalSearch,
  searchText,
} from '../../src/modules/client/marketplace.query.js';

test('limita la búsqueda a texto y escapa expresiones regulares', () => {
  assert.equal(searchText('  Café  '), 'Café');
  assert.equal(searchText('x'.repeat(200)).length, 160);
  assert.equal(searchText({ $ne: '' }), '');
  assert.equal(literalSearch('Café').test('CAFÉ Central'), true);
  assert.equal(literalSearch('.*').test('Café'), false);
  assert.equal(literalSearch('.*').test('Nombre .*'), true);
  assert.equal(literalSearch('[a]\\').test('[a]\\'), true);
});

test('valida los identificadores antes de consultar MongoDB', () => {
  assert.equal(isClientResourceId('0123456789abcdef01234567'), true);
  for (const id of ['invalid', '', null, [], { $ne: null }]) {
    assert.equal(isClientResourceId(id), false);
  }
});
