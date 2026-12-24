# NexoTalent AI · Documentación técnica

Fuente de verdad para humanos y agentes. Lo implementado está en 16–20; 01–05, 09, 11 y 12 describen la visión v2 (polyrepo,
microservicios, AWS) y abren con su nota de estado.

| # | Documento | Contenido |
|---|---|---|
| 00 | [Ficha y memoria del proyecto](00-ficha-del-proyecto.md) | Secciones de la plantilla de entrega del curso |
| 01 | [Visión del producto](01-vision-producto.md) | Problema, personas, roles, funcionalidades, estados, modelo de negocio, benchmark de competidores |
| 02 | [Arquitectura](02-arquitectura.md) | Arquitectura de despliegue: microservicios, EDA, BFF, C4, optimización de llamadas, polyrepo, ADRs. Incluye el mapa módulo del MVP → servicio y el módulo del chat (§9) |
| 03 | [Arquitectura de IA](03-arquitectura-ai.md) | Arquitectura de despliegue del `ai-svc`: LLM gateway, extracción, matching, radar, RAG, MCP, agentes, evals. Incluye qué está implementado en el MVP |
| 04 | [Integraciones](04-integraciones.md) | Ingesta 1..N (API, endpoint, CSV, PDF), SAP/CRM/ATS, MCP, Calendly, Stripe |
| 05 | [Eventos y notificaciones](05-eventos-notificaciones.md) | Arquitectura de despliegue por eventos: catálogo, recordatorios 3/5 días, omnicanal. Incluye el equivalente en proceso del MVP |
| 06 | [Modelo de datos](06-modelo-datos.md) | ER en Mermaid, entidades, índices |
| 07 | [API](07-api.md) | Catálogo y OpenAPI de endpoints principales |
| 08 | [Frontend y UX](08-frontend-ux.md) | Design system, look & feel AI, pantallas, rendimiento y el widget del chat con el reclutador (§7) |
| 09 | [Seguridad, privacidad y ética](09-seguridad-privacidad-etica.md) | Controles, LFPDPPP, AI Act, sesgo |
| 10 | [Testing](10-estrategia-testing.md) | Pirámide, TDD, E2E, quality gates |
| 11 | [Infraestructura AWS](11-infraestructura-aws.md) | Diagrama, CDK, CI/CD, observabilidad |
| 12 | [Harness, SDD y guardrails](12-harness-sdd-guardrails.md) | AGENTS.md, OpenSpec, revisión adversarial, hooks, evals del harness, legacy |
| 13 | [Historias de usuario](13-historias-usuario.md) | Backlog y criterios Gherkin |
| 14 | [Tickets de trabajo](14-tickets-trabajo.md) | Backend, frontend y base de datos |
| 15 | [Roadmap](15-roadmap.md) | Fases, plan de 8 semanas, riesgos |
| 16 | [Funcionalidades Operativas](16-funcionalidades-operativas.md) | Funcionalidades implementadas en código: API, web y pruebas que las cubren; qué se simula y qué no es operativo |
| 17 | [Guía de pruebas](17-guia-de-pruebas.md) | Cómo probar la aplicación: flujos principales, credenciales, datos de prueba, payloads de la API y capturas de pantalla |
| 18 | [Reporte de pruebas](18-reporte-de-pruebas.md) | Resultados de todas las suites, cobertura y cómo reproducirlos |
| 19 | [Operación local](19-operacion-local.md) | URLs, cuentas de demo, comandos `make`, variables de entorno y problemas comunes |
| 20 | [Despliegue](20-despliegue.md) | Demo de un contenedor, blueprint de Render y lista de producción |
| — | [Futuro](future/) | Prompts de las apps móviles (pendientes) |

El MVP se entrega como monolito modular ([ADR-0001](adr/0001-monolito-modular-mvp.md)); 02, 03 y 05 describen la arquitectura con la que se despliega (microservicios, eventos e IA) y cada uno abre con su nota de estado. Estado real del MVP web (monolito modular en `apps/`): ver §1.1–1.2 de [07](07-api.md), §6 de [08](08-frontend-ux.md), §8 de [10](10-estrategia-testing.md), los tickets del change `add-accounts-jobs-notifications` en [14](14-tickets-trabajo.md) y [`../CHANGELOG.md`](../CHANGELOG.md).

Los prompts para generar y construir todo esto están en [`../prompts.md`](../prompts.md) (FASE C: C0–C22 ejecutados en la CLI, con el commit de cada uno); los de las apps móviles en [`future/android-prompts.md`](future/android-prompts.md) y [`future/ios-prompts.md`](future/ios-prompts.md).
