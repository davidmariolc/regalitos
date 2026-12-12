# Desplegar Regalitos como un monolito modular con Next.js y Supabase

Para mantener en un solo proyecto la interfaz, la lógica del servidor y las vistas previas al compartir una lista, usaremos Next.js con App Router y TypeScript en Vercel. Organizaremos el código por funcionalidad, separando las reglas de negocio de la interfaz y del acceso a datos.

## Consecuencias

Supabase centralizará PostgreSQL, el inicio de sesión con Google, el almacenamiento de imágenes, las actualizaciones en tiempo real y la programación de recordatorios. Esto reduce los servicios que debemos operar por separado, aunque migrar de proveedor exigiría adaptar también esas integraciones.
