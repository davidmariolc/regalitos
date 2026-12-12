# Regalitos

Base de la [entrega 01](https://github.com/davidmariolc/regalitos/issues/2) del
[PRD de Regalitos](https://github.com/davidmariolc/regalitos/issues/1).
La demo permite agregar regalos a una lista de cumpleaños. El guardado simula
latencia y los cambios solo viven en la página actual. Al recargar o cambiar
de idioma se vuelve a la lista de ejemplo.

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
servicios externos. Guarda cualquier configuración privada futura en
`.env.local`, excluido de Git.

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
  Repite `pnpm build` tras modificar la aplicación.

## Organización

- `src/app` contiene las rutas del App Router, la composición de página y
  los estilos globales de Tailwind.
- `src/features/gifts` separa el formulario y la lista en `ui`, las reglas
  de Zod en `domain` y los datos de ejemplo en `data`.
- `src/shared/ui` contiene los componentes de shadcn/ui adaptados al proyecto.
  Los alias están en `components.json` y la utilidad de clases en `src/shared/lib`.
- `src/i18n` contiene los mensajes y la configuración de next-intl.
  `src/proxy.ts` resuelve las rutas de idioma.
- Las pruebas de componentes viven junto al código. Los recorridos de
  navegador están en `e2e`.

Consulta el [glosario](GLOSSARY.md) y las [decisiones de arquitectura](docs/adr/).
