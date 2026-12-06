/**
 * El servidor sigue siendo la fuente de verdad: se reutiliza el POST habitual y
 * se intercambia únicamente el catálogo renderizado después de su redirección.
 * Sin JavaScript, cada formulario mantiene su navegación normal.
 */
let cartPending = false;

document.addEventListener('submit', async (event) => {
  const form = event.target;
  if (!(form instanceof HTMLFormElement) || !form.hasAttribute('data-cart-mutation')) return;
  const view = form.closest('[data-cart-view]');
  const feedback = view?.querySelector('[data-cart-feedback]');
  if (!(view instanceof HTMLElement) || !(feedback instanceof HTMLElement)) return;
  event.preventDefault();
  if (cartPending) return;

  const fields = new URLSearchParams();
  for (const [name, value] of new FormData(form)) {
    if (typeof value === 'string') fields.append(name, value);
  }

  cartPending = true;
  const buttons = [...view.querySelectorAll('button[type="submit"]:not(:disabled)')].filter(
    (button) => button instanceof HTMLButtonElement,
  );
  for (const button of buttons) button.disabled = true;
  view.setAttribute('aria-busy', 'true');
  feedback.textContent = 'Actualizando tu carrito…';

  try {
    const response = await fetch(form.action, {
      method: 'POST',
      body: fields,
      credentials: 'same-origin',
      redirect: 'follow',
    });
    const destination = new URL(response.url);
    if (destination.origin !== window.location.origin) throw new Error('Origen inesperado.');
    if (destination.pathname !== window.location.pathname && response.redirected) {
      window.location.assign(destination.href);
      return;
    }
    if (response.status === 409) {
      feedback.textContent =
        'Tu carrito cambió o la operación no está disponible. Actualiza el catálogo para revisar el estado actual.';
      feedback.focus({ preventScroll: true });
      return;
    }
    if (!response.ok) throw new Error('La operación no pudo confirmarse.');
    const document = new DOMParser().parseFromString(await response.text(), 'text/html');
    const replacement = document.querySelector('[data-cart-view]');
    const status = replacement?.querySelector('[data-cart-feedback]');
    if (!(replacement instanceof HTMLElement) || !(status instanceof HTMLElement)) {
      throw new Error('No se recibió el carrito actualizado.');
    }
    status.textContent = 'Carrito actualizado.';
    view.replaceWith(replacement);
    status.focus({ preventScroll: true });
  } catch {
    // Un fallo de red no permite saber si se ejecutó el POST. Nunca se reenvía automáticamente.
    feedback.textContent =
      'No pudimos confirmar el cambio. Actualiza la página antes de reintentar.';
    feedback.focus({ preventScroll: true });
  } finally {
    view.removeAttribute('aria-busy');
    for (const button of buttons) button.disabled = false;
    cartPending = false;
  }
});
