# Despliegue de AppCenar

Estado: preparación del repositorio; aprovisionamiento externo y certificación en vivo pendientes.
No registrar secretos, contraseñas de administrador ni URI autenticadas en Git.

## Topología

Un servicio web Railway (Dockerfile de la raíz, Node 24, usuario no root) y MongoDB autenticado con soporte de transacciones. Atlas replica set es una opción administrada. Mantener una sola réplica web mientras los límites por IP sean locales al proceso. Las imágenes WebP, sesiones y snapshots residen en MongoDB; no se necesita un volumen para la aplicación web. La base se selecciona como appcenar_production, independientemente de la URI.

## Aprovisionamiento

1. Crear una base de producción separada, replica set autenticado, TLS, usuario dedicado con readWrite sobre appcenar_production. Restringir la red al origen autorizado; con Atlas, configurar la IP de salida de Railway. No reutilizar Compose ni credenciales de QA. Elegir un plan con backups según el presupuesto y verificar una restauración aislada.
2. Crear servicio Railway desde xNeuNoRo/appcenar, rama main, directorio raíz. Railway detecta Dockerfile. Configurar healthcheck /health/ready y timeout 120 s, una réplica y dominio HTTPS. Mantener el despliegue automático desactivado hasta validar el primer release; posteriormente habilitar el requisito de CI exitoso antes de desplegar si está disponible en el proyecto. No sobreescribir CMD.
3. Inyectar variables en el servicio (no en el Docker build):
   
   | Variable | Valor |
   | --- | --- |
   | NODE_ENV | production |
   | PORT | asignado por Railway |
   | MONGODB_URI | conexión autenticada del replica set |
   | SESSION_SECRET | aleatorio, al menos 32 bytes; conservar entre releases |
   | APP_BASE_URL | origen HTTPS público sin ruta |
   | TRUST_PROXY | true (un salto de confianza) |
   | LOG_LEVEL | info |
   | MAIL_TRANSPORT | resend en Railway Hobby; smtp donde se permita SMTP |
   | RESEND_API_KEY | clave de envío de Resend; solo para transporte resend |
   | SMTP_HOST | servidor externo |
   | SMTP_PORT | 465 o 587 según proveedor |
   | SMTP_SECURE | true para 465, false para STARTTLS |
   | SMTP_USER | credencial SMTP |
   | SMTP_PASSWORD | secreto SMTP |
   | MAIL_FROM | dirección de correo del dominio verificado, sin nombre visible |

   Generar el secreto con `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.
4. Verificar el plan Railway: SMTP está limitado a Pro o superior. En Hobby utilizar MAIL_TRANSPORT=resend y RESEND_API_KEY. El transporte personalizado Nodemailer envía los mensajes de cuenta por HTTPS a Resend; SMTP sigue disponible para desarrollo y QA. No se requiere SDK adicional. Consultar https://docs.railway.com/networking/outbound-networking. Configurar dominio/remitente autorizado y TLS; no desactivar validación de certificados.
5. Aprovisionar el primer administrador una sola vez mediante `node scripts/bootstrap-admin.js` en el entorno seguro del servicio (shell privado o ejecución controlada con las variables normales y ADMIN_NAME, ADMIN_LAST_NAME, ADMIN_NATIONAL_ID, ADMIN_EMAIL, ADMIN_USERNAME y ADMIN_PASSWORD). Retirar las variables ADMIN_* después. No usar datos de demo ni ejecutar el bootstrap en cada arranque.
6. Desplegar el commit certificado. Verificar los endpoints /health/live y /health/ready, acceso HTTPS, cookies Secure/HttpOnly/SameSite=Lax, login de administrador y ausencia de /ui/client. Crear tipos de comercio desde administración.
7. Registrar una cuenta de prueba con buzón controlado, comprobar recepción de activación y recuperación, que los enlaces apunten al dominio HTTPS correcto y que los tokens sean de un solo uso. No confundir un healthcheck de MongoDB con una prueba de SMTP.
8. Comprobar persistencia de imágenes, sesión y pedidos tras reiniciar o redeployar el servicio con la misma base y secreto. Registrar SHA, URL pública, resultados y evidencia sin secretos. El rollback de la app no revierte datos; no eliminar la base ni cambiar el secreto durante un rollback.

## CI de imagen

El job de integración construye el Dockerfile y ejecuta el contenedor con sistema de archivos de solo lectura, usuario no root, configuración production y MongoDB replica set efímero de CI. Comprueba healthchecks, assets, cookies seguras detrás de proxy, ausencia de rutas de preview y conservación de la sesión/CSRF tras reiniciar. La clave ficticia de Resend de este smoke no verifica entrega real; esa evidencia pertenece a la infraestructura externa.

No se considera PROD-01 cerrada hasta verificar el despliegue real y sus dependencias. QA-02 añade smoke funcional de producción y preparación de defensa.
