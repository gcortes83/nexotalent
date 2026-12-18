# 18 · Reporte de pruebas

Resultado de **todas** las suites automatizadas del núcleo MVP, ejecutadas el **17/12/2026** sobre la rama
`final-project-gc` (último commit `47bc4c7` + cambios sin commit del change `add-recruiter-chat`).
Cómo probar a mano cada flujo: [17 · Guía de pruebas](17-guia-de-pruebas.md). Estrategia: [10 · Estrategia de testing](10-estrategia-testing.md).

**Entorno:** macOS · Node 25.6.1 · Vitest 4.1 · Playwright 1.65 (Google Chrome) · PostgreSQL 16 + pgvector en Docker
(`postgres-test`, puerto 5433) · app en modo memoria (`make start-memory`) para las suites funcionales y E2E.

## Resumen

| Nivel | Suite | Archivos | Pruebas | Pasan | Fallan | Duración | Comando |
|---|---|---:|---:|---:|---:|---:|---|
| Unitarias | API · dominio y casos de uso | 11 | 219 | 219 | 0 | 0.7 s | `npm run test:unit -w @nexo/api` |
| HTTP | API · rutas Fastify (`app.inject`) | 5 | 72 | 72 | 0 | 1.2 s | `npm run test:http -w @nexo/api` |
| Componentes y páginas | Web · Vitest + Testing Library | 13 | 95 | 95 | 0 | 3.2 s | `npm test -w @nexo/web` |
| Hooks del harness | `.claude/hooks` · `node --test` | 3 | 31 | 31 | 0 | 0.1 s | `npm run test:hooks` |
| Integración | PostgreSQL 16 + pgvector real | 1 | 7 | 7 | 0 | 1.4 s | `make test-int` |
| Funcionales | API y web en vivo · `node --test` | 3 | 42 | 42 | 0 | 0.8 s | `make test-functional` |
| End-to-end | Navegador · Playwright | 5 | 78 | 78 | 0 | 96 s | `make test-e2e` |
| **Total** | | **41** | **544** | **544** | **0** | | |

Además: `npm run typecheck` (API y web) **sin errores**, y `npm run lint:api` (OpenAPI 0.3.0) **válido** con 10
advertencias de estilo (descripciones de etiquetas y URL de servidor de ejemplo), las mismas que antes del chat.

> `make test` corre unitarias, HTTP, web y hooks (417 pruebas). E2E actualizado el 17/12/2026 con `chat.spec.ts` (78/78). Las funcionales y E2E requieren la app levantada; la
> integración requiere `make db-up`. Sin `TEST_DATABASE_URL`, la integración se marca como omitida, no como fallida.

## Cobertura

Umbral del proyecto: **80 %** en dominio y aplicación de la API (`apps/api/vitest.config.ts`); la build falla si no se cumple.

### API (`src/modules/**/domain` y `application`) · `npm run coverage -w @nexo/api`

| Módulo | Sentencias | Ramas | Funciones | Líneas |
|---|---:|---:|---:|---:|
| applications/domain | 100 % | 94.1 % | 100 % | 100 % |
| applications/application | 96.3 % | 85.1 % | 96.9 % | 98.9 % |
| candidates/application | 98.4 % | 73.1 % | 100 % | 100 % |
| chat/domain | 99.3 % | 95.4 % | 100 % | 99.1 % |
| chat/application | 91.4 % | 81.7 % | 100 % | 96.3 % |
| identity/application | 100 % | 93.8 % | 100 % | 100 % |
| jobs/domain | 97.3 % | 84.5 % | 98.1 % | 98.5 % |
| jobs/application | 91.4 % | 82.5 % | 95.1 % | 95.3 % |
| matching/domain | 97.4 % | 94.0 % | 100 % | 97.8 % |
| matching/application | 94.1 % | 87.5 % | 100 % | 100 % |
| notifications/application | 93.8 % | 81.8 % | 83.3 % | 92.9 % |
| **Total** | **96.2 %** | **87.2 %** | **98.0 %** | **98.0 %** |

✅ Cumple el umbral. La única cifra por debajo del 80 % es la de ramas de `candidates/application` (73.1 %); el umbral
se mide sobre el total.

### Web (`apps/web/src`, informativa, sin umbral) · `npm run coverage -w @nexo/web`

| Carpeta | Sentencias | Ramas | Funciones | Líneas |
|---|---:|---:|---:|---:|
| `src` (App, rutas) | 93.0 % | 96.7 % | 91.7 % | 94.3 % |
| `src/auth` | 96.6 % | 87.5 % | 100 % | 100 % |
| `src/pages` | 88.4 % | 77.9 % | 81.6 % | 92.2 % |
| `src/api` | 74.4 % | 63.1 % | 83.0 % | 78.9 % |
| `src/components` | 62.2 % | 67.3 % | 71.3 % | 63.3 % |
| `src/i18n` | 61.5 % | 52.2 % | 51.9 % | 61.1 % |
| **Total** | **75.3 %** | **73.0 %** | **74.4 %** | **77.2 %** |

`src/components` e `src/i18n` bajan el total: el fondo animado (canvas) y el diccionario en inglés se cubren sobre todo en E2E.

## Detalle por suite

### 1. Unitarias · API (`apps/api/test/unit`) · 219/219

| Archivo | Pruebas | Qué cubre |
|---|---:|---|
| `chat-domain.test.ts` | 97 | Mención `#Reclutador`, vista previa, alertas, intenciones y respuestas del asistente (ES/EN, ética, *prompt injection*, longitud máxima), magic bytes de adjuntos, nombres de archivo seguros, efectos y orden de mensajes |
| `email-template.test.ts` | 22 | Plantilla de correo: asunto, HTML y texto, botón por tipo de aviso con `APP_URL` (solo http/https), tonos, preheader, escape de datos y sin scripts ni imágenes remotas |
| `email-senders.test.ts` | 3 | SMTP envía texto + HTML (*multipart/alternative*); la bandeja `log` guarda el HTML y solo registra el asunto |
| `application-status.test.ts` | 27 | Máquina de estados de la postulación: transiciones válidas, terminales, solo humanos a `rejected`/`hired` |
| `match-formula.test.ts` | 20 | Score híbrido, solo skills `confirmed`, atributos protegidos ignorados, radar y brechas |
| `use-cases.test.ts` | 13 | Casos de uso con adaptadores en memoria (CV, skills, postular, estatus, retiro) |
| `job-import-and-password.test.ts` | 12 | Importación CSV/JSON/PDF y hash de contraseñas (scrypt) |
| `job-search.test.ts` | 8 | Búsqueda, filtros facetados, orden y paginación |
| `extractor-and-embedding.test.ts` | 6 | Extractor por taxonomía y embeddings deterministas |
| `config.test.ts` | 6 | Configuración validada con Zod |
| `stepper.test.ts` | 5 | Stepper de la postulación |

### 2. HTTP · API (`apps/api/test/http`) · 72/72

| Archivo | Pruebas | Qué cubre |
|---|---:|---|
| `chat.test.ts` | 24 | Conversación por vacante, permisos y aislamiento (404), asistente, escalamiento, no leídos, contacto, adjuntos (`nosniff`, `inline`/`attachment`, RFC 5987), carrera de lectura, cuota de adjuntos, límite `429` |
| `accounts-jobs-notifications.test.ts` | 18 | Registro, login, gestión e importación de vacantes, cierre y notificaciones |
| `employer-flow.test.ts` | 12 | Dashboard del empleador, candidatos por match, `If-Match` (428/412/409), aislamiento entre organizaciones |
| `candidate-flow.test.ts` | 11 | CV, confirmación de skills, match con ETag/304, postulación y dashboard |
| `email-templates.test.ts` | 7 | Correos de preselección y vacante cerrada con HTML y botón, `deps.appUrl`, vista previa `/v1/dev/emails/{index}/html` (CSP exacta, `nosniff`), `404` fuera de rango y `404` sin demo o sin bandeja simulada |

### 3. Componentes y páginas · Web (`apps/web/src`) · 95/95

| Archivo | Pruebas | Archivo | Pruebas |
|---|---:|---|---:|
| `pages/jobs-and-guards.test.tsx` | 20 | `components/SkillRadarChart.test.tsx` | 7 |
| `pages/accounts-and-employer.test.tsx` | 11 | `api/client.test.ts` | 5 |
| `i18n/i18n.test.tsx` | 9 | `components/chat-sounds.test.ts` | 5 |
| `components/ChatWidget.test.tsx` | 8 | `pages/employer-pages.test.tsx` | 4 |
| `components/site-chrome.test.tsx` | 8 | `components/SkillComparisonRadars.test.ts` | 4 |
| `pages/candidate-pages.test.tsx` | 8 | `components/ApplicationStepper.test.tsx` | 3 |
| | | `components/JobDescription.test.tsx` | 3 |

### 4. Hooks del harness (`.claude/hooks/test`) · 31/31

| Hook | Pruebas | Qué verifica |
|---|---:|---|
| `block-dangerous` | 21 | Bloquea `rm -rf`, `git push --force`, `git reset --hard`, `cdk deploy/destroy`, borrados en AWS, `curl \| sh`, `npm publish`, SQL destructivo y `cat .env`; permite comandos seguros |
| `pii-guard` | 6 | Bloquea correos fuera de `example.com`, CURP/RFC, tarjetas reales y teléfonos en fixtures |
| `protect-files` | 4 | Bloquea `.env`, migraciones existentes, archivos fuera del repo y llaves |

### 5. Integración · PostgreSQL 16 + pgvector (`apps/api/test/integration`) · 7/7

1. Las migraciones 0001–0005 son idempotentes.
2. El match se calcula con embeddings de pgvector y se cachea en `match_score`.
3. Confirmar skills persiste el perfil e invalida la caché.
4. Postular respeta `UNIQUE(job, candidate)` y guarda el historial.
5. Concurrencia optimista: dos cambios con la misma versión → el segundo falla.
6. La consulta ANN usa el índice HNSW sobre vacantes publicadas.
7. Chat: conversación única, orden estable, escalamiento `#Reclutador`, contadores y adjuntos `bytea`.

### 6. Funcionales en vivo (`tests/functional`) · 42/42 en 14 suites

| Suite | Suite |
|---|---|
| UC-00 · salud y trazabilidad | UC-11 · registro y login con contraseña |
| UC-01 · autenticación de demo | UC-12 · perfil del candidato |
| UC-02 · catálogo de vacantes y skills | UC-13 · gestión de vacantes |
| UC-03 · match explicable con radar | UC-14 · notificación por preselección (in-app + email) |
| UC-04…UC-08 · CV → skills → match → postular → pipeline → retirar | UC-15 · cerrar vacante notifica a postulantes |
| UC-10 · dashboards del empleador y estancadas (3/5 días) | UC-16 · importación de vacantes |
| WEB-01 · entrega de la SPA | WEB-02 · proxy same-origin `/v1` → API |

### 7. End-to-end · Playwright (`tests/e2e`) · 78/78

| Archivo | Pruebas | Casos |
|---|---:|---|
| `core-flow.spec.ts` | 6 | E2E-01 dashboard con stepper · E2E-02 detalle con score y radar · E2E-03 búsqueda · E2E-04 flujo completo candidata ↔ reclutador · E2E-05 estancadas y guardas de rol · E2E-06 filtros en la URL |
| `accounts-jobs.spec.ts` | 7 | E2E-10 landing · E2E-11 login y demo · E2E-12 empleador crea y publica · E2E-13 candidata sube CV y se postula · E2E-14 toast «Seleccionado» · E2E-15 vacante cerrada · E2E-16 importación CSV |
| `i18n-apply.spec.ts` | 9 | E2E-20 y E2E-21 idioma ES/EN · E2E-22 postular sin sesión con regreso a la vacante · E2E-23 selector de idioma fijo (3 anchos) · E2E-24 footer legal en 2 líneas (3 anchos) |
| `chat.spec.ts` | 5 | E2E-25 widget solo con sesión y burbuja `#Reclutador` recordada · E2E-26 asistente con salario, requisitos y decisión humana; conversación reutilizada · E2E-27 imagen, `.bat` descargado como `.txt`, archivo disfrazado rechazado y datos de contacto · E2E-28 `#Reclutador` → sonido de **notificación** (660 + 990 Hz) para el reclutador, el asistente deja de responder, la respuesta suena como **mensaje** (520 Hz) para la candidata y la alerta se apaga al leer · E2E-29 otra organización no ve la conversación y el silencio se recuerda |
| `responsive.spec.ts` | 51 | 17 páginas × 3 anchos (360, 768 y 1280 px) sin scroll horizontal |

## Hallazgos y pendientes

- **Sin fallas** en ninguna suite.
- **Chat cubierto en todos los niveles salvo el funcional:** unitarias (97), HTTP (24), integración (1), componentes (13)
  y E2E (5, `tests/e2e/chat.spec.ts`; los sonidos se verifican con un doble de `AudioContext`). Falta un caso UC-17 en
  `tests/functional`.
- **Teléfono de contacto sin probar:** el hook `pii-guard` bloquea cualquier teléfono en pruebas, incluido `555-000-0000`.
- **Cobertura web (75 %)** sin umbral; los puntos bajos son `src/components` (fondo animado) y `src/i18n`.
- **TDD:** evidencias rojo/verde en [`evidence/`](evidence/) (`tdd-*-red.log` / `tdd-*-green.log`); revisión adversarial
  del chat en [`reviews/2026-12-17-recruiter-chat.md`](reviews/2026-12-17-recruiter-chat.md).

## Cómo regenerar este reporte

```bash
make test                      # unitarias + HTTP + web + hooks
make coverage                  # cobertura API (umbral 80 %) y web
make test-int                  # integración (levanta PostgreSQL con make db-up)
make start-memory              # en otra terminal, para las dos siguientes
make test-functional
make test-e2e
```
