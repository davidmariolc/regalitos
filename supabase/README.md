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
   servidor para eliminar la cuenta verificada. No uses el prefijo
   `NEXT_PUBLIC_` para secretos.
5. Abre «Mi cuenta», cancela el consentimiento y vuelve a entrar con Google.
   Comprueba el correo, cambia de idioma y cierra la sesión. Con una cuenta
   de prueba, vuelve a entrar, cancela el borrado y después confírmalo.
   Verifica en Auth que desapareció solo esa cuenta.

Auth conserva el correo y el perfil. La tabla `accounts` solo contiene el
identificador y la fecha de alta. Al confirmar la eliminación se cierran
las sesiones, se borra el usuario en Auth y la clave foránea elimina su
cuenta y sus listas. Cuando se añadan reservas habrá que integrar los avisos
a invitados antes de perder los destinatarios.

## Listas de regalos

Aplica la migración de `gift_lists` antes de usar «Mis listas». Solo el
creador tiene acceso a sus filas con su sesión de Google. Archivar conserva
el estado anterior en `archived_from`. Al restaurar una lista que estaba
activa se vuelve a comprobar el límite de 20 por creador.

La primera acción de compartir fija `mode_locked` de forma irreversible.
Al incorporar el enlace privado, conserva este bloqueo incluso si el enlace
se desactiva o sustituye. Este indicador no cuenta visitas de invitados ni
determina la métrica de listas compartidas.
