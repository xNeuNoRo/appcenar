/** Estados oficiales del pedido. No existe un estado de cancelación en el enunciado. */
export const ORDER_STATUS = Object.freeze({
  PENDING: 'Pending',
  IN_PROGRESS: 'InProgress',
  COMPLETED: 'Completed',
});

/** @typedef {(typeof ORDER_STATUS)[keyof typeof ORDER_STATUS]} OrderStatus */
