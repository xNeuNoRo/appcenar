/**
 * Mejora progresiva de un formulario SSR único: no persiste datos en el cliente
 * ni cambia el POST multipart. Sin JavaScript se muestran todas las secciones.
 */
for (const form of document.querySelectorAll('[data-registration]')) {
  if (!(form instanceof HTMLFormElement)) continue;

  const steps = [...form.querySelectorAll('[data-registration-step]')].filter(
    (step) => step instanceof HTMLFieldSetElement,
  );
  const next = form.querySelector('[data-registration-next]');
  const back = form.querySelector('[data-registration-back]');
  const submit = form.querySelector('[data-registration-submit]');
  const cancel = form.querySelector('[data-registration-cancel]');
  const progress = form.querySelector('[data-registration-progress]');
  if (
    steps.length !== 2 ||
    !(next instanceof HTMLButtonElement) ||
    !(back instanceof HTMLButtonElement) ||
    !(submit instanceof HTMLButtonElement) ||
    !(cancel instanceof HTMLElement) ||
    !(progress instanceof HTMLElement)
  ) {
    continue;
  }

  let current = 0;

  /** @param {number} index @param {boolean} focus */
  function show(index, focus) {
    current = index;
    steps.forEach((step, i) => {
      step.hidden = i !== index;
    });
    document.querySelectorAll('[data-step-indicator]').forEach((indicator, i) => {
      if (i === index) indicator.setAttribute('aria-current', 'step');
      else indicator.removeAttribute('aria-current');
    });
    next.hidden = index === steps.length - 1;
    submit.hidden = !next.hidden;
    back.hidden = index === 0;
    cancel.hidden = !back.hidden;
    progress.hidden = false;
    progress.textContent = 'Paso ' + (index + 1) + ' de ' + steps.length;
    if (focus) steps[index].querySelector('legend')?.focus();
  }

  function advance() {
    const controls = steps[current].querySelectorAll('input, select, textarea');
    for (const control of controls) {
      if (
        (control instanceof HTMLInputElement ||
          control instanceof HTMLSelectElement ||
          control instanceof HTMLTextAreaElement) &&
        !control.reportValidity()
      ) {
        return;
      }
    }
    show(1, true);
  }

  next.addEventListener('click', advance);
  back.addEventListener('click', () => show(0, true));

  // Los controles ocultos siguen perteneciendo al formulario. Si el navegador
  // detecta un error en otra etapa, la muestra antes de intentar enfocarlo.
  form.addEventListener(
    'invalid',
    (event) => {
      if (!(event.target instanceof HTMLElement)) return;
      const index = steps.findIndex((step) => step.contains(/** @type {Node} */ (event.target)));
      if (index !== -1 && index !== current) show(index, false);
    },
    true,
  );

  form.addEventListener('submit', (event) => {
    if (current === 0) {
      event.preventDefault();
      advance();
    }
  });

  // Los errores del servidor en la segunda etapa también requieren seleccionar
  // nuevamente la imagen, por lo que el primer paso permanece visible.
  show(0, false);
}
