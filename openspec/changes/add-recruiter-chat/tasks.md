# Tareas · add-recruiter-chat

## API (`apps/api`)
- [x] 1. Pruebas en rojo (subagente `test-writer`): dominio del chat y rutas HTTP; evidencia en `docs/evidence/tdd-chat-red.log`.
- [x] 2. Dominio: `chat.ts`, `chat-bot.ts`, `attachment.ts`.
- [x] 3. Puerto `ChatRepo` y adaptadores en memoria y PostgreSQL.
- [x] 4. Migración expand-only `0005_recruiter_chat.sql`.
- [x] 5. Casos de uso y rutas `/v1/chat/**`; evidencia verde en `docs/evidence/tdd-chat-green.log`.
- [x] 6. OpenAPI 0.3.0.

## Web (`apps/web`)
- [x] 7. Tipos y cliente API del chat.
- [x] 8. `ChatWidget` (botón flotante, burbuja, lista, conversación, marca de agua `#Reclutador`, adjuntos y contacto).
- [x] 9. Sonidos de notificación y de mensaje (`chat-sounds.ts`) con silencio recordado.
- [x] 10. Botón «Preguntar sobre esta vacante» en el detalle; textos ES/EN.
- [x] 11. Pruebas de componentes y de `soundFor`.

## Documentación
- [x] 12. `prompts.md` (C20), `docs/02`, `docs/06`, `docs/07`, `docs/08`, `docs/16`, `docs/17` (con capturas), `AGENTS.md`, `CHANGELOG.md`.
- [x] 13. Revisión del subagente `adversarial-reviewer` sin BLOCKER (3 MAJOR corregidos; ver `docs/reviews/2026-12-17-recruiter-chat.md`).
