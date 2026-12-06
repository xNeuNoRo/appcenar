const checkout = document.querySelector('[data-checkout]');
if (checkout instanceof HTMLFormElement) {
  const button = checkout.querySelector('[data-place-order]');
  const feedback = checkout.querySelector('[data-checkout-feedback]');
  if (button instanceof HTMLButtonElement && feedback instanceof HTMLElement) {
    const update = () => {
      const selected = Boolean(checkout.querySelector('input[name="addressId"]:checked'));
      button.disabled = !selected;
      feedback.textContent = selected
        ? 'Revisa el total antes de confirmar.'
        : 'Selecciona una dirección para confirmar tu pedido.';
    };
    checkout.addEventListener('change', update);
    checkout.addEventListener('submit', (event) => {
      if (button.disabled) {
        event.preventDefault();
        return;
      }
      button.disabled = true;
      feedback.textContent = 'Registrando tu pedido…';
    });
    // Al volver con el historial del navegador se restaura la interacción.
    window.addEventListener('pageshow', update);
    update();
  }
}
