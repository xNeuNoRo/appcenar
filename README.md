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

Abre http://localhost:3000. La pantalla inicial es provisional hasta implementar autenticación. Desde ella se pueden abrir las cuatro referencias visuales de development/QA. Consulta [el sistema visual](docs/design.md).

| Comando | Función |
| --- | --- |
| npm run dev | Desarrollo con nodemon |
| npm run qa | Servidor QA (puerto 3001 según el ejemplo) |
| npm run debug | Desarrollo con inspector en 9229; adjuntar desde VS Code |
| npm run check | Formato, lint, comprobación JSDoc y tests unitarios/HTTP |
| npm run test:integration | Transacciones y sesiones contra MongoDB QA real |
| npm run test:e2e:install | Instalar Chromium de Playwright |
| npm run test:e2e | Pruebas de navegador en escritorio y móvil |
| npm start | Producción |

Los tests de integración y E2E necesitan MongoDB levantado. Para E2E, instala Chromium con npm run test:e2e:install; Playwright inicia un servidor QA propio en el puerto 3101. El servidor y las pruebas QA utilizan una base separada de development.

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

La aplicación aún está en construcción incremental; el deployment y la certificación académica se realizarán al completar los módulos.
