# Roadmap de experiencia de AppCenar

## Objetivo y decisiones

Reconstruir la experiencia completa, no solamente cambiar la apariencia de los CRUD. Se preserva el documento funcional, los 54 criterios web, las nueve obligaciones técnicas, las reglas de negocio, el monolito MVC SSR, Express, hbs, Bootstrap, MongoDB y Nodemailer. Se permiten mejoras progresivas de interacción sin crear una SPA ni duplicar lógica del servidor. El ZIP histórico es únicamente referencia comparativa de calidad, nunca fuente de implementación. No inventar comercios, métricas, ratings, promociones ni tiempos de entrega en producción.

## Secuencia de trabajo

| Tarea | Alcance | Salida verificable | Estado |
| --- | --- | --- | --- |
| UX-00 | Estabilización y auditoría inicial | Inventario completo, baseline, problemas de navegación y compra; CI verde antes de avanzar. | Estabilización aprobada (CI 47660779270) |
| UX-01 | Identidad y sistema de diseño | Tokens semánticos, escala tipográfica, iconografía, superficies, componentes y muestras renderizadas. | CI aprobado; revisión de biblioteca y muestras realizada |
| UX-02 | Shells y navegación | Cliente orientado a compra; comercio/admin orientados a operación; delivery mobile-first; rutas activas, teclado, retorno contextual. | CI aprobado; revisión visual realizada |
| UX-03 | Autenticación y onboarding | Login, registro personal/comercial, activación, reenvío, recuperación, reset y resultados; W01–W07. | CI aprobado; revisión visual realizada |
| UX-04 | Marketplace | Inicio, tipos, descubrimiento, comercios, búsqueda, conteos y estados vacíos; W08–W14. | CI aprobado; revisión visual realizada |
| UX-05 | Catálogo y favoritos | Tarjetas, categorías, acciones, imágenes, favoritos y contexto del comercio; W13–W16, W27–W28. | CI aprobado; revisión visual realizada |
| UX-06 | Carrito y checkout | Carrito de un comercio, resumen, dirección, cotización, impuestos, confirmación y conflictos; W17–W20. | CI aprobado; revisión visual realizada |
| UX-07 | Cuenta y seguimiento | Historial y detalle de pedidos, perfil, direcciones, favoritos y eliminación; W21–W28. | CI aprobado; artefacto visual descargado |
| UX-08 | Operación del comercio | Pedidos y filtros, priorización, detalle y asignación; W29–W30. | CI aprobado; revisión visual pendiente |
| UX-09 | Catálogo del comercio | Perfil, categorías, productos, imágenes, edición y confirmaciones; W31–W38. | CI aprobado; revisión visual realizada |
| UX-10 | Delivery | Pedido activo, dirección autorizada, entrega, historial y perfil; W39–W42. | CI aprobado; revisión visual pendiente |
| UX-11 | Dashboard y directorios administrativos | Indicadores reales, tablas, estados y acciones de clientes, deliveries, comercios; W43–W46. | CI aprobado; revisión visual realizada |
| UX-12 | Mantenimientos administrativos | ITBIS, administradores, tipos de comercio, validación y acciones destructivas; W47–W54. | CI aprobado; revisión visual pendiente |
| UX-13 | Calidad transversal | Feedback, errores, carga, estados vacíos, accesibilidad, teclado, movimiento reducido, conflictos, desbordamientos y fallback sin JS. | Implementado; CI y revisión visual pendientes |
| UX-14 | Certificación visual y funcional | Revisar pantallas y estados reales en desktop/móvil; W01–W54, T01–T09, regresión completa y evidencia. | Pendiente |
| UX-15 | Integración y producción | CI aprobado, revisión, rebase merge, CI de main, limpieza de rama, despliegue certificado, PROD-01 y QA-02. | Pendiente |

## Inventario de vistas (baseline UX-00)

El árbol del commit `cca497fc2e6abbef0df72ed77fe9a60213af09eb` contiene 55 plantillas: 39 vistas funcionales (incluye error), 13 parciales, un layout y dos previews de desarrollo/QA. Las rutas que reutilizan una plantilla deben revisarse por separado (p. ej. directorios de cuatro roles, registros personal/comercial, solicitudes de correo y confirmaciones). No se acepta una captura de preview como evidencia de un flujo real.

| Tarea | Vistas / variantes a revisar |
| --- | --- |
| UX-03 | `auth/login`, `register` (personal cliente/delivery y comercio), `registration-complete`, `activate`, `request-link` (activación y recuperación), `reset-password`, `account-result` (éxito/error/expiración) |
| UX-04 | `client/home`, `client/commerces` (sin resultados, búsqueda y paginación) |
| UX-05 | `client/catalog`, `client/favorites` (activo/suspendido/vacío) |
| UX-06 | `client/catalog` (carrito vacío, lleno, otro comercio, no disponible), `client/checkout`, `client/address-form` en contexto de compra |
| UX-07 | `client/orders`, `client/order-detail`, `client/profile`, `client/addresses`, `client/address-form`, `client/favorites`, `client/account-delete` |
| UX-08 | `commerce/home` (todos los estados y fecha), `commerce/order-detail` (asignación, falta de repartidor, historial) |
| UX-09 | `commerce/profile`, `commerce/categories`, `commerce/category-form`, `commerce/products`, `commerce/product-form`, `commerce/delete` (categoría/producto) |
| UX-10 | `delivery/home`, `delivery/order-detail` (en proceso/completado), `delivery/confirm`, `delivery/profile` |
| UX-11 | `admin/home`, `admin/directory` (clientes, comercios, delivery, administradores) |
| UX-12 | `admin/administrator-form`, `admin/confirm-state`, `admin/commerce-types`, `admin/commerce-type-form`, `admin/commerce-type-delete`, `admin/settings`, `admin/settings-form` |
| UX-01/02/13 | `layout`, todos los parciales, `shared/error`, referencias de desarrollo `ui/index` y `ui/preview` |

## Baseline y fricciones detectadas

- Base estable `ee3233faf2354809dd85f874ab0189a8094e5842`: 49 unitarias/HTTP, 63 integración y 42 navegador aprobadas.
- Incremento `cca497fc2e6abbef0df72ed77fe9a60213af09eb`: navegación operativa visible, actualización SSR del carrito sin recargar documento, retorno contextual tras crear dirección, previsualización de imágenes y progreso de pedido. Integración y 42/42 navegador aprobadas en [CI 47660191682](https://github.com/xNeuNoRo/appcenar/actions/runs/47660191682). Quality bloqueado por formato de dos archivos. No equivale a aceptación visual.
- El primer rediseño modificaba predominantemente CSS y textos. Hace falta reconstruir jerarquía, navegación, flujos y componentes. El menú operativo oculto había causado una regresión móvil; crear dirección desde checkout llevaba al listado sin retornar a compra. Esas interacciones ya tienen una primera corrección, pendiente de revisión visual y de nuevos casos límite.
- La cobertura de capturas existente no es una certificación de todas las variantes. Identificar datos representativos, estados de error, vacío y contenido largo; mantener las fixtures efímeras fuera de producción.

## Definition of Done por incremento

1. Identificar pantallas, contratos y criterios W/T afectados, y documentar decisiones no obvias sin acoplar identificadores del roadmap al código productivo.
2. Implementar la experiencia, conservar autorización/CSRF, persistencia, validaciones y restricciones de dominio; reutilizar componentes, evitar CSS duplicado, dependencias o complejidad sin valor.
3. Verificar interacción real en navegador, no solo estructura HTML. Probar desktop y móvil (320, 390, 768, 1024 y 1440 px según el flujo), foco/teclado, texto largo, errores, estados vacíos y movimiento reducido. Comprobar operaciones básicas sin JS cuando aplique.
4. Capturar pantallas reales con datos QA representativos. La revisión visual evalúa composición, jerarquía, densidad, contraste, consistencia y tareas completas. Una ejecución verde o una captura aislada no equivale a revisión visual.
5. CI completo (formato, lint, JSDoc, unitarias, integración, contenedor y navegador); añadir o ajustar pruebas justificadamente sin debilitar controles.
6. Mantener el historial granular y registrar resultado, limitaciones y evidencia por incremento. No avanzar una tarea como certificada si hay regresiones o falta evidencia.

## Estrategia de integración

El PR #20 ya contiene cambios transversales sin publicar; se conserva como rama de integración temporal del rediseño, con commits acotados por tarea y revisiones sucesivas. Es una excepción explícita al trunk-based habitual para no promover una experiencia incompleta a producción. No crear ramas permanentes ni reiniciar el PR. El merge a main y eliminación de la rama ocurren únicamente al superar UX-14 y los gates de UX-15. No cambiar producción mientras se revisa la experiencia. Si esta rama crece demasiado, revisar la estrategia antes de introducir más divergencia.

## Certificación final

Mantener trazabilidad con [requirements.md](requirements.md) y [qa-web.md](qa-web.md). Registrar evidencia de los 54 criterios web y nueve obligaciones, incluyendo entrega de correo real, persistencia, administrador y smoke en Railway según [production.md](production.md). La evaluación académica incluye defensa; no prometer puntuación. ApiCenar permanece fuera de este roadmap.

## Registro de avances

- UX-00: CI completo aprobado en el commit `7dca38371a7b0d9f39f59aaa935e6b41232c365c` ([ejecución 47660779270](https://github.com/xNeuNoRo/appcenar/actions/runs/47660779270)).
- UX-01: identidad local, tokens semánticos, primitivas compartidas y biblioteca real en QA. Se aplican las primitivas a rutas productivas sin cambiar el dominio. La revisión visual y la regresión deben verificarse antes de cerrar el incremento. No se considera terminado el rediseño de los flujos restantes.

- UX-01: 49 unitarias, 63 integración y 44 navegador aprobadas en [CI 47663213707](https://github.com/xNeuNoRo/appcenar/actions/runs/47663213707). Se recuperó browser-review y revisaron muestras de biblioteca y shells de los cuatro roles. El menú móvil previo ocupa demasiado espacio antes del contenido; se aborda en UX-02. No es certificación integral de flujos.
- UX-02: shell por familia de roles, navegación personal inferior móvil y rail operativo adaptativo, cabecera compartida, landmarks, rutas activas y sesión. Se amplía la regresión en navegador con sesiones reales y sin JS; queda pendiente verificar el nuevo CI y las capturas.

- UX-02: [CI 47665392511](https://github.com/xNeuNoRo/appcenar/actions/runs/47665392511) aprobó 49 unitarias, 63 integración y 52 navegador, con 28 capturas de shells reales (cinco resoluciones por rol y subrutas en ambos perfiles). La revisión de las capturas a 320 px detectó una etiqueta partida y poco espacio en cabecera. Se ajusta el wordmark móvil y se añade una aserción de ajuste de las etiquetas dentro de cada destino. La revisión visual no sustituye la futura auditoría de los flujos específicos UX-03–UX-14.

- UX-02: la aserción nueva de etiquetas móviles falló en [CI 47665861831](https://github.com/xNeuNoRo/appcenar/actions/runs/47665861831), con calidad e integración aprobadas. Se conserva la prueba y se utiliza una etiqueta más compacta en móvil para direcciones; pendiente de confirmación en CI.
- UX-03: siete vistas públicas reconstruidas; registro por etapas sobre un POST multipart único, radios nativos, imagen local, requisitos de contraseña y ciclo de cuenta consistente. Se amplía la regresión real (incluido registro sin JS, errores de login, coincidencia, vuelta entre pasos y enlace consumido). Sin cambios de reglas de negocio ni dependencias. W01–W07 siguen siendo los contratos a verificar; no se declara la certificación hasta aprobar CI e inspección visual.

- UX-02 y UX-03: [CI 47667778847](https://github.com/xNeuNoRo/appcenar/actions/runs/47667778847) completamente aprobado (49 unitarias, 63 integración, 54 navegador). Se recuperaron capturas de autenticación, registro por etapas, ciclo de cuenta y navegación móvil corregida. La revisión del inicio de cliente muestra demasiado espacio consumido por la ilustración y el saludo en móvil; se aborda en UX-04.
- UX-04: portada y resultados reconstruidos, búsqueda global SSR y por tipo, filtros con término persistente, conteos reales, paginación por cursor, estados vacíos y retorno al mismo contexto al guardar un favorito. Se amplían integración y navegador sin modificar autorización ni añadir dependencias. Pendiente CI y revisión visual del incremento.

- UX-04: CI completo [47669147798](https://github.com/xNeuNoRo/appcenar/actions/runs/47669147798), 49 unitarias, 64 integración y 54 navegador. Artefacto browser-review descargado y revisado (inicio, búsqueda global y sin resultados en desktop/móvil); las imágenes de fixtures son bloques de color, no una muestra de contenido comercial definitivo. La revisión visual no sustituye la certificación transversal.
- UX-05: catálogo adaptativo con búsqueda literal, conteos, anclas de categoría, favoritos desde catálogo y regreso contextual. Favoritos disponibles/no disponibles y estados vacíos. Contexto de navegación acotado a rutas internas, conservado en mutaciones de carrito. Nuevas comprobaciones de normalización, búsqueda, retorno, guardado y suspensión. Pendiente nuevo CI y revisión visual.

- UX-05: [CI 47670638704](https://github.com/xNeuNoRo/appcenar/actions/runs/47670638704) aprobado (50 unitarias, 64 integración, 54 navegador). Artefacto de navegador descargado y revisión de catálogo, filtrado y favoritos realizada en escritorio y móvil; las imágenes de las fixtures son bloques de color y no certifican un catálogo con contenido comercial representativo.
- UX-06: carrito con resumen detallado, validación de identificador esperado al vaciar, revisión de productos y dirección en checkout, regreso contextual tras crear dirección, cotización actualizada ante conflictos y confirmación real en el inicio. Se conserva el cálculo en servidor, CSRF, la transacción y la idempotencia por ID del carrito. La confirmación en el inicio consulta exclusivamente pedidos propios. Se amplían pruebas de regresión, privacidad y compra. Pendiente nuevo CI y revisión visual.

- UX-06: [CI 47672194237](https://github.com/xNeuNoRo/appcenar/actions/runs/47672194237) aprobado (51 unitarias, 65 integración y 54 navegador). Se revisaron las capturas reales del carrito, checkout, conflicto de precio y confirmación en escritorio/móvil. Las fixtures siguen siendo mínimas; falta certificación transversal con contenido representativo.
- UX-07: historial propio con filtros SSR, retorno contextual, seguimiento con hitos persistidos y actualización manual. Perfil compartido con delivery, direcciones y confirmaciones reconstruidos; feedback de una sola lectura asociado a una ruta tras persistencia exitosa. Se mantiene la privacidad de direcciones, autorización por propietario y snapshots de pedidos. Pendientes CI y revisión visual del incremento.

- UX-07: [CI 47673355083](https://github.com/xNeuNoRo/appcenar/actions/runs/47673355083) aprobado en los tres jobs; artefacto browser-review descargado. Pendiente documentar inspección visual independiente.
- UX-08: panel operativo con conteos reales por estado y fecha, acceso prioritario a pendientes y listado paginado. Detalle específico del comercio con hitos persistidos, productos históricos, importes y asignación automática. Se conserva el filtro en GET, POST, redirección y conflicto; confirmación de una sola lectura tras asignación exitosa. Sin cambios a la transacción de asignación ni exposición de direcciones. Se amplían pruebas de aislamiento, conteos, concurrencia y navegación. Pendiente CI y revisión visual.

- UX-08: [CI 47674307171](https://github.com/xNeuNoRo/appcenar/actions/runs/47674307171) aprobado en sus tres jobs. Revisión visual pendiente.
- UX-09: perfil comercial con identidad y horario, listados compactos con búsqueda literal previa a paginación, filtro por categoría, creación preseleccionada, regreso contextual y edición con imagen. Confirmaciones de una sola lectura y conteo informativo de productos a eliminar; transacciones originales intactas. Pendiente CI y revisión visual.

- UX-09: [CI 47675249111](https://github.com/xNeuNoRo/appcenar/actions/runs/47675249111) aprobado en los tres jobs. Revisadas 16 capturas del perfil, formularios, listados y confirmación de producto en escritorio/móvil. Pendiente UX-13: mejorar compresión de celdas y acciones en tablas móviles; mantener desplazamiento horizontal acotado. Las imágenes de QA no son representativas del catálogo final.
- UX-10: entrega activa separada del historial completado con consulta indexada, detalle mobile-first con dirección autorizada prioritaria, revisión GET de confirmación y POST existente con CSRF, seguimiento persistido y regreso contextual. Se reutiliza perfil personal. Se amplía regresión de paginación, privacidad, cancelación y confirmación. Pendiente CI y revisión visual.

- UX-10: [CI 47676012310](https://github.com/xNeuNoRo/appcenar/actions/runs/47676012310) aprobado en los tres jobs. Pendiente inspección visual.
- UX-11: dashboard reorganizado con nueve indicadores existentes, proporciones de cuentas calculadas sobre conteos reales y enlaces a directorios filtrados. Búsqueda literal por identidad y correo, estado y paginación estable en los cuatro directorios; proyección explícita de campos y acciones de estado con retorno contextual. Se mantienen las agregaciones de pedidos, autorización y transacciones. Pendiente CI y revisión visual.

- UX-11: [CI 47676587946](https://github.com/xNeuNoRo/appcenar/actions/runs/47676587946) aprobado en los tres jobs (56 unitarias, 67 integración). Revisadas 10 capturas de dashboard y directorios en escritorio/móvil. Pendiente UX-13: evitar que las etiquetas de estado se dividan dentro de una palabra, preservar acciones y teléfonos legibles y mejorar la ergonomía de las tablas con desplazamiento horizontal.
- UX-12: configuración del ITBIS, editores de administradores y tipos de comercio, confirmaciones de estado y eliminación con alcance explícito. Búsqueda literal de tipos antes de paginar, retorno contextual y mensajes tras persistencia. Se mantienen las restricciones de credenciales, CSRF, impuestos y transacciones de eliminación. Pendiente CI y revisión visual.

- UX-12: [CI 47678551376](https://github.com/xNeuNoRo/appcenar/actions/runs/47678551376) aprobado en los tres jobs.
- UX-13: tablas con columnas legibles, acciones táctiles compartidas, indicaciones de desplazamiento, selector con indicador visible, reserva inferior de navegación, reducción de animaciones y captura dual viewport/página completa para móvil. Recuperación contextual de conflictos, bloqueo de mutaciones de carrito tras resultado incierto hasta recargar, avisos de imagen y foco en campos inválidos. Regresión de carrito sin JS, fallo de red, imagen sobredimensionada, espacio de navegación y acciones. Pendientes CI y revisión visual; no equivale a auditoría WCAG completa.
