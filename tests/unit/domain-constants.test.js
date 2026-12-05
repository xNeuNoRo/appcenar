import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ORDER_STATUS } from '../../src/modules/orders/order.constants.js';
import { USER_ROLE } from '../../src/modules/users/user.constants.js';

test('el sistema define exactamente los cuatro roles del enunciado', () => {
  assert.deepEqual(Object.values(USER_ROLE), ['Admin', 'Client', 'Delivery', 'Commerce']);
});

test('el pedido tiene únicamente los tres estados oficiales', () => {
  assert.deepEqual(Object.values(ORDER_STATUS), ['Pending', 'InProgress', 'Completed']);
});
