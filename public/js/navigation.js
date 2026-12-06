const mobile = window.matchMedia('(max-width: 991.98px)');

/** Los previews conservan el disclosure nativo; los espacios reales nunca ocultan módulos. */
function syncNavigation() {
  document.querySelectorAll('details[data-responsive-nav]').forEach((element) => {
    if (element instanceof HTMLDetailsElement) {
      element.open = !mobile.matches;
    }
  });

  if (!mobile.matches) return;
  for (const nav of document.querySelectorAll('.ac-operational-nav .ac-nav')) {
    const current = nav.querySelector('a[aria-current="page"]');
    if (!(nav instanceof HTMLElement) || !current) continue;
    const bounds = nav.getBoundingClientRect();
    const active = current.getBoundingClientRect();
    // Ajusta únicamente el desplazamiento del menú, nunca el de toda la página.
    if (active.right > bounds.right) nav.scrollLeft += active.right - bounds.right;
    if (active.left < bounds.left) nav.scrollLeft += active.left - bounds.left;
  }
}

syncNavigation();
mobile.addEventListener('change', syncNavigation);
