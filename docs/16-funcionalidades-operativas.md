# 16 · Funcionalidades operativas

Funcionalidades **implementadas en código** en el núcleo MVP (monolito modular en `apps/`, [ADR-0001](adr/0001-monolito-modular-mvp.md)).
Cada fila indica dónde vive en la API, en la web y qué pruebas la cubren. Lo que no aparece aquí es diseño o visión v2
(ver [15 · Roadmap](15-roadmap.md)).

> 🎬 **Video de las funcionalidades en operación** (2:07, narrado en español): [https://youtu.be/pIx8DdTN6Ng](https://youtu.be/pIx8DdTN6Ng).
> Muestra los flujos del empleador (registro, publicar vacante, chat y cambio de estatus) y del candidato (registro,
> CV y skills, match explicable, postulación, chat con `#Reclutador` y notificación). Se regenera con
> `node tests/e2e/record-demo.mjs` y la guía paso a paso está en [17 · Guía de pruebas](17-guia-de-pruebas.md).

**Convenciones de pruebas:** `unit` = `apps/api/test/unit` · `http` = `apps/api/test/http` (Fastify `app.inject`) ·
`web` = pruebas de páginas y componentes en `apps/web/src` · `UC-xx` = funcionales en vivo (`tests/functional`) ·
`E2E-xx` = Playwright (`tests/e2e`).

---

## 1. Cuentas y acceso (`modules/identity`)

| # | Funcionalidad | API | Web | Pruebas |
|---|---|---|---|---|
| 1.1 | Registro de candidato | `POST /v1/auth/register/candidate` | `/registro/candidato` | http, web, UC-11, E2E-13 |
| 1.2 | Registro de empleador (crea su organización y queda como `employer_admin`) | `POST /v1/auth/register/employer` | `/registro/empleador` | http, web, UC-11, E2E-12 |
| 1.3 | Login con correo y contraseña (scrypt), separado por tipo de cuenta | `POST /v1/auth/login` | `/login` (pestañas Candidato / Empleador) | unit (`password`), http, UC-11, E2E-11 |
| 1.4 | Login de demo sin contraseña (solo con `DEMO_AUTH=true`) | `POST /v1/auth/demo-login` | `/login?demo=1` | http, UC-01, E2E-11 |
| 1.5 | Sesión JWT, usuario actual y rutas protegidas por rol | `GET /v1/me` | `RequireRole` en `/c/*` y `/e/*` | web (`jobs-and-guards`), E2E-05 |
| 1.6 | Redirección segura tras login (`?next=`, sin redirecciones abiertas) | — | `LoginPage`, `RegisterPages` | E2E-22 |

## 2. Vacantes (`modules/jobs`)

| # | Funcionalidad | API | Web | Pruebas |
|---|---|---|---|---|
| 2.1 | Catálogo público con búsqueda, filtros facetados (modalidad, seniority, país, salario mínimo, skills, urgentes), conteos, orden y paginación | `GET /v1/jobs` | `/jobs` (estado en la URL) | unit (`job-search`), UC-02, E2E-03, E2E-06 |
| 2.2 | Detalle de vacante con descripción estructurada | `GET /v1/jobs/:jobId` | `/jobs/:jobId` (`JobDescription`) | web (`JobDescription`), E2E-02 |
| 2.3 | Taxonomía de skills (técnicas y soft skills) | `GET /v1/skills` | formularios de perfil y vacante | UC-02 |
| 2.4 | Crear vacante (borrador o publicada, pago simulado) | `POST /v1/employer/jobs` | `/e/vacantes/nueva` | http, web, UC-13, E2E-12 |
| 2.5 | Editar vacante | `GET`/`PUT /v1/employer/jobs/:jobId` | `/e/vacantes/:jobId/editar` | http, UC-13 |
| 2.6 | Publicar vacante | `POST /v1/employer/jobs/:jobId/publish` | `/e/vacantes` | http, UC-13, E2E-12 |
| 2.7 | Cerrar vacante (soft delete: `status=closed`, `closed_at`) y notificar a postulantes | `POST /v1/employer/jobs/:jobId/close` | `/e/vacantes` | http, UC-15, E2E-15 |
| 2.8 | Listado de vacantes propias con posiciones cubiertas y postulantes | `GET /v1/employer/jobs` | `/e/vacantes` | http, web |
| 2.9 | Importación 1..N en CSV (plantilla), JSON (`CanonicalJob`) y PDF, con reporte por fila y upsert por `externalId` | `POST /v1/employer/jobs/imports` | `/e/importar` | unit (`job-import`), http, UC-16, E2E-16 |
| 2.10 | Salarios en USD mensuales (otras monedas rechazadas con 422 por fila) | `GET /v1/jobs`, importación | formato `US$5,500` | unit, http |
| 2.11 | Vacantes urgentes 🔥 (campo `urgent`, marca animada) | `GET /v1/jobs?urgent=true` | lista, detalle, landing, gestión | unit (`job-search`), E2E-06 |

## 3. Candidato y CV (`modules/candidates`)

| # | Funcionalidad | API | Web | Pruebas |
|---|---|---|---|---|
| 3.1 | Perfil propio (sin datos sensibles) y actualización de datos | `GET`/`PUT /v1/candidates/me` | `/c/profile` | http, web, UC-04, UC-12 |
| 3.2 | CV como texto: la IA (mock) propone skills **sin confirmar** | `POST /v1/candidates/me/resume` | `/c/profile` (✦ skills propuestas) | unit (`extractor-and-embedding`), http, UC-05 |
| 3.3 | CV como archivo (PDF validado por magic bytes, TXT, MD) | `POST /v1/candidates/me/resume/file` | `/c/profile` | http, UC-12, E2E-13 |
| 3.4 | Extractor por taxonomía: alias, límites de palabra (Java ≠ JavaScript), nivel por contexto, evidencia y resistencia a prompt injection | — (dominio) | — | unit (`extractor-and-embedding`) |
| 3.5 | Confirmar, ajustar nivel, desmarcar o agregar skills técnicas y soft skills; recalcula el embedding e invalida la caché del match | `PUT /v1/candidates/me/skills` | `/c/profile` (soft skills en verde) | http, web, UC-06 |
| 3.6 | Vacantes aplicadas con marcas «Seleccionado» y «Vacante cerrada» | `GET /v1/bff/candidate/dashboard` | `/c/profile`, `ApplicationMarks` | E2E-14, E2E-15 |

## 4. Match explicable (`modules/matching`)

| # | Funcionalidad | API | Web | Pruebas |
|---|---|---|---|---|
| 4.1 | Score híbrido determinista (cobertura, similitud, seniority, preferencias; penalización por must-have faltante) | `GET /v1/jobs/:jobId/match` | `MatchScoreRing` | unit (`match-formula`), UC-03 |
| 4.2 | Solo cuentan las skills `confirmed`; los atributos protegidos se ignoran | — (dominio) | — | unit (`match-formula`) |
| 4.3 | Radar vacante vs. candidato (máximo 8 ejes, «Otros»), fortalezas, brechas y explicación | `GET /v1/jobs/:jobId/match` | `SkillRadarChart` (tabla alternativa `sr-only`) | unit, web (`SkillRadarChart`), E2E-02 |
| 4.4 | Dos radares en el detalle: skills técnicas y soft skills | — | `SkillComparisonRadars`, `RadarSvg` | web (`SkillComparisonRadars`) |
| 4.5 | Caché del match con ETag/304 e invalidación al confirmar skills | `GET /v1/jobs/:jobId/match` | — | http, UC-06 |
| 4.6 | Embeddings de 1024 dimensiones deterministas (hashing) | — (dominio) | — | unit (`extractor-and-embedding`) |

## 5. Postulaciones (`modules/applications`)

| # | Funcionalidad | API | Web | Pruebas |
|---|---|---|---|---|
| 5.1 | Postular (único por vacante y candidato; 409 si se duplica; contador de postulantes) | `POST /v1/jobs/:jobId/applications` | `/jobs/:jobId` | http, UC-07, E2E-04, E2E-22 |
| 5.2 | Máquina de estados: avances válidos, sin saltar etapas, terminales sin salida, solo humanos a `rejected`/`hired` | `PATCH /v1/applications/:id/status` | `/e/jobs/:jobId` (solo transiciones válidas) | unit (`application-status`), UC-08 |
| 5.3 | Concurrencia optimista: If-Match obligatorio (428), versión vieja (412), transición inválida (409 con from/to) | `PATCH /v1/applications/:id/status` | mensaje claro ante 412 | http, UC-08 |
| 5.4 | Retiro por la candidata (queda terminal) | `POST /v1/applications/:id/withdraw` | `/c/dashboard` | http, UC-09 |
| 5.5 | Stepper de la postulación (done / current / upcoming / stopped / terminal) | `GET /v1/bff/candidate/dashboard` | `ApplicationStepper` en `/c/dashboard` | unit (`stepper`), web, UC-07, E2E-01 |
| 5.6 | Candidatos de una vacante ordenados por match; aislamiento entre organizaciones (404) | `GET /v1/jobs/:jobId/applications` | `/e/jobs/:jobId` | http, UC-08 |
| 5.7 | `hired` incrementa las posiciones cubiertas | `PATCH /v1/applications/:id/status` | `/e/vacantes` | http |

## 6. Dashboards

| # | Funcionalidad | API | Web | Pruebas |
|---|---|---|---|---|
| 6.1 | Dashboard del candidato: postulaciones con stepper y 3 vacantes recomendadas | `GET /v1/bff/candidate/dashboard` | `/c/dashboard` | http, UC-07, E2E-01 |
| 6.2 | Dashboard del empleador: vacantes y postulaciones estancadas a 3 y 5 días | `GET /v1/bff/employer/dashboard` | `/e/dashboard` | http, UC-10, E2E-05 |

## 7. Notificaciones (`modules/notifications`)

| # | Funcionalidad | API | Web | Pruebas |
|---|---|---|---|---|
| 7.1 | Notificación in-app al preseleccionar, ofertar, contratar, rechazar o cerrar la vacante | `GET /v1/notifications` | `NotificationWatcher` + `Toast` (polling) | http, UC-14, UC-15, E2E-14, E2E-15 |
| 7.2 | Marcar como leída una o todas | `POST /v1/notifications/:id/read`, `POST /v1/notifications/read-all` | toast | http |
| 7.3 | Email por el puerto `EmailSender` (`log` en desarrollo, `smtp` → Mailpit en Docker) | `GET /v1/dev/emails` (bandeja simulada) | — | http, UC-14 |
| 7.4 | Correo con **plantilla HTML + texto**: marca, tono por aviso, botón con `APP_URL`, pie «la IA no decide»; escape de datos | `GET /v1/dev/emails/{index}/html` (vista previa) | — | unit (`email-template`), http (`email-templates`) |

## 8. Experiencia web

| # | Funcionalidad | Dónde | Pruebas |
|---|---|---|---|
| 8.1 | Landing AI-native con accesos a registro de candidatos, de empleadores y a vacantes | `/` (`LandingPage`) | E2E-10 |
| 8.2 | Fondo animado de red neuronal (estático con `prefers-reduced-motion`) y footer global | `AiBackground`, `SiteFooter` | web (`site-chrome`) |
| 8.3 | Internacionalización ES/EN: selector al pie, `?lang=en`, elección recordada, fechas y moneda por idioma | `apps/web/src/i18n` | web (`i18n`), E2E-20…E2E-24 |
| 8.4 | Diseño responsivo (480 / 720 / 1024 px), tablas apiladas, menú plegable, sin scroll horizontal | `styles.css` | `tests/e2e/responsive.spec.ts` |
| 8.5 | Sección de apps móviles ocultable (preferencia recordada) y reactivable desde el footer | `MobileAppsSection` | web (`site-chrome`) |
| 8.6 | Cliente API tipado con correlation id y Problem Details (RFC 9457) | `apps/web/src/api` | web |

## 9. Plataforma y operación

| # | Funcionalidad | Dónde | Pruebas |
|---|---|---|---|
| 9.1 | Salud y trazabilidad (correlation id, logs con redacción de PII) | `GET /health`, `infra/http` | UC-00 |
| 9.2 | Errores RFC 9457 | `infra/http/problem.ts` | http |
| 9.3 | Configuración validada con Zod ; login de demo y bandeja de correos desactivados por defecto (`DEMO_AUTH`, `DEV_EMAILS`) | `src/config.ts` | unit (`config`) |
| 9.4 | Doble persistencia: memoria (`STORAGE=memory`) y PostgreSQL 16 + pgvector (HNSW, GIN, índice parcial de estancadas) | `infra/memory`, `infra/db` | `test/integration/postgres-adapters` (`make test-int`) |
| 9.5 | Migraciones expand-only 0001–0005 y CLI `migrate` / `seed` | `apps/api/migrations`, `src/cli/db.ts` | `make db-migrate`, `make db-seed` |
| 9.6 | Seed sintético: 100 vacantes publicadas (18 urgentes), organizaciones, reclutadores y candidatos `@example.com` | `src/seed` | UC-02 |
| 9.7 | Docker (stack completo, nginx sin privilegios), `Makefile` y CI en GitHub Actions en todas las ramas | `docker-compose.yml`, `Makefile`, `.github/workflows/ci.yml` | `make docker-test` |
| 9.8 | Límite de intentos en login y registro por IP (`AUTH_RATE_LIMIT_MAX`, `TRUST_PROXY`), `429` con `Retry-After` | `infra/http/app.ts` | http (`platform-hardening`) |
| 9.9 | Cabeceras de seguridad en la API (`helmet`) y en la SPA (CSP, `nosniff`, `X-Frame-Options`) | `infra/http/app.ts`, `apps/web/security-headers.conf` | http (`platform-hardening`) |
| 9.10 | Contrato navegable en `/docs`, comparado con las rutas reales | `api/openapi.yaml` | http (`platform-hardening`) |
| 9.11 | Demo en un contenedor: la API sirve la SPA (`WEB_DIST`) | `Dockerfile.demo`, `render.yaml` | http, job `demo-image` |
| 9.12 | Auditoría de accesibilidad WCAG A/AA con axe | `tests/e2e/a11y.spec.ts` | E2E-30 |

## 10. Chat candidato ↔ reclutador (`modules/chat`, change `add-recruiter-chat`)

| # | Funcionalidad | API | Web | Pruebas |
|---|---|---|---|---|
| 10.1 | Una conversación por vacante y candidato (vacante publicada o con postulación); bienvenida del asistente | `POST /v1/chat/conversations` | «💬 Preguntar sobre esta vacante» en `/jobs/:jobId` | http (`chat`), web (`ChatWidget`), integración, E2E-26 |
| 10.2 | Asistente determinista ES/EN: salario (US$), modalidad, skills (obligatorias), posiciones, estatus de la postulación, proceso, entrevista, postular, saludo; no promete decisiones y no repite el texto del candidato | `POST …/{id}/messages` | conversación | unit (`chat-domain`), http, E2E-26 |
| 10.3 | Escalamiento `#Reclutador` / `#Recruiter`: aviso del sistema, alerta `needsRecruiter` para la organización y el asistente deja de responder | `POST …/{id}/messages` | marca de agua «#Reclutador», lista resaltada | unit, http, integración, E2E-28 |
| 10.4 | Mensajes de texto (≤ 2000), datos de contacto (nombre, correo, teléfono opcional) | `POST …/{id}/messages` | 👤 formulario prellenado | http, web, E2E-27 |
| 10.5 | Adjuntos PNG/JPG/WEBP/PDF/TXT ≤ 5 MB validados por magic bytes; descarga con `nosniff`, CSP `sandbox` y `no-store` | `POST …/{id}/attachments`, `GET /v1/chat/attachments/{id}` | 📎 selector; imágenes en línea | unit, http, integración, E2E-27 |
| 10.6 | Aislamiento: solo el candidato dueño y los reclutadores de la organización (404 al resto) | todas las rutas `/v1/chat/**` | — | http, E2E-29 |
| 10.7 | No leídos por lado y alertas; marca de leído al abrir la conversación | `GET /v1/chat/conversations`, `GET …/{id}/messages` | contador en el lanzador | http, web |
| 10.8 | Widget flotante abajo a la derecha con burbuja de bienvenida, polling de 4 s y sonidos distintos (notificación `#Reclutador` y mensaje nuevo) con silencio recordado | — | `ChatWidget`, `chat-sounds` | web (`ChatWidget`, `chat-sounds`), E2E-25, E2E-28, E2E-29 |

---

## Simulado en el MVP

| Qué | Cómo se simula |
|---|---|
| Pago al publicar | Estado `paid_simulated` |
| IA (Bedrock) | `AI_PROVIDER=mock`: extractor por taxonomía y embeddings por hashing |
| Cognito | Login de demo o contraseña local (scrypt) |
| Calendly | `interview_scheduled` se fija manualmente |
| Email | `EMAIL_PROVIDER=log` con `DEV_EMAILS=true` (bandeja en `/v1/dev/emails`, vista en `/v1/dev/emails/{index}/html`) o `smtp` con Mailpit; `APP_URL` para los enlaces |

## No operativo (pendiente o v2)

Auto-apply, copiloto RAG (`rag_chunks`) y asistente del chat con LLM (el MVP usa uno determinista), chat por WebSocket, servidor MCP, conectores SAP/CRM/ATS, ingesta por API pull programada,
WhatsApp/Slack/Teams/push, Stripe y Calendly reales, panel de administración, despliegue en AWS y apps móviles iOS/Android
(⏸️ pendientes; ver [`future/ios-prompts.md`](future/ios-prompts.md) y [`future/android-prompts.md`](future/android-prompts.md)).
