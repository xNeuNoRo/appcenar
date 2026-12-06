const checkout = document.querySelector('[data-checkout]');
if (checkout instanceof HTMLFormElement) {
  const button = checkout.querySelector('[data-place-order]');
  if (button instanceof HTMLButtonElement) {
    const update = () => {
      button.disabled = !checkout.querySelector('input[name="addressId"]:checked');
    };
    checkout.addEventListener('change', update);
    update();
  }
}
