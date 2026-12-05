/**
 * @typedef {object} OrderTotals
 * @property {number} subtotalCents
 * @property {number} itbisAmountCents
 * @property {number} totalCents
 */

/**
 * Calcula el subtotal y el impuesto de un pedido a partir de precios del servidor.
 * Cada producto de la web aporta una unidad. Se redondea el impuesto una sola
 * vez, al centavo más cercano, sobre el subtotal completo.
 *
 * @param {readonly number[]} pricesCents Precios unitarios en centavos.
 * @param {number} itbisBasisPoints Tasa en centésimas de punto porcentual (18 % = 1800).
 * @returns {OrderTotals}
 */
export function calculateOrderTotals(pricesCents, itbisBasisPoints) {
  if (pricesCents.length === 0) {
    throw new RangeError('El pedido debe incluir al menos un producto.');
  }

  if (!Number.isInteger(itbisBasisPoints) || itbisBasisPoints < 0 || itbisBasisPoints > 10_000) {
    throw new RangeError('La tasa de ITBIS debe estar entre 0 y 100 %.');
  }

  let subtotalCents = 0;

  for (const price of pricesCents) {
    if (!Number.isSafeInteger(price) || price < 0) {
      throw new RangeError('El precio debe ser una cantidad válida de centavos.');
    }

    subtotalCents += price;
    if (!Number.isSafeInteger(subtotalCents)) {
      throw new RangeError('El subtotal excede el límite admitido.');
    }
  }

  // Se mantiene exacta la multiplicación antes de redondear a centavos.
  const taxNumerator = BigInt(subtotalCents) * BigInt(itbisBasisPoints);
  const itbisAmountCents = Number((taxNumerator + 5_000n) / 10_000n);
  const totalCents = subtotalCents + itbisAmountCents;

  if (!Number.isSafeInteger(totalCents)) {
    throw new RangeError('El total excede el límite admitido.');
  }

  return { subtotalCents, itbisAmountCents, totalCents };
}
