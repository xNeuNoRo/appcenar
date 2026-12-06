# Revisión de experiencia de AppCenar

El diseño se reabre porque las pruebas funcionales no certifican por sí solas la calidad visual. El ZIP anterior se consultó únicamente para evaluar la diferencia, sin incorporar su implementación.

## Alcance

- Identidad propia, ilustración vectorial local, paleta, tipografía, componentes y navegación por rol.
- Cliente: descubrimiento, listado y búsqueda, catálogo por categoría, carrito, checkout, historial, detalle, direcciones, favoritos y perfil.
- Comercio: pedidos prioritarios, filtros, catálogo, formularios y confirmaciones.
- Delivery: pedidos asignados, detalle, dirección según estado, entrega y perfil.
- Administración: indicadores reales, directorios, configuración, formularios y acciones destructivas.
- Autenticación: registro, acceso, recuperación, activación y estados de resultado.

Se mantienen Express, Handlebars, Bootstrap, MongoDB, Nodemailer, contratos HTTP, CSRF y reglas de autorización. No se añaden dependencias ni datos de ejemplo a producción.

## Criterios de salida

La matriz funcional existente [qa-web.md](qa-web.md) conserva los 54 criterios de evaluación y las nueve obligaciones técnicas. La regresión integral y Playwright en desktop/móvil deben aprobar; no se sustituye una comprobación funcional por una captura.

El reporte browser-review incluye capturas de rutas reales autenticadas y públicas, con fixtures efímeros, y comprobaciones de desbordamiento horizontal. Estas capturas requieren una revisión visual humana antes de considerar la experiencia certificada. El entorno de producción permanece fijado al último commit certificado hasta esa revisión. La puntuación final pertenece al docente.

## Renovación de interacciones

El rediseño inicial era predominantemente visual. Se incorpora navegación operativa accesible directamente en móvil, carrito actualizado por respuestas SSR sin recarga, retorno validado al checkout después de crear dirección, vista previa local de imágenes y progreso del pedido. Las operaciones conservan el POST, CSRF y validación del servidor; sin JavaScript el carrito y los formularios siguen utilizables. Se amplían las comprobaciones de navegador de compra, navegación e imágenes. La revisión completa de pantallas, flujos restantes y evidencia visual continúa pendiente; no se certifica el rediseño por el número de archivos o líneas.

## Plan de ejecución

El alcance se divide en el [roadmap de experiencia](experience-roadmap.md), con inventario de vistas, criterios de aceptación y verificación por incremento. La revisión visual sigue abierta.
