# AppCenar

Aplicación web para gestionar pedidos a comercios y su entrega, desarrollada como proyecto final de Programación Web del ITLA.

**Autor:** Ángel González.

## Estado

Proyecto en construcción incremental. La rama principal contiene únicamente cambios integrados; no se considera una entrega académica certificada hasta completar la matriz de requisitos, las pruebas y el despliegue.

## Alcance

- Cliente: catálogo por tipo de comercio, búsqueda, favoritos, carrito de una unidad por producto, direcciones, pedidos y perfil.
- Comercio: perfil, categorías, productos, pedidos y asignación automática de repartidores.
- Delivery: pedidos asignados, finalización y perfil.
- Administración: indicadores, usuarios, administradores, tipos de comercio y configuración de ITBIS.
- Acceso: sesiones, roles, registro inactivo, activación y recuperación por correo.

## Arquitectura prevista

Monolito modular MVC con Node.js, Express, JavaScript y JSDoc, Mongoose/MongoDB, hbs y Bootstrap. Controladores estáticos, servicios en clases cuando corresponda, routers declarativos y validaciones express-validator. Sin SPA, microservicios ni repositorios genéricos sobre Mongoose.

ApiCenar tendrá su propia etapa y contrato REST/JWT; no es una dependencia de esta web.

## Desarrollo

Se incorporarán dependencias y comandos ejecutables en los siguientes incrementos. No publicar archivos .env, credenciales, bases de datos ni material académico de terceros en el repositorio público.

Consulta [el roadmap](docs/roadmap.md) y [la dirección de diseño](docs/design.md) cuando estén incorporados.
