# Lanzamiento de Regalitos

La [Entrega 10](https://github.com/davidmariolc/regalitos/issues/11) verifica el
[PRD](https://github.com/davidmariolc/regalitos/issues/1). Usa el entorno Preview
para la aceptación y `main` para el despliegue de Production.

## Entornos y variables

Importa el repositorio en Vercel con el preset Next.js, la raíz en `./`, Node.js
24.x y `main` como rama de Production. Vercel crea vistas previas para las ramas
de los pull requests. Activa las variables de sistema para que el origen de
Preview pueda resolverse también en las funciones. Usa un proyecto de Supabase
por entorno alojado, con claves, usuarios y objetos de Storage distintos. Mantén
las credenciales de aplicación en el entorno correspondiente de Vercel, sin
prefijo `NEXT_PUBLIC_`. [Git en Vercel](https://vercel.com/docs/git) ·
[Variables de sistema](https://vercel.com/docs/environment-variables/system-environment-variables).

| Variables de la aplicación | Local y CI | Preview | Production |
| --- | --- | --- | --- |
| `SITE_URL` | Origen de Next.js en loopback | Origen HTTPS fijo de la rama de aceptación. Puede omitirse para usar `VERCEL_BRANCH_URL` o `VERCEL_URL`. | Origen HTTPS del dominio público |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` | Instancia local aislada en CI | Proyecto exclusivo de pruebas | Proyecto de producción |
| `RESERVATION_MAILPIT_URL` | Buzón local de pruebas | Vacío | Vacío |
| `RESEND_API_KEY`, `RESERVATION_EMAIL_FROM` | Vacío en CI | Clave y remitente de pruebas | Clave y remitente de producción |
| `RESERVATION_PREVIEW_INBOX` | Vacío | Buzón controlado por QA. El servidor dirige allí todos los envíos de Preview. | Vacío |
| `RESERVATION_MAIL_SECRET` | Secreto de prueba en el runner | Secreto exclusivo de Preview | Secreto exclusivo de Production |
| `POSTHOG_PROJECT_TOKEN`, `POSTHOG_HOST`, `ANALYTICS_CRON_SECRET`, `SENTRY_DSN` | Sin ingesta externa en CI | Proyectos de telemetría de pruebas, o ingesta desactivada | Proyectos y secreto de producción |

`SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` y
`SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET` corresponden a Supabase Auth local. En
los proyectos alojados se introducen en el proveedor Google de Supabase.
Consulta [el ejemplo de variables](../.env.example) y la
[configuración de proveedores](../supabase/README.md).

## Preparación por entorno

1. En Supabase identifica la referencia del proyecto y selecciona el entorno
   antes de ejecutar la CLI 3.6.0. Pasa esa referencia de forma explícita a
   `supabase migration list --remote=<referencia>` y a
   `supabase db push --dry-run --remote=<referencia>`. Aplica primero en
   Preview con `supabase db push --remote=<referencia>`. Verifica el historial, el bucket
   privado `gift-images`, Realtime y los trabajos de Cron. Antes de aplicar
   las mismas migraciones en Production, registra la referencia de la copia
   de seguridad y la revisión aprobada.
   [Migraciones en Supabase](https://supabase.com/docs/guides/deployment/database-migrations).
2. Usa un cliente OAuth de Google con cuentas de prueba en Preview y otro en
   Production. Registra el callback de cada proyecto Supabase en Google.
   En Supabase autoriza las rutas `/es/auth/callback` y `/en/auth/callback`
   del origen exacto de su despliegue. Mantén deshabilitados los proveedores
   de correo, SMS y acceso anónimo en los entornos alojados. Los invitados
   consultan y reservan por enlace privado sin iniciar sesión.
3. Configura el dominio remitente de cada entorno en Resend y desactiva el
   seguimiento de clics y aperturas. En Vault, configura
   `reservation_mail_url` y `reservation_mail_secret` para el endpoint
   `/api/reservation-mail` del mismo entorno. Haz lo mismo con
   `analytics_url` y `analytics_cron_secret` si habilitas PostHog. En Preview
   apunta Cron a una sola rama de aceptación estable. Cuando la protección de
   Vercel impida que Cron llegue a esa rama, configura el acceso de automatización
   solo para el entorno de pruebas y protege su secreto en Vault.
   [Protección para automatización](https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation).
4. En Vercel registra las variables de la tabla antes de redesplegar. Comprueba
   desde el panel que `SUPABASE_URL` apunta a referencias distintas y que la
   cuenta, la lista y la imagen de QA solo aparecen en el proyecto de pruebas.
   Conserva un enlace a CI y al despliegue comprobado. Usa los checks de GitHub
   como condición para integrar los cambios en `main`.

## Aceptación y comprobaciones posteriores

- En la vista previa abre el origen autorizado con una cuenta Google de pruebas.
  En español e inglés, en móvil y escritorio, crea la lista de cumpleaños de
  Ana en «Para mí», añade el último ejemplar de un libro y compártela. Desde
  una sesión sin cuenta, Luis aparta el ejemplar y abre el correo del buzón de
  QA. Un segundo invitado ve que está reservado. Luis confirma y marca el
  libro como comprado. Ana solo ve el contenido de su lista. Repite en «Para
  otra persona» y comprueba que aparecen el nombre, el regalo y la cantidad.
- Prueba con otro regalo de tres unidades, registra una compra parcial y
  comprueba el recuento actualizado desde otra sesión. Deshaz la compra,
  revoca el enlace privado y cancela desde el enlace personal. El enlace
  privado anterior y las URLs de sus imágenes deben responder con 404.
- Sube un archivo JPEG, PNG o WebP cercano a 5 MB como imagen de regalo y
  como portada. El navegador recodifica archivos de más de 4 MB antes de
  enviarlos. Comprueba que el archivo guardado se sirve como WebP tanto al
  creador como al invitado con el enlace privado vigente.
- Comprueba los dos locales, los enlaces de OAuth, el estado de Cron y el
  buzón de QA. Registra por entorno el commit, URL, dispositivo, idioma,
  modalidad, resultado y bloqueo. Comprueba que la telemetría de prueba no
  contiene nombres, correos, enlaces privados o personales ni contenido
  de regalos. Registra metadatos del resultado sin copiar los enlaces de
  usuarios ni credenciales.
- Tras publicar en Production, verifica el dominio canónico y que los dos
  locales abren. Confirma los callbacks de Google y el estado de Storage,
  Realtime y Cron. Revisa los indicadores de error y la entrega de un
  evento de control sin usar datos ni destinatarios reales en las pruebas.

La comprobación automatizada `pnpm test:integration` crea una instancia local
desechable con migraciones reales y Mailpit. Prueba ocho combinaciones de
idioma, modalidad y dispositivo. Comprueba también el acceso a PostgREST,
Storage y Realtime, y la entrega de recuperación y recordatorios mediante
el endpoint de Cron. pgTAP verifica RLS, vencimiento, elegibilidad de
recordatorios, lista cerrada, archivado, duplicación y eliminación de cuenta.
Comprueba los cupos de ocho reservas provisionales por correo y lista en 15
minutos y de 60 solicitudes por lista en cinco minutos. Las reservas y las
recuperaciones tienen cupos por lista independientes. Vitest comprueba la
validación de imágenes y destinos y el contenido de la telemetría. Los
resultados de GitHub Actions y el enlace de aceptación alojada se registran
en el [issue #11](https://github.com/davidmariolc/regalitos/issues/11).

## Reversión

Si falla Production, apunta el dominio a la última versión válida con
Instant Rollback de Vercel. Repite las comprobaciones del dominio, Auth,
Storage y las rutas de Cron usando esa versión. Revisa las variables que
traía ese despliegue antes de reactivar la asignación automática.
[Instant Rollback en Vercel](https://vercel.com/docs/instant-rollback).

La reversión de Vercel cambia la aplicación servida. Las migraciones
aplicadas requieren un cambio de base compatible o una restauración
coordinada. Si una migración falla, detén el lanzamiento, conserva el
estado de la base y evalúa los datos escritos desde la copia antes de
restaurar. Verifica también la configuración de Vault y los trabajos de
Cron. Registra ambas recuperaciones en el issue de lanzamiento.
