# Tareas · add-email-templates

- [x] 1. Pruebas en rojo (subagente `test-writer`): plantilla de dominio, `notifyUser` y vista previa HTTP; evidencia en `docs/evidence/tdd-email-red.log`.
- [x] 2. Dominio: `email-template.ts` (HTML + texto, escape, tonos y botón por tipo).
- [x] 3. `notifyUser` usa la plantilla; `EmailMessage.html`; `Deps.appUrl` y `APP_URL`.
- [x] 4. Adaptadores: SMTP envía `html` + `text`; el log lo guarda; `GET /v1/dev/emails/{index}/html`. Evidencia verde en `docs/evidence/tdd-email-green.log`.
- [x] 5. OpenAPI 0.3.1 (etiqueta Dev).
- [x] 6. Guía de pruebas F10 con capturas de los correos renderizados; `docs/07`, `docs/16`, `docs/18`, `CHANGELOG.md`, `AGENTS.md`, `prompts.md`.
- [x] 7. Revisión del subagente `adversarial-reviewer` sin BLOCKER (2 MAJOR y 4 MINOR corregidos; ver `docs/reviews/2026-12-17-add-email-templates.md`).
