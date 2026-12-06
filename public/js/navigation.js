const mobile = window.matchMedia('(max-width: 991.98px)');

/** Mantiene el menú operativo abierto en escritorio y compacto en móvil. */
function syncNavigation() {
  document.querySelectorAll('details[data-responsive-nav]').forEach((element) => {
    if (element instanceof HTMLDetailsElement) {
      element.open = !mobile.matches;
    }
  });
}

syncNavigation();
mobile.addEventListener('change', syncNavigation);
