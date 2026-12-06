# Roadmap de AppCenar

El alcance académico se conserva en [requirements.md](requirements.md). Cada incremento se integra mediante un PR corto a main después de verificar su CI. Los estados de esta tabla corresponden a la implementación, no a una garantía de calificación.

| Tarea | Alcance | Estado |
| --- | --- | --- |
| BASE-01 | Tooling JavaScript, JSDoc, lint, formato y unit tests | Integrado |
| BASE-02 | Entornos, Express, MongoDB, sesiones, hbs y healthchecks | Integrado |
| CI-01 | CI reproducible y smoke tests de navegador | Integrado |
| UI-01 | Referencias visuales, design tokens, layouts y componentes | Integrado |
| AUTH-01 | Login, logout, sesiones y roles | Integrado |
| AUTH-02 | Registro de cliente, delivery y comercio | Integrado |
| AUTH-03 | Activación por correo y recuperación | Integrado |
| ADMIN-01 | Administrador inicial, usuarios, estados e ITBIS | Integrado |
| ADMIN-02 | Tipos de comercio, iconos y eliminación en cascada | Integrado |
| COM-01 | Perfil del comercio, categorías y productos | Integrado |
| CLIENT-01 | Marketplace, búsqueda y catálogo | Integrado |
| CLIENT-02 | Perfil, direcciones y favoritos | Integrado |
| ORDER-01 | Carrito, checkout, ITBIS y pedido | Integrado |
| ORDER-02 | Historial, detalles, estados y autorización | Integrado |
| DEL-01 | Asignación automática y finalización de entrega | Integrado |
| ADMIN-03 | Dashboard, conteos de pedidos en directorios y revisión de mantenimientos administrativos | Integrado |
| UI-02 | Refinamiento visual, responsive y accesibilidad | Reabierto: rediseño y revisión visual |
| QA-01 | Auditoría funcional contra documento y rúbrica | Regresión del rediseño pendiente |
| PROD-01 | Railway, persistencia de archivos, correo y configuración | En preparación (infraestructura externa pendiente) |
| QA-02 | Smoke tests en producción y preparación de la defensa | Pendiente |

## Flujo de trabajo

- Crear una rama corta desde main por incremento y usar Conventional Commits.
- Ejecutar los checks correspondientes; el PR debe aprobar formato, lint, JSDoc, tests unitarios, integración MongoDB y pruebas de navegador.
- Revisar el diff y realizar rebase merge para preservar el historial granular. Borrar la rama de origen después de integrar.
- Extender los tests de navegador a medida que existan los módulos funcionales. No usar credenciales ni información de producción en CI.
- No iniciar ApiCenar antes de finalizar la certificación web.

El despliegue continuo se habilitará cuando existan flujos funcionales y configuración de producción. Hasta entonces CI comprueba exclusivamente código y servicios de prueba.

## Reconstrucción de experiencia

El [roadmap de experiencia](experience-roadmap.md) desglosa el rediseño completo, con certificación por flujo y gates de integración. UI-02 y QA-01 no se cierran de nuevo hasta completar su regresión y revisión visual.
