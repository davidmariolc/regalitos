# GitHub Issues

Guarda las especificaciones y tareas como issues en `davidmariolc/regalitos`.
Usa `gh` desde la raíz. Antes de publicar por primera vez en cada sesión,
verifica el destino con `gh repo view --json nameWithOwner`. Si difiere,
confirma el destino con el usuario.

## Operaciones

- Publica con `gh issue create --title "..." --body-file -` y pasa el cuerpo por la entrada estándar.
- Lee con `gh issue view <n> --json number,title,body,labels,comments`.
- Lista con `gh issue list --state open` y filtra con `--label` cuando corresponda.
- Cambia etiquetas con `gh issue edit <n> --add-label "..." --remove-label "..."`.
- Comenta con `gh issue comment <n> --body "..."`. Explica el cierre antes de ejecutar `gh issue close <n>`.

## Relaciones

- Crea subtareas con `--parent <n>` o vincúlalas con `gh issue edit <padre> --add-sub-issue <hijo>`.
- Registra bloqueos con `--blocked-by <n>` al crear o `gh issue edit <hijo> --add-blocked-by <n>` al editar.
- Si GitHub no admite esas relaciones, usa `Part of #<padre>` o `Blocked by: #<n>` al inicio del cuerpo.
- Una tarea queda desbloqueada cuando se cierran todos sus bloqueadores.

## Pull requests

**PRs as a request surface: no.**

Los PR externos quedan fuera de triage. Si una referencia es ambigua,
prueba `gh pr view <n>` y después `gh issue view <n>`.

## Wayfinder

Usa un issue con `wayfinder:map` y subtareas con `wayfinder:<tipo>`
(`research`, `prototype`, `grilling` o `task`). Elige en orden del mapa
la primera subtarea abierta, sin responsable y sin bloqueos.
Asígnatela con `gh issue edit <n> --add-assignee @me` antes de empezar.
Al resolverla, comenta la respuesta, ciérrala y añade un resumen con enlace
en `## Decisions so far` del mapa.
