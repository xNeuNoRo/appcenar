// Los errores de servidor permanecen visibles y asociados a cada campo sin JS.
const invalid = document.querySelector('main form [aria-invalid="true"]');
if (invalid instanceof HTMLElement) invalid.focus();
