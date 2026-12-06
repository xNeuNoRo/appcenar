# Alcance y criterios de aceptación

Proyecto final ITLA — AppCenar (web). Referencias: AppCenar, documento funcional v1.0, 19 de julio de 2025; Evaluación del proyecto final web, páginas 2–4. ApiCenar tiene su propio contrato y se trabajará posteriormente.

La rúbrica combina web y API. Esta matriz cubre solo las 54 filas funcionales de la web (690 puntos internos), además de las nueve obligaciones técnicas del documento. La entrega académica incluye URL de Railway, código fuente y credenciales de administrador entregadas por un canal privado. No se promete la calificación: cinco de los veinte puntos corresponden a la defensa.

## Requisitos técnicos

| ID | Criterio | Evidencia esperada |
| --- | --- | --- |
| T01 | Node.js + Express y MVC | Arranque y separación de módulos |
| T02 | Mongoose + MongoDB | Pruebas de persistencia real |
| T03 | Bootstrap y diseño comprensible | Revisión responsive |
| T04 | hbs con layout.hbs común | Pruebas de renderizado |
| T05 | dotenv, cross-env y bases independientes dev/qa | Configuración y prueba de aislamiento |
| T06 | Nodemailer | Recepción de activación y recuperación |
| T07 | Multer | Carga real y validación de imágenes |
| T08 | express-validator | Formularios inválidos no llegan a la operación |
| T09 | Sesión activa y autorización | Pruebas de rutas y propiedad de recursos |

## Matriz funcional web

La trazabilidad de los 54 criterios web y las nueve obligaciones técnicas se documenta en [qa-web.md](qa-web.md). La certificación en producción sigue pendiente. Los identificadores se usan para trazabilidad, no como nombres en el código.

| ID | Criterio resumido | Puntos internos |
| --- | --- | ---: |
| W01 | Login como pantalla inicial | 10 |
| W02 | Redirección de sesión existente según rol | 10 |
| W03 | Login con usuario/correo y contraseña | 10 |
| W04 | Campos de login requeridos | 10 |
| W05 | Registro de cliente y delivery | 10 |
| W06 | Registro de comercio | 10 |
| W07 | Recuperación y restablecimiento por correo | 10 |
| W08 | Home y navegación del cliente | 10 |
| W09 | Tipos de comercio con nombre e icono | 10 |
| W10 | Comercios filtrados por tipo | 10 |
| W11 | Búsqueda por nombre | 10 |
| W12 | Cantidad de comercios | 10 |
| W13 | Agregar favorito desde listado | 10 |
| W14 | Acceso al catálogo del comercio | 10 |
| W15 | Productos agrupados por categoría | 10 |
| W16 | Información completa del producto y acción agregar | 10 |
| W17 | Carrito lateral, subtotal, eliminación y continuar | 10 |
| W18 | Selección de dirección antes del pedido | 10 |
| W19 | ITBIS vigente y total | 10 |
| W20 | Pedido pendiente y persistencia de datos | 10 |
| W21 | Edición del perfil del cliente | 10 |
| W22 | Historial propio de pedidos | 10 |
| W23 | Detalle de pedido propio | 10 |
| W24 | Listado de direcciones propias | 10 |
| W25 | Crear, editar y eliminar direcciones | 30 |
| W26 | Campos de dirección obligatorios | 10 |
| W27 | Listado de favoritos | 10 |
| W28 | Quitar favoritos | 10 |
| W29 | Pedidos del comercio por estado y fecha | 10 |
| W30 | Detalle y asignación automática si pendiente | 10 |
| W31 | Edición del perfil del comercio | 10 |
| W32 | Campos requeridos salvo logo al editar | 10 |
| W33 | Categorías propias y conteo de productos | 10 |
| W34 | Crear, editar y eliminar categorías | 30 |
| W35 | Campos de categoría obligatorios | 10 |
| W36 | Productos propios con imagen y categoría | 10 |
| W37 | Crear, editar y eliminar productos | 30 |
| W38 | Campos requeridos; imagen opcional al editar | 10 |
| W39 | Pedidos asignados al delivery | 10 |
| W40 | Detalle y completar pedido en proceso | 10 |
| W41 | Edición del perfil del delivery | 10 |
| W42 | Campos requeridos salvo foto al editar | 10 |
| W43 | Indicadores del dashboard administrativo | 50 |
| W44 | Clientes, conteo de pedidos y cambio de estado | 20 |
| W45 | Deliveries, entregas y cambio de estado | 20 |
| W46 | Comercios, pedidos, horario y cambio de estado | 20 |
| W47 | Consultar y editar ITBIS | 10 |
| W48 | Listado de administradores | 10 |
| W49 | Crear y editar administradores | 10 |
| W50 | Campos requeridos de administradores | 10 |
| W51 | Confirmación de cambio de estado de administradores | 10 |
| W52 | Tipos de comercio y conteo de comercios | 10 |
| W53 | Crear, editar y eliminar tipos de comercio | 30 |
| W54 | Campos requeridos; icono opcional al editar | 10 |
| | Total web | 690 |

## Reglas transversales del documento

- Los registros públicos nacen inactivos; la activación por correo y la recuperación usan tokens de un solo uso.
- Usuario y correo únicos. Los formularios de registro y administración comprueban confirmación de contraseña.
- El carrito de la web acepta una unidad por producto y un solo comercio. La API, en cambio, permite cantidades.
- Una dirección debe pertenecer al cliente. El servidor calcula los importes y conserva los datos históricos del pedido.
- El pedido pasa de pendiente a en proceso y después a completado. Un delivery activo no puede tener dos pedidos en proceso. Al completar se libera y se oculta la dirección en sus consultas posteriores.
- El administrador autenticado no puede editar ni inactivar su propio usuario.
- Las eliminaciones requieren confirmación. El borrado de tipo de comercio debe incluir los comercios relacionados. Se comprobará la integridad de sus dependencias.
- Al crear productos y tipos de comercio, la imagen es obligatoria según el documento funcional; al editar es opcional. Esta interpretación cubre la aparente excepción resumida de la rúbrica.
- Los datos de configuración y credenciales se proporcionan por entorno. No se suben secretos ni datos personales reales al repositorio.

## Certificación

Cada incremento debe incluir los tests correspondientes. La certificación final recorrerá los cuatro roles en navegador, operaciones inválidas, aislamiento de recursos, persistencia, correos reales y Railway. Se mantendrán las credenciales de producción fuera del repositorio público.
