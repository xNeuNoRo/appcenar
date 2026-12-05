const common = [
  { label: 'Resumen', href: '#overview', icon: 'layout-grid' },
  { label: 'Componentes', href: '#components', icon: 'layers' },
  { label: 'Estado vacío', href: '#empty', icon: 'inbox' },
];

const profiles = Object.freeze({
  client: {
    label: 'Cliente',
    title: 'Encuentra tu próximo antojo.',
    description: 'Una experiencia centrada en descubrir comercios y elegir tus productos.',
    icon: 'shopping-bag',
    workspace: false,
    cards: [
      { label: 'Restaurantes', icon: 'utensils' },
      { label: 'Mercados', icon: 'shopping-basket' },
      { label: 'Cafeterías', icon: 'coffee' },
    ],
  },
  commerce: {
    label: 'Comercio',
    title: 'Tu comercio, en un solo lugar.',
    description: 'El espacio operativo prioriza pedidos y mantenimiento del catálogo.',
    icon: 'store',
    workspace: true,
    cards: [
      { label: 'Pedidos', icon: 'clipboard-list' },
      { label: 'Categorías', icon: 'layers' },
      { label: 'Productos', icon: 'package' },
    ],
  },
  delivery: {
    label: 'Delivery',
    title: 'Tu próxima entrega.',
    description: 'Información esencial y acciones cómodas en pantallas pequeñas.',
    icon: 'bike',
    workspace: false,
    cards: [
      { label: 'Asignaciones', icon: 'clipboard-list' },
      { label: 'En proceso', icon: 'bike' },
      { label: 'Historial', icon: 'history' },
    ],
  },
  admin: {
    label: 'Administrador',
    title: 'Gestiona la plataforma.',
    description: 'Una vista operativa para supervisar comercios, usuarios y configuración.',
    icon: 'shield-check',
    workspace: true,
    cards: [
      { label: 'Usuarios', icon: 'users' },
      { label: 'Comercios', icon: 'store' },
      { label: 'Configuración', icon: 'settings' },
    ],
  },
});

/** @param {string} role */
export function getUiPreview(role) {
  if (!Object.hasOwn(profiles, role)) return null;

  const profile = profiles[/** @type {keyof typeof profiles} */ (role)];

  return {
    ...profile,
    title: profile.title,
    navigation: common,
    preview: true,
  };
}
