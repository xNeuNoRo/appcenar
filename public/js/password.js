document.querySelectorAll('[data-password-toggle]').forEach((button) => {
  if (!(button instanceof HTMLButtonElement)) return;

  const id = button.dataset.passwordToggle;
  const input = id ? document.getElementById(id) : null;

  if (!(input instanceof HTMLInputElement)) return;

  button.hidden = false;
  button.addEventListener('click', () => {
    const reveal = input.type === 'password';
    input.type = reveal ? 'text' : 'password';
    button.setAttribute('aria-pressed', String(reveal));
    button.setAttribute('aria-label', reveal ? 'Ocultar contraseña' : 'Mostrar contraseña');

    const icon = button.querySelector('img');
    if (icon) icon.src = reveal ? '/assets/icons/eye-off.svg' : '/assets/icons/eye.svg';
  });
});

/** Retroalimentación de los requisitos existentes, sin almacenar credenciales. */
for (const group of document.querySelectorAll('[data-password-rules]')) {
  const password = group.querySelector('input[name="password"]');
  const confirmation = group.querySelector('input[name="confirmPassword"]');
  const length = group.querySelector('[data-password-length]');
  const match = group.querySelector('[data-password-match]');
  if (
    !(password instanceof HTMLInputElement) ||
    !(confirmation instanceof HTMLInputElement) ||
    !length ||
    !match
  ) {
    continue;
  }

  const sync = () => {
    const validLength = password.value.length >= 8 && password.value.length <= 128;
    const validMatch = confirmation.value !== '' && password.value === confirmation.value;
    length.setAttribute('data-satisfied', String(validLength));
    match.setAttribute('data-satisfied', String(validMatch));
    confirmation.setCustomValidity(
      confirmation.value && !validMatch ? 'Las contraseñas no coinciden.' : '',
    );
  };

  password.addEventListener('input', sync);
  confirmation.addEventListener('input', sync);
  sync();
}
