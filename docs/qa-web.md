# Auditoría de aceptación web

Base revisada: `c5a99777bbc20c06a48579a2b0d4ebb504f3bda4` (UI-02, 150 pruebas aprobadas).
Fuentes: documento funcional AppCenar v1.0 (19 de julio de 2025), 24 páginas; rúbrica Evaluación proyecto final web - AppCenar, páginas 1–4. Los identificadores y ponderaciones se mantienen en [requirements.md](requirements.md). La sección API de la rúbrica no forma parte de esta auditoría.

## Trazabilidad funcional

Las rutas indicadas son del sitio SSR; la evidencia es código y regresión automatizada, no una nota asignada por el docente. Los nombres de archivo de prueba son relativos a `tests/`.

| Criterios | Páginas del documento | Evidencia de implementación | Pruebas |
| --- | --- | --- | --- |
| W01–W04 | 3 | auth.routes, auth.controller, auth.validator, sesión y redirección por rol | integration/auth.test.js; e2e/auth.spec.js |
| W05–W06 | 4 | registration.routes, registration.validator, registration.service, imágenes | integration/registration.test.js; e2e/registration.spec.js |
| W07 | 3–4 | account-lifecycle, tokens de un uso y transporte SMTP | integration/account-lifecycle.test.js; e2e/account-lifecycle.spec.js |
| W08–W09 | 5 | client.home, tipos e iconos | integration/marketplace.test.js; e2e/marketplace.spec.js |
| W10–W14 | 5–6 | client.commerces, búsqueda literal, conteo, favoritos y catálogo | integration/marketplace.test.js; e2e/marketplace.spec.js |
| W15–W17 | 6–7 | marketplace.catalog, cart, OrderService, catálogo SSR | integration/orders.test.js; e2e/order-checkout.spec.js |
| W18–W20 | 7–8 | checkout, dirección propia, cálculo y snapshot transaccional | unit/order-totals.test.js; integration/orders.test.js; e2e/order-checkout.spec.js |
| W21 | 8 | personal-profile y formulario compartido | integration/client-account.test.js; e2e/client-account.spec.js |
| W22–W23 | 9 | historial y detalle propios, snapshots de imágenes | integration/order-history.test.js; e2e/order-history.spec.js |
| W24–W26 | 10–11 | mantenimiento de direcciones y confirmación de borrado | integration/client-account.test.js; e2e/client-account.spec.js |
| W27–W28 | 11 | favoritos propios, navegación y retiro | integration/client-account.test.js; e2e/client-account.spec.js |
| W29–W30 | 12–13 | historial comercial, filtros y FulfillmentService | integration/order-history.test.js; integration/fulfillment.test.js; e2e/order-history.spec.js |
| W31–W32 | 14 | perfil comercial y validación de email, horario, teléfono e imagen | integration/commerce.test.js; e2e/commerce.spec.js |
| W33–W35 | 14–15 | categorías propias, conteo, CRUD y confirmación | integration/commerce.test.js; e2e/commerce.spec.js |
| W36–W38 | 15–16 | productos propios, precio, categoría, imagen y CRUD | integration/commerce.test.js; e2e/commerce.spec.js |
| W39–W40 | 16–18 | historial asignado, transición y privacidad de dirección | integration/fulfillment.test.js; e2e/delivery.spec.js |
| W41–W42 | 18 | perfil personal de delivery | integration/fulfillment.test.js; e2e/delivery.spec.js |
| W43 | 19 | AdminMetricsService, nueve indicadores | integration/admin-metrics.test.js; e2e/admin-metrics.spec.js |
| W44–W46 | 19–20 | directorios, conteos, horario, estado y autorización | integration/admin.test.js; integration/admin-metrics.test.js; e2e/admin-metrics.spec.js |
| W47 | 20 | configuración singleton y formulario de ITBIS | integration/admin.test.js; e2e/admin.spec.js |
| W48–W51 | 21 | administradores, validación y protección del propio usuario | integration/admin.test.js; e2e/admin.spec.js |
| W52–W54 | 21–22 | tipos de comercio, iconos, conteos y cascada | integration/commerce-types.test.js; e2e/commerce-types.spec.js |

## Obligaciones técnicas

| Criterio | Evidencia |
| --- | --- |
| T01 | package.json, src/app.js, src/server.js y módulos MVC; unit/app.test.js |
| T02 | Mongoose y MongoDB replica set; integration/database.test.js y las suites de dominio |
| T03 | Bootstrap local, tokens y componentes; e2e/design-system.spec.js, e2e/functional-ui.spec.js y regresión de cuatro roles |
| T04 | hbs, views/layout.hbs y parciales registrados en src/app.js; renderizado por HTTP y navegador |
| T05 | dotenv, cross-env, .env.example, .env.qa.example; unit/environment.test.js verifica nombres distintos, integration/database.test.js verifica persistencia QA |
| T06 | Nodemailer; integration/account-lifecycle.test.js y e2e/account-lifecycle.spec.js con SMTP real de Mailpit |
| T07 | Multer y Sharp; unit/image.test.js, integration/registration.test.js y mantenimientos de imágenes |
| T08 | express-validator en formularios y validaciones adicionales de dominio para identificadores, cotización y transiciones; suites de integración |
| T09 | express-session, connect-mongo, auth.middleware y filtros por propietario; integration/auth.test.js, order-history.test.js, fulfillment.test.js y demás suites |

## Escenario integral

`integration/web-acceptance.test.js` usa una base MongoDB aislada con nombre aleatorio en entorno QA. Parte de cuatro cuentas de prueba; el registro y la activación se cubren separadamente. Crea tipo, categoría, producto, favorito, dirección y pedido por rutas HTTP reales. Cambia el ITBIS entre cotización y confirmación, rechaza el total manipulado, realiza asignación y entrega, comprueba conteos administrativos, elimina el tipo y verifica la revocación de la sesión comercial y conservación de snapshots. No inserta pedidos artificialmente. La limpieza se limita a la base temporal exacta.

## Interpretaciones y límites

- El documento exige imagen/icono al crear y los admite opcionales al editar; la rúbrica resume la excepción sin distinguir ambas operaciones.
- El marketplace excluye comercios inactivos. La disponibilidad del delivery se deriva de pedidos en proceso y no de una bandera redundante.
- La eliminación de tipo y la inactivación se restringen cuando dejarían pedidos abiertos sin operación posible. Los pedidos completados conservan sus datos históricos.
- El límite de 30 productos distintos en carrito protege el tamaño BSON del snapshot. Se permite una unidad por producto, tal como exige la web.
- Los indicadores son consultas vivas; productos creados representa los productos actualmente registrados. Las cantidades internas de la rúbrica no son una calificación académica.
- El correo SMTP se verifica con Mailpit en QA, no con un proveedor externo. La persistencia y configuración de Railway, el correo de producción, la prueba manual de usabilidad y la defensa permanecen en PROD-01 y QA-02.
- La revisión de accesibilidad de UI-02 no equivale a certificación WCAG completa. La regresión utiliza Chromium desktop y móvil emulado.

## Gate

Ejecutar el workflow CI sin modificar sus controles: formato, ESLint, JSDoc, unitarias, integración MongoDB y Playwright. El PR solo se integra si los tres jobs concluyen correctamente. Confirmar nuevamente CI en main. La entrega y la certificación en producción se registran en sus tareas posteriores.
