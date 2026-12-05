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
