# Cuentas y listas de Regalitos

Usa Docker y la CLI de Supabase 3.6.0. Para probar la migración en una base
local nueva y verificar el aislamiento de dos cuentas con pgTAP, ejecuta
desde la raíz del repositorio los mismos comandos que en CI.

```sh
npx --yes supabase@3.6.0 db start
npx --yes supabase@3.6.0 test db
npx --yes supabase@3.6.0 stop
```

Si ya tienes la base local, aplica primero las migraciones pendientes con
`npx --yes supabase@3.6.0 migration up`.

## Acceso con Google

1. Crea un cliente OAuth web en Google. Autoriza la URL de retorno de
   Supabase Auth (`http://127.0.0.1:54321/auth/v1/callback` en local o la URL
   indicada por el proveedor Google del proyecto alojado).
2. En local, pon las dos variables `SUPABASE_AUTH_EXTERNAL_GOOGLE_*` del
   [ejemplo](../.env.example) en `.env` y arranca
   `npx --yes supabase@3.6.0 start`. Para un proyecto alojado aplica
   las migraciones, activa solo Google en Auth y desactiva correo, teléfono
   y acceso anónimo. Configura allí el identificador y secreto OAuth.
3. En Auth, configura la URL del sitio y autoriza los retornos exactos
   `/es/auth/callback` y `/en/auth/callback` bajo ese origen. En local se
   definen en [config.jsonc](config.jsonc).
4. Pon las cuatro variables de Next.js del ejemplo en `.env.local` o en el
   entorno del servidor. Usa el mismo origen en `SITE_URL` y en el navegador,
   con HTTPS en producción. La clave secreta de Supabase se usa solo en el
   servidor para eliminar cuentas verificadas, duplicar listas, gestionar
   archivos de regalos y portadas y procesar el buzón de salida de reservas. Mantén los secretos sin el prefijo
   `NEXT_PUBLIC_`.
5. Abre «Mi cuenta», cancela el consentimiento y vuelve a entrar con Google.
   Comprueba el correo, cambia de idioma y cierra la sesión. Con una cuenta
   de prueba, vuelve a entrar, cancela el borrado y después confírmalo.
   Verifica en Auth que desapareció solo esa cuenta.

Auth conserva el correo y el perfil. La tabla `accounts` solo contiene el
identificador y la fecha de alta. Al confirmar la eliminación se cierran
las sesiones, se borra el usuario en Auth y la clave foránea elimina su
cuenta y sus listas. El buzón de salida conserva los datos necesarios para
avisar a los invitados con reservas confirmadas al eliminar sus listas.

## Listas de regalos

Aplica la migración de `gift_lists` antes de usar «Mis listas». Solo el
creador tiene acceso a sus filas con su sesión de Google. Archivar conserva
el estado anterior en `archived_from`. Al restaurar una lista que estaba
activa se vuelve a comprobar el límite de 20 por creador.

Generar el enlace privado fija `mode_locked` de forma irreversible. Las consultas
de invitados validan el token vigente y el estado activo o cerrado antes de
devolver la galería, los metadatos o las imágenes. «Listas guardadas» conserva
el token con el que cada invitado guardó la lista y consulta su vigencia al cargar.
Los permisos de las reservas y los enlaces personales se gestionan de forma
independiente. La primera visita registrada desde la galería se guarda por lista
en `private.gift_list_first_visits` y se conserva al sustituir el token.

## Regalos e imágenes

Aplica la migración de `gifts` y activa Storage para usar imágenes. El
bucket privado `gift-images` almacena archivos WebP bajo la ruta
`<lista>/<imagen>.webp`. El servidor decodifica JPEG, PNG y WebP de hasta
5 MB y 40 megapíxeles y reduce el lado mayor a 1200 píxeles. El creador
obtiene enlaces firmados durante una hora con su propia sesión. Las
políticas de acceso consultan la lista y el regalo correspondientes. Las
portadas tienen el mismo límite y se almacenan como
`<lista>/cover/<imagen>.webp`. El servidor verifica el acceso a la lista
y la portada vigente en cada solicitud.

Para probar la subida en local, usa `npx --yes supabase@3.6.0 start` con
`storage-api` incluido. Si la instancia ya está en marcha sin Storage,
detén el proyecto con `npx --yes supabase@3.6.0 stop` para conservar sus datos
y vuelve a arrancarlo con Storage.

La importación admite HTTP y HTTPS en los puertos predeterminados y solo
conecta a direcciones IPv4 públicas. Comprueba cada destino, incluso para
imágenes y redirecciones (hasta tres por descarga). El plazo total es de
seis segundos y se lee hasta 1 MB de HTML. Si no se pueden obtener los
datos de la tienda, el creador puede completar el formulario manualmente.

## Reservas y buzón local

Aplica la migración de reservas y arranca Supabase con Realtime y Mailpit.
Para probar el correo con el buzón local, configura
`RESERVATION_MAILPIT_URL=http://127.0.0.1:54324` en `.env.local` junto con
`SITE_URL` y las claves de la instancia local. Abre el buzón en esa misma
URL. El adaptador de prueba solo acepta una dirección HTTP en `127.0.0.1`.

1. Comparte una lista activa con un regalo de una unidad, abre el enlace
   privado en dos sesiones de invitado y envía ambos formularios. Una sesión
   obtiene el apartado y la otra recibe un aviso.
2. En Mailpit, abre el correo de verificación y confirma la reserva. Repite
   la confirmación y verifica que las unidades reservadas no cambian. Usa
   el segundo correo para abrir la gestión de la reserva.
3. En otro regalo con cinco unidades, reserva y confirma las cinco. Marca
   tres como compradas y verifica desde la galería que quedan dos disponibles
   y tres compradas. Deshacer la compra devuelve las tres unidades a
   «Reservado». Archiva la lista o revoca el enlace privado y comprueba que
   el enlace personal sigue funcionando.

Los recuentos se consultan de nuevo al recibir una señal privada de Realtime
o al vencer el próximo apartado. El enlace privado autoriza la consulta de
la galería y el enlace personal solo autoriza acciones sobre una reserva.
Los eventos y sus destinatarios quedan en el esquema `private`.

### Resend y Supabase Cron

1. Verifica el dominio remitente en Resend y desactiva el seguimiento de
   clics y aperturas. Configura `RESEND_API_KEY`, un remitente de ese dominio
   en `RESERVATION_EMAIL_FROM` y el origen HTTPS de Regalitos en `SITE_URL`.
2. Genera un secreto aleatorio para `RESERVATION_MAIL_SECRET` en Next.js.
   En Supabase Vault crea `reservation_mail_secret` con el mismo valor y
   `reservation_mail_url` con la URL completa de `/api/reservation-mail`.
   En Docker Desktop, la URL local puede usar
   `http://host.docker.internal:3000/api/reservation-mail` si Next.js
   escucha en ese puerto. En local puedes usar Mailpit sin configurar Resend.
3. Aplica las migraciones. El trabajo `regalitos-reservation-mail` verifica
   cada minuto qué reservas cumplen siete días y llama al servidor para
   procesar correos pendientes. Repite la solicitud de recuperación desde
   una lista con un correo con reservas y otro sin ellas. La respuesta
   visible coincide y solo el primero recibe enlaces. Comprueba ambos
   idiomas desde el buzón.

Los recordatorios quedan suspendidos mientras una lista está archivada y
pueden enviarse al restaurarla si la compra sigue pendiente. Los reintentos
usan una clave estable durante una ventana de 23 horas desde el primer
intento, dentro de la garantía de idempotencia de Resend. Los códigos de
los correos nuevos viajan en el fragmento del enlace y se envían al servidor
en el cuerpo de una solicitud. Si se habilita telemetría, excluye los
fragmentos, los cuerpos de estas solicitudes y el contenido del correo.

## Telemetría

Configura `POSTHOG_PROJECT_TOKEN` con el token de proyecto y `POSTHOG_HOST`
con su región de ingesta. Genera un secreto aleatorio para
`ANALYTICS_CRON_SECRET` en Next.js. En Supabase Vault guarda el mismo valor
como `analytics_cron_secret` y el destino completo de `/api/analytics` como
`analytics_url`. Aplica las migraciones. El trabajo `regalitos-analytics`
procesa los eventos pendientes cada minuto y conserva sus identificadores
cuando necesita reintentar. Configura `SENTRY_DSN` para recibir excepciones
del servidor agrupadas por área y tipo.

PostHog recibe eventos de registro, creación de listas, alta de regalos,
primera visita, primera confirmación por lista, confirmaciones y compras.
Los eventos de lista incluyen una clave opaca para relacionar sus hitos.
La migración incorpora los hitos previos con la fecha de inicio de la analítica.
PostgreSQL conserva las fechas originales.
Sentry recibe campos fijos. Las dos integraciones se ejecutan en el servidor
con captura automática, perfiles de visitantes y trazas desactivados.

En PostHog, crea un insight de SQL con esta consulta. Cada lista visitada
cuenta una vez, incluso si se sustituye su enlace o recibe varias reservas.
Un porcentaje vacío indica que aún no hay listas compartidas.

```sql
SELECT
  countIf(shared) AS shared_lists,
  countIf(shared AND confirmed) AS converted_lists,
  100.0 * countIf(shared AND confirmed) / nullIf(countIf(shared), 0) AS percentage
FROM (
  SELECT
    properties.list_key AS list_key,
    countIf(event = 'list_shared') > 0 AS shared,
    countIf(event = 'list_first_reservation_confirmed') > 0 AS confirmed
  FROM events
  WHERE event IN ('list_shared', 'list_first_reservation_confirmed')
    AND properties.list_key IS NOT NULL
  GROUP BY list_key
)
```

La vista privada `private.shared_list_conversion` comprueba el mismo cálculo
en PostgreSQL para las listas que siguen en la base, independientemente de
la entrega de eventos a PostHog.
