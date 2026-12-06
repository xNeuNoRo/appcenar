/** Estados oficiales del pedido. No existe un estado de cancelación en el enunciado. */
export const ORDER_STATUS = Object.freeze({
  PENDING: 'pending',
  IN_PROGRESS: 'in_progress',
  COMPLETED: 'completed',
});

/** @typedef {(typeof ORDER_STATUS)[keyof typeof ORDER_STATUS]} OrderStatus */
