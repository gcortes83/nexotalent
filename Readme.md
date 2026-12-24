# NexoTalent AI · núcleo MVP

Plataforma de reclutamiento con **match explicable** entre vacantes y candidatos:
subir CV → confirmar skills → radar y score → postular → stepper → el reclutador cambia el estatus.

🎬 [Video demo (2:07)](https://youtu.be/pIx8DdTN6Ng) · 📋 [Guía de pruebas](docs/17-guia-de-pruebas.md) · ✅ [Reporte de pruebas](docs/18-reporte-de-pruebas.md) · 📚 [Toda la documentación](docs/README.md)

## Arranque en cinco comandos

Requisitos: Node.js 24 (`nvm use` lee `.nvmrc`), npm 10+, Git y `make`. **No necesita Docker ni base de datos.**

```bash
git clone https://github.com/gcortes83/nexotalent.git
cd nexotalent
make install         # npm ci
make env             # crea los .env locales a partir de las plantillas
make start-memory    # web http://localhost:5173 · API http://localhost:4000 · contrato http://localhost:4000/docs
```

Entra en http://localhost:5173/login con la contraseña `Demo1234`:

| Cuenta | Pestaña | Para probar |
|---|---|---|
| `candidata@example.com` | Candidato | Radar, score, postulaciones, stepper y chat |
| `nueva@example.com` | Candidato | Subir CV → confirmar skills → postular |
| `reclutador@example.com` | Empleador | Candidatos por match, cambio de estatus y chat |

Con PostgreSQL + pgvector: `make setup && make start`. Todo en Docker: `make docker-up` (web en http://localhost:8080).

> ⚠️ `make docker-up`, `make setup` y `make db-seed` **borran y recargan los datos de demo**. Son para desarrollo; no los uses
> contra una base con datos que quieras conservar. Cómo desplegar: [docs/20-despliegue.md](docs/20-despliegue.md).

## Comprobar que todo funciona

```bash
make typecheck && make test   # unitarias, HTTP, web y hooks
make check-clone              # lo mismo desde un clon limpio del último commit (detecta archivos sin commit)
```

## Mapa del repositorio

| Ruta | Qué es |
|---|---|
| `apps/api` | API · Node 24, TypeScript, Fastify 5, Zod; monolito modular hexagonal; PostgreSQL 16 + pgvector |
| `apps/web` | Web · React 19, Vite, TanStack Query, React Router, Recharts |
| `api/openapi.yaml` | Contrato de la API |
| `tests/` | Funcionales en vivo y E2E con Playwright |
| `openspec/`, `.claude/`, `AGENTS.md` | Specs, harness del agente y reglas de trabajo |
| `prompts.md` | Prompts usados, con el commit de cada uno |

## Más información

| Necesito… | Documento |
|---|---|
| URLs, cuentas, comandos `make`, variables y problemas comunes | [19 · Operación local](docs/19-operacion-local.md) |
| Saber qué funciona, qué se simula y qué falta | [16 · Funcionalidades Operativas](docs/16-funcionalidades-operativas.md) |
| La ficha y las secciones de la entrega del curso | [00 · Ficha y memoria del proyecto](docs/00-ficha-del-proyecto.md) |
| Publicar la demo | [20 · Despliegue](docs/20-despliegue.md) |
| El feedback recibido y cómo se atendió | [Entrega 1](docs/feedback/01/feedback.md) · [Entrega final](docs/feedback/02/feedback.md) |

**Sobre la IA del producto:** el MVP no llama a ningún LLM. `AI_PROVIDER=mock` extrae skills por taxonomía y calcula embeddings
deterministas; el score es una fórmula explicable. Un modelo real entra por los mismos puertos ([03 · Arquitectura de IA](docs/03-arquitectura-ai.md)).
