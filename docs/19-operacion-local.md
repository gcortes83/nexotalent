# 19 · Operación local

Referencia de URLs, cuentas de demo, comandos `make`, pruebas y variables de entorno. Para arrancar por primera vez basta
el [README](../Readme.md); para recorrer los flujos, la [Guía de pruebas](17-guia-de-pruebas.md).

## Docker

```bash
make docker-up     # construye las imágenes; levanta postgres, migrate (migra + datos de demo), api (:4000) y web (:8080)
make docker-logs   # logs de API y web
make docker-down   # detiene todo (el volumen de datos se conserva)
```

En Docker, nginx sirve la SPA y reenvía `/v1` y `/health` a la API (mismo origen, sin CORS). 

> ⚠️ Solo para desarrollo: cada `make docker-up` **borra** y recarga los datos de demo. Para desplegar: [20 · Despliegue](20-despliegue.md).

## URLs para probar en local

| Qué | Local (`make start`) | Docker (`make docker-up`) |
|---|---|---|
| Landing page | http://localhost:5173 | http://localhost:8080 |
| Login (correo + contraseña, pestañas Candidato / Empleador) | http://localhost:5173/login | http://localhost:8080/login |
| Interfaz en inglés (o selector ES / EN al pie de cualquier página) | http://localhost:5173/?lang=en | http://localhost:8080/?lang=en |
| Login de demo (cuentas sin contraseña) | http://localhost:5173/login?demo=1 | http://localhost:8080/login?demo=1 |
| Registro de candidato | http://localhost:5173/registro/candidato | http://localhost:8080/registro/candidato |
| Registro de empleador | http://localhost:5173/registro/empleador | http://localhost:8080/registro/empleador |
| Vacantes | http://localhost:5173/jobs | http://localhost:8080/jobs |
| Detalle con radar y score | http://localhost:5173/jobs/job_backend_node | http://localhost:8080/jobs/job_backend_node |
| Candidato · dashboard con stepper | http://localhost:5173/c/dashboard | http://localhost:8080/c/dashboard |
| Candidato · perfil, CV y vacantes aplicadas | http://localhost:5173/c/profile | http://localhost:8080/c/profile |
| Empleador · dashboard | http://localhost:5173/e/dashboard | http://localhost:8080/e/dashboard |
| Empleador · mis vacantes (crear, editar, publicar, cerrar) | http://localhost:5173/e/vacantes | http://localhost:8080/e/vacantes |
| Empleador · importar CSV / JSON / PDF | http://localhost:5173/e/importar | http://localhost:8080/e/importar |
| Correos enviados | http://localhost:4000/v1/dev/emails (simulados, `EMAIL_PROVIDER=log` y `DEV_EMAILS=true`) | http://localhost:8025 (Mailpit) |
| API · contrato navegable | http://localhost:4000/docs | http://localhost:4000/docs |
| API · salud | http://localhost:4000/health | http://localhost:4000/health |
| API · vacantes | http://localhost:4000/v1/jobs | http://localhost:4000/v1/jobs |
| PostgreSQL desarrollo | `postgres://nexo:nexo_local_only@localhost:5432/nexotalent` | ídem |
| PostgreSQL pruebas | `postgres://nexo:nexo_local_only@localhost:5433/nexotalent_test` | ídem |

Contrato de la API: [`api/openapi.yaml`](../api/openapi.yaml) (`npm run lint:api` lo valida).

**Cuentas de demo** (todas sintéticas, `example.com`). Entra sin contraseña en `/login?demo=1` (`DEMO_AUTH=true`) o en `/login` con la contraseña **`Demo1234`** eligiendo la pestaña correcta. También puedes crear tus propias cuentas en `/registro/candidato` y `/registro/empleador`.

| Cuenta | Rol | Para probar |
|---|---|---|
| `candidata@example.com` | Ana, candidata con skills | Radar, score, postulaciones, stepper |
| `nueva@example.com` | Sofía, candidata nueva | Subir CV → confirmar skills → postular |
| `candidato@example.com` | Luis, candidato Java | Postulación estancada (6 días) |
| `valeria@` · `diego@` · `mariana@` · `jorge@example.com` | Candidatos con skills técnicas y soft skills (datos, DevOps, UX/UI, frontend) | Perfiles completos y postulaciones en Banca, AgroTech y Turismo |
| `reclutador@example.com` | Rubén, reclutador Fintech | Candidatos por match, cambio de estatus |
| `reclutadora@example.com` | Rita, reclutadora Retail | Postulaciones estancadas a 3/5 días |
| `salud@example.com` · `logistica@example.com` · `edtech@example.com` · `banca@example.com` · `agro@example.com` · `turismo@example.com` | Reclutadores de Salud Digital, Logística, EdTech, Banca Digital, AgroTech y Turismo | Gestionar sus vacantes (catálogo de 100 vacantes en 6 países, 18 urgentes 🔥) |

Ejemplo con la API directamente:

```bash
TOKEN=$(curl -s -X POST localhost:4000/v1/auth/demo-login -H 'content-type: application/json' \
  -d '{"email":"candidata@example.com"}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).token')
curl -s localhost:4000/v1/jobs/job_backend_node/match -H "authorization: Bearer $TOKEN"
```

## Comandos `make`

| Comando | Qué hace |
|---|---|
| `make setup` | Solo la primera vez: instala dependencias, crea los `.env`, levanta las bases y migra (y carga datos de demo) |
| `make build` | Compila backend y frontend |
| `make build backend` | Compila solo el backend (`apps/api/dist`) |
| `make build frontend` | Compila solo el frontend (`apps/web/dist`) |
| `make db-up` | Levanta las dos bases de datos (desarrollo `:5432` y pruebas `:5433`) y espera a que estén sanas |
| `make start` | Levanta backend y frontend a la vez; Ctrl-C para los dos |
| `make help` | Lista todos los atajos |
| `make start-memory` | Como `start`, pero sin base de datos (`STORAGE=memory`) |
| `make stop` | Detiene la API y la web levantadas con `make start` / `make start-memory` (para Docker: `make docker-down`) |
| `make env` | Crea `apps/api/.env` y `apps/web/.env` desde `apps/*/env.example` (si ya existen, añade solo las variables que falten) |
| `make db-migrate` · `make db-seed` · `make db-reset` | Migraciones · recarga de datos de demo · ambos |
| `make mail-up` | Levanta Mailpit (UI http://localhost:8025) para ver correos con `EMAIL_PROVIDER=smtp` |
| `make db-down` | Detiene las bases (conserva los datos) |
| `make typecheck` | Typecheck de API y web |
| `make test` | Pruebas unitarias y HTTP (API), componentes y páginas (web) y hooks del harness |
| `make test-api` · `make test-web` · `make test-hooks` | Cada suite por separado |
| `make coverage` | Cobertura (umbral 80 % en dominio y aplicación) |
| `make test-int` | Integración con PostgreSQL + pgvector reales (base de pruebas `:5433`) |
| `make test-functional` | Pruebas funcionales en vivo contra la app levantada |
| `make test-e2e` | E2E en navegador (Playwright + Chrome) contra la app levantada |
| `make check-clone` | Instala y prueba un clon limpio del último commit; avisa de archivos sin commit |
| `make demo-up` · `make demo-down` | Demo de un contenedor en http://localhost:4100 |
| `make test-all` | Typecheck + unitarias + integración |
| `make docker-build` · `make docker-up` · `make docker-down` · `make docker-logs` | Stack completo en Docker |
| `make docker-seed` | Vuelve a migrar y cargar los datos de demo en Docker |
| `make docker-test` | Funcionales + E2E contra el stack de Docker |
| `make clean` | Borra `dist`, cobertura y reportes |

`make buid …` funciona como alias de `make build …`.

## Pruebas

| Nivel | Dónde | Cómo se ejecuta | Qué cubre |
|---|---|---|---|
| Unitarias (API) | `apps/api/test/unit` | `make test-api` | Fórmula de match, máquina de estados, stepper, extractor y embeddings, configuración, casos de uso |
| HTTP (API) | `apps/api/test/http` | `make test-api` | Flujos de candidato y empleador con Fastify `inject` (sin red) |
| Unitarias (web) | `apps/web/src/**/*.test.tsx` | `make test-web` | Componentes (radar, stepper), cliente HTTP, páginas, guardas de rol y sesión |
| Integración | `apps/api/test/integration` | `make test-int` | Adaptadores PostgreSQL + pgvector reales |
| Funcionales en vivo | `tests/functional` | `make start` y en otra terminal `make test-functional` | Los casos de uso UC-00 a UC-16 (incluye registro, login con contraseña, perfil, gestión, cierre e importación de vacantes y notificaciones) contra la API real: auth, catálogo, match con ETag/304, CV → skills, postular, pipeline con `If-Match` (428/412/409), retiro, aislamiento entre organizaciones, estancadas 3/5; además, la SPA y el proxy `/v1` |
| E2E | `tests/e2e` | `make start` y en otra terminal `make test-e2e` | Navegador real: landing, registros, login, radar y score, vacante creada y publicada, CV en archivo, postulación, toasts y marcas «Seleccionado» y «Vacante cerrada», importación CSV y el chat con el reclutador (asistente, `#Reclutador`, adjuntos, contacto y sonidos) |

Contra Docker: `make docker-up && make docker-test` (o `make test-functional WEB_URL=http://localhost:8080`).
Las funcionales y E2E se pueden repetir: cada corrida usa una vacante a la que Sofía aún no se ha postulado. Tras unas 8 corridas contra PostgreSQL, recarga los datos con `make db-seed` (o `make docker-seed`). En modo memoria basta reiniciar la API.

## Variables de entorno

`make env` crea `apps/api/.env` y `apps/web/.env` (ignorados por git) a partir de las plantillas `apps/api/env.example` y `apps/web/env.example`. Variables principales de la API: `STORAGE` (`memory` | `postgres`), `DATABASE_URL`, `TEST_DATABASE_URL`, `JWT_SECRET` (≥ 32 caracteres), `DEMO_AUTH` y `DEV_EMAILS` (`false` si no se definen), `AUTH_RATE_LIMIT_MAX`, `TRUST_PROXY`, `CORS_ORIGINS`, `AI_PROVIDER=mock`, `EMAIL_PROVIDER` (`log` | `smtp`) y `SMTP_URL`. Las variables exportadas en la terminal tienen prioridad sobre el `.env`.

## Problemas comunes

- **`Docker no está corriendo`**: abre Docker Desktop, o usa `make start-memory`.
- **Puerto 5432, 4000, 5173 u 8080 ocupado**: detén el otro proceso; no ejecutes `make start` y `make docker-up` a la vez (ambos usan el `:4000`).
- **`/v1/dev/emails` o el login de demo responden `404`, o los E2E reciben `429`**: a tu configuración local le faltan variables nuevas; ejecuta `make env` y reinicia.
- **Las funcionales se omiten («Sofía ya se postuló a todas las vacantes»)**: `make db-seed`.
