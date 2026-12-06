# Sistema visual de AppCenar

## Identidad

Bosque profundo para superficies inversas, verde para acciones, cítrico como acento de identidad y papel cálido como fondo. El isotipo original combina plato y campana de servicio; se sirve localmente como SVG y favicon. Tipografía del sistema con escala fluida, sin CDN ni fuentes descargadas. La imagen del producto es contenido real del comercio, no decoración artificial.

## Fundamentos y contratos

- `public/css/tokens.css`: roles semánticos de color, pares de estado, escala tipográfica, espaciado de 4 px, radios, elevación, transición y objetivo táctil de 44 px. Bootstrap consume esos mismos tokens donde corresponde.
- `base.css`: tipografía, foco, accesibilidad y movimiento reducido; `components.css`: primitivas reutilizables; `layout.css`: composición de página; `auth.css`: autenticación; `experience.css`: interacciones específicas en evolución. `library.css` solo se carga en previews.
- Priorizar una acción primaria por contexto. `ac-btn`, `ac-btn-secondary` y `ac-btn-danger` distinguen intención sin depender exclusivamente del color. Los enlaces navegan; las mutaciones usan formularios POST con CSRF.
- `status-pill` muestra texto y un indicador visual; los tonos de pedido son pending, in_progress y completed; las cuentas usan active/inactive. Success, warning, info y danger son variantes de presentación, no nuevos estados de dominio.
- `metric-card` usa un ID único, etiqueta, icono y valor del servidor. Puede mostrar fecha y variante primaria. No se agregan cifras ni tendencias inventadas. Los identificadores data-metric siguen disponibles para pruebas.
- `field` conserva label, id, name, error, autocomplete y required; acepta hint opcional. El asterisco es visual, required es nativo y los mensajes están asociados mediante aria-describedby. No reemplaza express-validator.
- `empty` acepta título, descripción e icono y, cuando existe un destino real, actionUrl/actionLabel. Evitar CTAs sin comportamiento. `notice` informa con texto y no bloquea.
- Lucide se sirve localmente como SVG decorativo. Acciones de solo icono necesitan nombre accesible. Motion es una mejora no esencial y respeta prefers-reduced-motion. No usar innerHTML con datos de usuarios ni scripts/estilos inline; conservar Helmet.
- Las tablas mantienen semántica y desplazamiento horizontal contenido con una región enfocable por teclado. No se truncan datos relevantes.

## Biblioteca renderizada

`/ui/components` está disponible solo en development y QA. Renderiza los mismos parciales usados por pedidos, cuentas, métricas y formularios reales, con datos ilustrativos claramente identificados. Los cuatro previews de rol permanecen en `/ui/client`, `/ui/commerce`, `/ui/delivery` y `/ui/admin`. No ejecutan operaciones ni sustituyen evidencia de rutas reales.

Las capturas de la biblioteca a 320, 390, 768, 1024 y 1440 px se adjuntan al artefacto browser-review. Playwright comprueba el contraste de las etiquetas de estado (4.5:1 mínimo), campos con error y ayuda, foco, acciones, ausencia de desbordamiento y recursos fallidos. Esto no equivale a una auditoría WCAG integral ni a aprobación humana de las capturas.

## Composición por rol

Cliente: descubrimiento y catálogo, navegación contextual, carrito lateral y acceso móvil al resumen. Comercio/admin: espacios operativos con navegación lateral en escritorio y acceso visible a los módulos en móvil. Delivery: mobile-first, prioridad del pedido activo y acciones táctiles. Los flujos se reconstruyen en el [roadmap de experiencia](experience-roadmap.md); la biblioteca no certifica todos los módulos.

Las referencias de DoorDash, Shopify, Swiggy y Uber Eats se utilizaron para estudiar patrones generales, no para copiar capturas, marcas o implementación. No se inventan ratings, promociones, comercios ni tiempos de entrega en producción.

## Shells autenticados

La cabecera común (shell-header) contiene identidad y un solo formulario sign-out con CSRF. El contenido real es el landmark main, fuera de la navegación; el skip link lo enfoca directamente. Los layouts de comercio y administración reutilizan operational-navigation: barra lateral oscura con módulo activo en escritorio y navegación horizontal desplazable por debajo de 992 px, sin módulos ocultos. JavaScript solo desplaza la fila hacia la ruta activa; sin JS sigue navegable. Cliente y delivery comparten navegación personal: superior en escritorio y tablet, fija al pie por debajo de 768 px, con nombres accesibles, etiquetas cortas y reserva de espacio para controles y safe area. El espacio de delivery limita su ancho para facilitar la lectura. Los presentadores conservan la selección de módulo en subrutas; se traducen las etiquetas de inicio según el rol. Las referencias QA mantienen su navegación de demostración y no sustituyen los shells reales. Los tests autenticados verifican los cuatro roles, cinco resoluciones, rutas activas, tamaño táctil, cierre de sesión, fallback sin JS y capturas.

## Acceso y onboarding

El login prioriza el formulario, separa recuperación, activación y alta de cuentas, y utiliza una composición de dos paneles en escritorio. El registro personal presenta radios nativos para cliente y delivery; el comercio conserva tipo, horario y logo. Ambos registros usan un único formulario multipart con dos etapas de presentación. El módulo de navegador valida los controles visibles al continuar y todas las etapas antes de enviar; sin JS el formulario completo sigue disponible con validación nativa y del servidor. Volver a una etapa no elimina datos ni imágenes; no se almacena ninguna credencial en el navegador. Los errores del servidor requieren seleccionar de nuevo la imagen. Los requisitos de contraseña reflejan únicamente la política real (8–128 caracteres y coincidencia), no una puntuación arbitraria de fortaleza. Las pantallas de activación, solicitudes de enlace, recuperación y resultados comparten una cabecera y mantienen el comportamiento genérico contra enumeración de cuentas, tokens y CSRF. No se modifican los contratos del dominio ni la entrega de correo.

## Descubrimiento del marketplace

La portada prioriza la búsqueda global y los tipos registrados; las tarjetas muestran los iconos reales. La ruta GET /client/commerces comparte la consulta de descubrimiento con /client/types/:typeId: búsqueda literal por nombre, comercios activos de tipos existentes, proyección acotada, orden estable por ID y páginas de 24. Los filtros por tipo preservan el texto y reinician el cursor. Guardar un favorito conserva el ámbito, la búsqueda y el cursor mediante una URL interna generada en el servidor; la mutación sigue requiriendo CSRF y comprueba el tipo y comercio. Las tarjetas de resultados solo muestran nombre, logo, tipo y horario registrados; no inventan fotografías, puntuaciones, promociones ni disponibilidad horaria. Los formularios y enlaces funcionan sin JavaScript. La navegación de catálogo y la gestión avanzada de favoritos se abordan en el siguiente incremento.

## Catálogo y favoritos

La identidad del comercio, búsqueda literal por nombre de producto, categorías con conteo y tarjetas de producto (cuadrícula desktop, lista con imagen lateral móvil) preceden al carrito existente. La búsqueda opera sobre las categorías ya consultadas sin cambiar las reglas de compra ni cargar binarios adicionales. Los parámetros from, q, cursor y p se normalizan en catalogContext; el retorno solo puede apuntar al descubrimiento, al tipo del comercio o a favoritos. Las mutaciones del carrito y de guardado conservan ese contexto, sin aceptar URLs de retorno arbitrarias. El guardado sigue siendo idempotente y protegido por CSRF; se reutiliza la operación existente. La colección privada de favoritos diferencia comercios disponibles y suspendidos; un suspendido no carga el logo ni ofrece acceso al catálogo y puede retirarse mediante la confirmación existente. Todos los enlaces, búsquedas y formularios funcionan sin JavaScript. La reestructuración del checkout queda para UX-06.

## Compra y confirmación

El carrito mantiene una unidad por producto, un único comercio y hasta 30 productos distintos. El vaciado exige el identificador del carrito observado, junto al propietario, para no eliminar un carrito sustituto desde otra pestaña. El checkout muestra las líneas de la cotización calculada en servidor, subtotal, ITBIS vigente y total. La dirección recién creada se selecciona al regresar únicamente si pertenece al cliente; los parámetros del catálogo conservan el contexto. Si un POST recibe un conflicto de dominio, el servidor intenta presentar una nueva cotización con HTTP 409 y aviso explícito; no realiza reintentos automáticos ni acepta importes del cliente. Si no es posible cotizar, presenta el error y retorno al catálogo. El POST exitoso redirige al inicio con el ID del pedido; la confirmación se renderiza exclusivamente si el pedido pertenece al cliente y ofrece acceso al detalle. El botón de compra se deshabilita durante el envío como mejora progresiva, pero la garantía de no duplicación sigue en la transacción del servidor. No se introduce cobro electrónico ni nuevos estados de pedido.

## Cuenta y seguimiento del cliente

El historial reutiliza la consulta y el cursor estable por fecha/ID de pedidos, con filtros de estado y día civil dominicano. Los enlaces de detalle y retorno preservan únicamente filtros validados; los filtros nunca modifican el propietario de la consulta. El detalle del cliente presenta tres hitos derivados del estado real y fechas de creación, asignación y finalización cuando existen. Actualizar es un GET explícito; no hay simulación de GPS, ETA ni polling. Los importes, nombres e imágenes siguen siendo snapshots históricos. Se conserva la proyección privada de la dirección del pedido: solo el delivery asignado en proceso puede consultarla. La cuenta personal comparte formulario multipart entre cliente y delivery, sin cambiar credenciales ni validaciones. Las confirmaciones de perfil, direcciones y favoritos usan un mensaje de sesión de una sola lectura, vinculado al destino del redirect; no dependen de un parámetro de éxito manipulable. Las mutaciones y confirmaciones conservan los POST con CSRF y funcionan sin JS.
