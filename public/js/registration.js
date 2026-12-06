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
  form.noValidate = true;

  /** @param {number} index @param {boolean} focus */
  const show = (index, focus) => {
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
  };

  /** @param {number} index */
  const validate = (index) => {
    const controls = steps[index].querySelectorAll('input, select, textarea');
    for (const control of controls) {
      if (
        (control instanceof HTMLInputElement ||
          control instanceof HTMLSelectElement ||
          control instanceof HTMLTextAreaElement) &&
        !control.checkValidity()
      ) {
        if (index !== current) show(index, false);
        control.reportValidity();
        return false;
      }
    }
    return true;
  };

  const advance = () => {
    if (validate(0)) show(1, true);
  };

  next.addEventListener('click', advance);
  back.addEventListener('click', () => show(0, true));

  // Validamos todas las etapas antes del POST. Los controles ocultos nunca
  // se deshabilitan: el servidor recibe el formulario completo.
  form.addEventListener('submit', (event) => {
    if (current === 0) {
      event.preventDefault();
      advance();
      return;
    }
    if (!validate(0) || !validate(1)) event.preventDefault();
  });

  // Los errores del servidor en la segunda etapa también requieren seleccionar
  // nuevamente la imagen, por lo que el primer paso permanece visible.
  show(0, false);
}
