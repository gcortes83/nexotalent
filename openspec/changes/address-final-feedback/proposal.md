# Change: address-final-feedback

**Origen:** informe de revisión de la entrega final (LIDR, 23/12/2026), puntos **PUNTO DÉBIL** y **MIXTO**.
Resumen y estado de cada punto: [`docs/feedback/02/feedback.md`](../../../docs/feedback/02/feedback.md).

## Por qué
La rama entregada no arrancaba (faltaban archivos sin commit, ya incorporados en `7e1b082`) y nada lo detectó. Además, la
API traía valores por defecto inseguros (login de demo activo), sin límite de intentos en login y registro, sin cabeceras
de seguridad propias y con la configuración acoplada a un módulo de dominio.

## Qué cambia
1. **Configuración segura por defecto:** `DEMO_AUTH=false`; la bandeja de correos simulados depende de `DEV_EMAILS`
   (`false` por defecto) y ya no de `DEMO_AUTH`. Ambos se activan solo en `env.example`, Docker y CI.
2. **`config.ts` sin dependencias de dominio:** `DEFAULT_APP_URL` vive en `shared/app-url.ts`.
3. **Límite de intentos por IP y minuto** en login, login de demo y registro (`AUTH_RATE_LIMIT_MAX`, 10 por defecto) con
   `429` + `Retry-After`; `TRUST_PROXY` lista las IP o CIDR de los proxies de confianza (Fastify descarta contar
   saltos: un cliente directo podría falsificar su IP).
4. **Cabeceras de seguridad en la API** (`@fastify/helmet`) y corrección de nginx, que las perdía en la SPA.
5. **`GET /docs`:** contrato OpenAPI navegable, con ejemplos, y una prueba que compara contrato y rutas reales.
6. **Seed protegido:** con `NODE_ENV=production` exige `ALLOW_DEMO_SEED=true`.
7. **Demo desplegable en un contenedor:** la API puede servir la SPA (`WEB_DIST`), `Dockerfile.demo` y `render.yaml`.
8. **CI en todas las ramas**, `make check-clone`, `.nvmrc` y auditoría de accesibilidad con axe en los E2E.
9. **Documentación:** README corto, detalle en `docs/`, prompts enlazados a commits, prompts móviles en `docs/future/`.

## Fuera de alcance
- **Proveedor de IA real:** `AI_PROVIDER` sigue en `mock`. Requiere decidir proveedor, costo y tratamiento de datos del CV
  (change propio, regla 7).
- **Infraestructura AWS (CDK):** sigue siendo la visión v2.
- **Publicar la demo:** requiere la cuenta de Render del propietario; aquí queda lista y probada en local.

## Impacto
- OpenAPI 0.4.0 (`429` en autenticación, ejemplos). Sin migraciones. `MATCH_MODEL_VERSION` sin cambio.
- **Acción para entornos existentes:** ejecutar `make env`, que añade al `.env` local las variables nuevas sin tocar las demás.
