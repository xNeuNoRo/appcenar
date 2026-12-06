# AppCenar

Aplicación web de pedidos a comercios y entregas, desarrollada como proyecto final de Programación Web del ITLA.

**Autor:** Ángel González Muñoz (2025-1122).

## Desarrollo

Requisitos: Node.js 24 LTS, npm y Docker Compose. MongoDB local utiliza un replica set de un miembro para admitir transacciones.

```bash
npm ci
cp .env.example .env
cp .env.qa.example .env.qa
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Configura un secreto independiente de al menos 32 caracteres en cada archivo. No subas estos archivos al repositorio.

```bash
docker compose up -d --wait
npm run dev
```

Abre http://localhost:3000. La pantalla inicial es el login. Los cuatro espacios protegidos son /client, /commerce, /delivery y /admin. El espacio administrativo incluye los directorios de usuarios, mantenimiento de administradores, tipos de comercio y configuración del ITBIS. El espacio de comercio permite editar el perfil y mantener categorías y productos propios. El cliente puede descubrir tipos de comercio, buscar comercios activos, marcar favoritos y consultar sus catálogos. El cliente también dispone de perfil, direcciones y gestión de favoritos. Los clientes pueden crear pedidos y consultar su historial; el comercio consulta sus pedidos desde Home. Las referencias visuales están en /ui (solo development/QA). Consulta [el sistema visual](docs/design.md).

| Comando | Función |
| --- | --- |
| npm run dev | Desarrollo con nodemon |
| npm run qa | Servidor QA (puerto 3001 según el ejemplo) |
| npm run demo:types | Crear tipos de comercio de ejemplo sin sobrescribir datos |
| npm run admin:bootstrap | Aprovisionar el administrador inicial con variables de entorno |
| npm run demo:auth | Crear cuentas locales de demostración (sin sobrescribir usuarios) |
| npm run debug | Desarrollo con inspector en 9229; adjuntar desde VS Code |
| npm run check | Formato, lint, comprobación JSDoc y tests unitarios/HTTP |
| npm run test:integration | Transacciones y sesiones contra MongoDB QA real |
| npm run test:e2e:install | Instalar Chromium de Playwright |
| npm run test:e2e | Pruebas de navegador en escritorio y móvil |
| npm start | Producción |

Los tests de integración y E2E necesitan MongoDB y Mailpit levantados con Docker Compose. Para E2E, instala Chromium con npm run test:e2e:install; Playwright inicia un servidor QA propio en el puerto 3101. El servidor y las pruebas QA utilizan una base separada de development.

## Autenticación

Para probar los cuatro roles en development:

```bash
npm run demo:auth
```

Usuarios: `client.demo`, `commerce.demo`, `delivery.demo` y `admin.demo`. Las cuentas nuevas usan la contraseña `DemoCenar!2026`. Son datos ficticios exclusivamente locales; el script no sobrescribe usuarios existentes ni es el mecanismo de aprovisionamiento de administradores de producción.

La autenticación acepta correo o nombre de usuario. Los identificadores se normalizan a minúsculas; el nombre de usuario no contiene @ para que la búsqueda sea inequívoca. Mongoose mantiene índices únicos. La contraseña se deriva con Scrypt asíncrono (N=32768, r=8, p=3) y sal aleatoria.

Las sesiones guardan el ID del usuario, la versión de credenciales y un token CSRF; se regeneran al iniciar sesión y se destruyen al salir. El estado activo y el rol se consultan en cada petición autenticada. El límite de login es de 15 intentos por IP en 15 minutos, con almacenamiento en memoria del proceso: adecuado para una instancia, no distribuido entre réplicas. El registro público, la activación por correo y la recuperación están disponibles.

## Registro

Desde el login puedes registrar una cuenta personal (cliente o delivery) o un comercio. Para probar el registro comercial en development, carga primero los tipos de ejemplo:

```bash
npm run demo:types
```

El comando no sobrescribe tipos existentes. En producción los tipos se gestionan desde el mantenimiento del administrador. No hay un catálogo fijo de tipos en el formulario.

Los registros públicos requieren los campos del documento funcional y la confirmación de contraseña (mínimo ocho caracteres). Las cuentas se crean inactivas. El registro de comercio genera un nombre de usuario interno único y permite iniciar sesión por correo, una vez activado. El registro envía un enlace de activación por Nodemailer.

Multer recibe un archivo de hasta 2 MB; Sharp verifica su contenido, limita la entrada a 16 millones de píxeles y genera WebP de hasta 512 × 512 píxeles sin metadatos. No se aceptan SVG ni imágenes animadas de usuarios. El logo o foto se guarda junto con el perfil en MongoDB y se excluye por defecto de las consultas. La ruta /account/image requiere una sesión activa y solo devuelve la propia imagen. El acceso a imágenes de comercios por clientes se habilitará con las reglas de autorización del catálogo.

La identidad y los datos comerciales comparten un documento User; CommerceType es una colección independiente. La creación del perfil y su imagen es atómica sin necesitar una segunda colección de archivos. El registro comercial incrementa registrationRevision en el tipo dentro de la misma transacción que inserta el usuario. El borrado del tipo y sus comercios compite por esa escritura; MongoDB reintenta conflictos transitorios. Los datos de demo anteriores no se modifican ni se completan automáticamente con los campos nuevos.

El límite de registro es de 20 solicitudes por IP en 15 minutos, compartido por ambos formularios y almacenado en memoria del proceso.

## Correo y recuperación

Docker Compose inicia Mailpit (SMTP 1025, interfaz web en http://localhost:8025), solo en loopback. No reenvía correo real. Registra una cuenta, abre el mensaje capturado, pulsa el enlace y confirma la activación. Desde el login puedes solicitar un nuevo enlace o restablecer la contraseña. Usa el puerto correspondiente a APP_BASE_URL; si cambias el puerto, actualiza esta variable.

Los tokens son aleatorios de 256 bits; MongoDB conserva solamente su hash SHA-256 y caducidad (24 horas para activación, 30 minutos para recuperación). Se sustituyen al reemitirlos y se consumen mediante una actualización atómica. Abrir el enlace no activa la cuenta ni cambia la contraseña. Los formularios POST requieren CSRF; las solicitudes de enlace responden de forma genérica para no revelar existencia de cuentas. El envío SMTP síncrono puede introducir diferencias de latencia; el límite de solicitudes (10 por IP cada 15 minutos, en memoria) reduce abuso, pero no es un control distribuido ni por cuenta.

Las cuentas pendientes se distinguen de las desactivadas administrativamente mediante activationPending. Una cuenta suspendida no puede reactivarse por correo. El mantenimiento administrativo limpia activationPending y los tokens de activación y recuperación al cambiar el estado; incrementa credentialVersion para revocar sesiones. La edición de un administrador también invalida sus sesiones y enlaces. Las cuentas inactivas creadas antes de este incremento no se reclasifican automáticamente; usa registros nuevos para probar el flujo. Las sesiones anteriores sin credentialVersion requerirán volver a iniciar sesión.

Si el SMTP falla, la cuenta se conserva y puede solicitarse otro enlace; se registra un aviso sin destinatarios, tokens ni detalles sensibles. No hay cola durable ni reintento automático de correo. El healthcheck comprueba la base, no el proveedor SMTP.

Para producción, configura APP_BASE_URL (origen HTTPS canónico), SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASSWORD y MAIL_FROM. Usa TLS implícito o STARTTLS obligatorio; nunca desactives la validación de certificados. Las pruebas de correo usan Mailpit local y no certifican la entrega externa. La conectividad SMTP, remitente y dominio verificado se validarán en PROD-01. No publiques el buzón Mailpit ni lo uses en producción.

## Administración

Para un entorno nuevo, establece las siguientes variables en el archivo local de entorno o en el entorno seguro del operador:

- ADMIN_NAME, ADMIN_LAST_NAME, ADMIN_NATIONAL_ID (11 dígitos, admite guiones).
- ADMIN_EMAIL, ADMIN_USERNAME y ADMIN_PASSWORD (8–128 caracteres).

Ejecuta `npm run admin:bootstrap` con NODE_ENV correspondiente al entorno de destino. Requiere las variables normales de conexión y configuración. No se ejecuta automáticamente al iniciar el servidor. Ejecuta el comando una sola vez por operador antes de exponer el servicio; si ya existe cualquier administrador, no crea, modifica ni reactiva cuentas. No se diseñó como job concurrente entre réplicas. Retira las variables de aprovisionamiento tras crear la cuenta. No uses contraseñas de demo en producción.

Desde /admin se puede consultar los cuatro directorios (páginas de 30 registros con cursor), crear y editar otros administradores, confirmar cambios de estado y consultar o modificar la configuración global. El administrador no puede editar ni inactivar su propia cuenta. La cédula se normaliza a once dígitos y es única; no se verifica contra un registro civil externo. El formulario de edición exige una contraseña nueva y confirmación, según el documento funcional.

El ITBIS se inicializa en 18% como valor de aplicación configurable; se conserva en centésimas de punto porcentual (1800). Se acepta 0–100% con hasta dos decimales. Los pedidos deberán capturar el valor aplicable al momento de crearlos. No se muestran conteos de pedidos ficticios: estos se incorporarán con el módulo de pedidos y el dashboard de ADMIN-03. El mantenimiento de tipos de comercio permite crear, editar y eliminar tipos con iconos normalizados a WebP. El icono es obligatorio al crear y opcional al editar. El listado usa cursor por ID y conteos agrupados de comercios activos e inactivos. El borrado confirmado elimina físicamente el tipo, los usuarios de comercio asociados, sus categorías y productos en una transacción; sus sesiones dejan de autorizar peticiones. Los futuros módulos deberán ampliar esta cascada para cubrir sus dependencias.

## Infraestructura

- `src/config/`: validación de entorno con dotenv y Zod.
- `src/infrastructure/`: conexión MongoDB, sesiones persistentes y logging.
- `src/modules/`: MVC por funcionalidad; rutas, controladores, servicios y modelos según necesidad.
- `src/shared/`: manejo transversal de errores.
- `views/`: vistas hbs y layout común; Bootstrap, Lucide y Motion locales.

Las bases se seleccionan explícitamente por entorno: `appcenar_development`, `appcenar_qa` y `appcenar_production`. No se utiliza el nombre de base incluido en la URI. Las variables externas tienen precedencia sobre dotenv; QA lee primero .env.qa y luego .env.

El MongoDB de Compose no tiene autenticación y escucha solo en loopback: es exclusivamente para desarrollo local y CI. En producción se utilizará una conexión MongoDB autenticada con soporte de transacciones. Configura `TRUST_PROXY=true` solo detrás de un proxy de confianza (un salto); Railway necesitará esta opción para las cookies HTTPS.

- `GET /health/live`: proceso HTTP activo.
- `GET /health/ready`: disponibilidad de MongoDB; 503 si no responde.

Los logs no incluyen cuerpos, cookies, URL ni credenciales. La sesión utiliza una cookie HttpOnly, SameSite=Lax y Secure en producción.

## Alcance

Consulta [la matriz de requisitos](docs/requirements.md) y [el roadmap](docs/roadmap.md). AppCenar es la web SSR; ApiCenar tendrá su propio contrato REST/JWT. No es una dependencia de la web.

La implementación funcional y la auditoría QA están integradas. Consulta [el procedimiento de producción](docs/production.md) para desplegar la imagen y verificar infraestructura, correo y persistencia antes de la entrega.

## Catálogo del comercio

El perfil permite editar correo, teléfono, horario y logo opcional. Los productos guardan precios enteros en centavos (RD$ 0.01 a RD$ 9,999,999.99) e imágenes WebP. Las consultas y mutaciones se restringen al comercio autenticado. Eliminar una categoría elimina sus productos en la misma transacción, previa confirmación. Las escrituras de catálogo se coordinan con la eliminación del comercio mediante una revisión interna del usuario; los listados paginados excluyen imágenes binarias y resuelven conteos y nombres de categoría por lote. El módulo de pedidos deberá conservar los datos históricos de las líneas.

## Marketplace del cliente

Los tipos se leen de MongoDB. El listado de comercios activos muestra el total del tipo y la cantidad filtrada por nombre; la búsqueda literal está limitada a 160 caracteres y se pagina por ID. Las imágenes se sirven mediante rutas autenticadas de cliente, con proyecciones explícitas y comprobación de comercio activo. Los favoritos son idempotentes y tienen índice único por cliente y comercio; su creación y la cascada administrativa se coordinan mediante la revisión del comercio. El carrito y el checkout están disponibles desde el catálogo del cliente.

## Cuenta del cliente

El perfil permite cambiar nombre, apellido, teléfono y foto opcional, sin alterar credenciales. Las direcciones contienen nombre y descripción y se consultan y modifican por propietario. El borrado requiere confirmación y CSRF; los futuros pedidos conservarán una copia histórica de la dirección. Los favoritos se listan por propietario, sin imágenes binarias en la consulta; un comercio suspendido conserva su favorito y puede quitarse, pero no permite acceder al catálogo ni al logo. Al eliminar físicamente un comercio se mantiene la cascada ya implementada.

## Carrito y pedidos

El carrito persistente es único por cliente, admite un comercio y una unidad por producto (hasta 30 líneas para mantener acotado el documento histórico con imágenes). Para cambiar de comercio debe vaciarse explícitamente. El checkout recalcula precios e ITBIS, compara la cotización presentada y exige una dirección propia. Una transacción crea un pedido pendiente con snapshots de dirección, comercio, productos e importes y consume el carrito. El ID del carrito se convierte en ID del pedido para que un reenvío no duplique la operación. El borrado administrativo elimina carritos asociados, conserva pedidos completados y se rechaza si hay pedidos pendientes o en proceso. Los estados y el historial ya están disponibles; la asignación y finalización están disponibles.

## Consulta de pedidos

El cliente consulta sus pedidos y el comercio recibe los suyos desde Home, ordenados por fecha e ID descendentes. La paginación por cursor mantiene el orden ante fechas iguales. El comercio puede filtrar por estado y por fecha civil dominicana (UTC−04:00); la presentación usa America/Santo_Domingo. Los detalles y las imágenes provienen de snapshots del pedido, incluso si se eliminó el catálogo original. Las consultas están limitadas al propietario autenticado y no recuperan datos de dirección ni binarios en listados. Los estados persistidos son pending, in_progress y completed. Las transiciones se ejecutan mediante POST autenticado y CSRF.

## Delivery

El comercio asigna automáticamente un delivery activo sin pedidos en proceso, por ID ascendente. La disponibilidad se deriva del pedido, no de una bandera duplicada en el usuario. Un índice único parcial impide más de un pedido en proceso por delivery y las transacciones coordinan las escrituras con los cambios de estado de cuentas. Solo el delivery asignado puede completar el pedido; la dirección se proyecta exclusivamente en su detalle en proceso y no se entrega al navegador una vez completado. Se conserva el historial y se libera la disponibilidad al completar. No se puede inactivar un delivery ocupado ni un comercio con pedidos pendientes; se evita dejar pedidos sin posibilidad de avanzar. El perfil personal comparte validación, servicio y formulario con el cliente.

## Indicadores administrativos

El dashboard consulta cantidades reales de pedidos históricos, pedidos del día civil dominicano, productos actualmente registrados y cuentas activas e inactivas de cada rol operativo. Los directorios calculan los pedidos de clientes y comercios y exclusivamente los pedidos completados de delivery mediante una agregación acotada a los usuarios de la página. Los indicadores son consultas en vivo, sin contadores duplicados ni caché; pueden reflejar escrituras concurrentes entre consultas. Los pedidos históricos completados se conservan aunque se elimine un comercio.
