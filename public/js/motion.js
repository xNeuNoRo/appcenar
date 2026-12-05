/**
 * La animación es una mejora progresiva: el HTML siempre es visible.
 * No se anima si el usuario solicita movimiento reducido.
 */
const motion =
  /** @type {{ animate: (element: Element, values: { opacity: number[], y: number[] }, options: { duration: number, delay: number }) => unknown } | undefined} */ (
    Reflect.get(window, 'Motion')
  );

if (motion && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  document.querySelectorAll('[data-enter]').forEach((element, index) => {
    motion.animate(
      element,
      { opacity: [0, 1], y: [8, 0] },
      {
        duration: 0.24,
        delay: Math.min(index * 0.035, 0.14),
      },
    );
  });
}
