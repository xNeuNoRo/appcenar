# Sistema visual de AppCenar

## Referencias

- [DoorDash / Mobbin, storefront web](https://mobbin.com/explore/screens/3514a909-264b-44c5-b8b7-677a5a0423f1): descubrimiento de comercios y catálogo.
- [Shopify / Mobbin, dashboard web](https://mobbin.com/explore/screens/f762e81b-05b8-431d-87ee-4447d33a4007): separación entre navegación operativa y contenido.
- [Swiggy / Pixlpin](https://pixlpin.com/apps/swiggy?type=home): búsqueda, categorías y barra de carrito móvil.
- [Uber Eats / Pixlpin](https://pixlpin.com/apps/uber-eats?type=home): categorías y descubrimiento de restaurantes en pantallas pequeñas.

Las referencias públicas permiten consultar los patrones y las descripciones de las pantallas. No se han copiado capturas, marcas ni recursos privados. Los diseños de AppCenar son propios.

## Identidad

Verde bosque para acciones, crema cálida para el fondo y naranja terracota para acentos no interactivos. Tipografía del sistema (sin descargas de fuentes), títulos compactos, superficies blancas y bordes discretos. Las imágenes reales de comercios y productos pertenecen al catálogo, no a esta capa. Se evita inventar ratings, promociones o tiempos de entrega.

## Uso

- Bootstrap local aporta grid, formularios y controles interactivos; las clases de AppCenar definen la identidad.
- Los tokens están en public/css/tokens.css. Base y componentes se mantienen separados de los layouts.
- El documento común views/layout.hbs incluye cabecera, skip link, contenido y pie; la navegación operativa se activa con el contexto workspace y el partial workspace-navigation.
- Los componentes de campo, aviso, estado vacío y navegación son partials de hbs. El atributo id de cada campo debe ser único; usar errores de servidor con aria-describedby.
- Lucide se sirve localmente como SVG decorativo (alt vacío). Un control de solo icono debe llevar un nombre accesible.
- Motion se utiliza para entradas breves y no esenciales. Sin JavaScript el contenido sigue visible. Se respeta prefers-reduced-motion.
- No se utiliza innerHTML con datos del usuario, estilos inline ni scripts inline. Se mantiene Helmet.
- Los cuatro perfiles tienen una vista de referencia en /ui/client, /ui/commerce, /ui/delivery y /ui/admin, disponibles solo en development/qa. No son pantallas funcionales ni contienen información real. Se sustituyen por los módulos reales conforme avance el roadmap.
- AUTH-01 sustituye el inicio provisional por el login; las referencias permanecen en /ui. El login reutiliza los campos y botones del sistema visual e incluye un control accesible de visibilidad de contraseña.

- El registro personal/comercial comparte una vista y un partial de contraseñas. Los formularios conservan entradas no sensibles, muestran errores asociados a campos y usan controles nativos de archivo, rol, tipo y horario. Las imágenes deben seleccionarse nuevamente si el formulario falla; el servidor no conserva archivos de registros inválidos.

- Activación y recuperación reutilizan campos, tarjetas y el partial de nueva contraseña. Los enlaces inválidos muestran una salida accionable; la confirmación de activación evita que un GET consuma el token.

- El espacio administrativo usa navegación lateral reutilizable, colapsable en móvil, indicador de ruta actual, tablas con desplazamiento contenido, estados textuales y confirmación de mutaciones. Los listados y el dashboard consultan los indicadores persistidos del dominio de pedidos y productos.

## Criterios de diseño

Cliente: navegación superior, búsqueda, categorías y catálogo; carrito lateral y acceso móvil al resumen de una unidad por producto. Comercio/admin: navegación operativa lateral en escritorio, navegación colapsable en móvil. Delivery: contenido compacto, acciones accesibles y prioridad de entrega. Las reglas de pedidos, visibilidad de dirección y permisos se implementan en sus tareas de negocio, no en CSS.

## Refinamiento de interfaces funcionales

- Navegación lateral a partir de 992 px; por debajo, el menú operativo usa `details` nativo. Sin JavaScript queda abierto y usable. Se indica el módulo activo también en rutas de edición, confirmación y detalle.
- Los pedidos dentro del espacio comercial usan una columna hasta 1199 px; el catálogo de cliente incluye un enlace de salto al carrito en móvil. Las líneas de producto separan nombre y precio en pantallas estrechas, sin truncar información.
- Las tablas administrativas y de catálogo conservan su semántica y permiten desplazamiento horizontal por teclado en una región con nombre accesible. Los controles de formularios tienen un borde de mayor contraste, foco visible y estados de error diferenciados.
- El login precede al contenido promocional en el orden del documento y en móvil. Las vistas comparten el layout, los tokens y los componentes existentes; no se incorpora un segundo sistema de diseño.
