# Regalitos

[PRD de Regalitos](https://github.com/davidmariolc/regalitos/issues/1) ·
[Guía de lanzamiento](docs/lanzamiento.md).
Los invitados pueden usar la lista de ejemplo sin cuenta. La demo simula
el guardado y conserva los regalos en la pestaña al cambiar de idioma.
«Mi cuenta» permite iniciar sesión con Google, cerrarla y eliminar la cuenta.

Desde «Mi cuenta» abre «Mis listas» (`/es/lists` o `/en/lists`). Al crear una
lista se guarda un borrador en Supabase. La pestaña conserva los cambios
pendientes durante una recarga. Puedes elegir una portada ilustrada, pasar
por «Regalos» y activar la lista desde «Vista previa». Generar un enlace
privado fija la modalidad. Desde allí puedes copiar el enlace, compartirlo
con un mensaje por WhatsApp o descargar un QR. Los invitados pueden abrirlo
sin cuenta y filtrar por disponibilidad, presupuesto, moneda y prioridad.
Al desactivar el enlace o generar otro, la lista se conserva y el acceso
anterior deja de funcionar.

Los invitados pueden apartar unidades durante 15 minutos y confirmar su
reserva por correo. El enlace personal permite cancelarla, marcar una
compra parcial o completa y deshacerla. Los recuentos de la galería se
actualizan en tiempo real. El creador ve los nombres de quienes confirmaron
solo en «Para otra persona». Para probar el correo, sigue la
[guía del buzón local](supabase/README.md#reservas-y-buzón-local).

En «Regalos» puedes añadir hasta 100 regalos, editarlos y eliminarlos.
Escribe el nombre o pega un enlace de compra y pulsa «Importar». Revisa
los datos sugeridos, completa lo que falte y pulsa «Guardar regalo».
Solo se guarda al confirmar. La vista previa muestra los regalos con su
cantidad deseada sin revelar información de reservas.

## Desarrollo local

Usa Node.js 24 (24.15 o posterior) y pnpm 12.21.0. Si usas nvm, ejecuta
`nvm install` en la raíz para seleccionar la versión de `.nvmrc`.
Con Corepack de Node 24 puedes activar la versión fijada en `package.json`.

```sh
corepack enable pnpm
pnpm install --frozen-lockfile
pnpm dev
```

Abre [localhost:3000](http://localhost:3000). La raíz detecta el idioma del
navegador. También puedes abrir `/es` o `/en` y usar el enlace de idioma.
La preferencia se guarda en una cookie.

La demo usa una fuente local y no requiere cuentas, variables de entorno ni
servicios externos. Para activar las cuentas sigue la
[guía de Supabase y Google](supabase/README.md).

## Validación

Ejecuta en la raíz los mismos pasos que en GitHub Actions para cada push y PR.

```sh
pnpm check
pnpm typecheck
pnpm test
pnpm build
pnpm exec playwright install --only-shell chromium
pnpm test:e2e
```

- `pnpm check` revisa formato y reglas de Biome con Ultracite. Usa `pnpm fix`
  para aplicar las correcciones automáticas y revisa los cambios.
- `pnpm typecheck` comprueba TypeScript sin emitir archivos.
- `pnpm test` ejecuta Vitest y Testing Library. Para aislar el formulario,
  usa `pnpm test src/features/gifts/ui/gift-form.test.tsx`.
- `pnpm build` compila Next.js con Webpack. `pnpm start` sirve esa compilación.
- Playwright necesita Chromium. En Linux puedes añadir `--with-deps` al
  comando de instalación como hace CI. `pnpm test:e2e` arranca y detiene la
  compilación de producción en `127.0.0.1:3100` y prueba escritorio y móvil.
  Repite `pnpm build` tras modificar la aplicación. Las pruebas usan el SDK
  real y un servidor HTTP de prueba en el puerto 3101 que simula Supabase
  Auth, el consentimiento de Google y la API de listas sin credenciales reales.
- `pnpm test:integration` ejecuta pgTAP y Playwright contra Supabase y Mailpit
  en Docker. Ejecuta antes `pnpm build` e instala Chromium. El comando crea y
  elimina su propio proyecto de prueba en los puertos 55321, 55322 y 55324.
  El trabajo `accounts` de CI ejecuta este recorrido con cuentas ficticias.

## Organización

- `src/app` contiene las rutas del App Router, la composición de página y
  los estilos globales de Tailwind.
- `src/features/account` contiene las acciones del servidor, el acceso a
  Supabase y la interfaz de cuenta.
- `src/features/lists` contiene el panel, el editor con guardado automático
  y las acciones de listas. Las reglas de acceso, la modalidad fija y el
  límite de activas también se aplican en PostgreSQL.
- `src/features/gifts` separa el formulario y la lista en `ui`, las reglas
  de Zod en `domain` y los datos de ejemplo en `data`.
- `src/features/reservations` contiene el formulario, la confirmación,
  la gestión con enlace personal y el adaptador del buzón de prueba.
- `src/shared/ui` contiene los componentes de shadcn/ui adaptados al proyecto.
  Los alias están en `components.json` y la utilidad de clases en `src/shared/lib`.
- `src/i18n` contiene los mensajes y la configuración de next-intl.
  `src/proxy.ts` resuelve las rutas de idioma.
- Las pruebas de componentes viven junto al código. Los recorridos de
  navegador están en `e2e`.

Consulta el [glosario](GLOSSARY.md) y las [decisiones de arquitectura](docs/adr/).
