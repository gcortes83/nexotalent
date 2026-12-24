# Tareas · address-final-feedback

- [x] 1. Verificar en un clon limpio qué puntos ya resolvía `7e1b082`.
- [x] 2. Pruebas en rojo (subagente `test-writer`): `docs/evidence/tdd-hardening-red.log`.
- [x] 3. Configuración: `DEMO_AUTH`, `DEV_EMAILS`, `AUTH_RATE_LIMIT_MAX`, `TRUST_PROXY`, `WEB_DIST`; `DEFAULT_APP_URL` en `shared/`.
- [x] 4. HTTP: límite de intentos, `helmet`, `/docs`, SPA opcional y `404` en Problem Details. OpenAPI 0.4.0.
- [x] 5. Seed bloqueado en producción sin permiso; avisos en Makefile y compose; cabeceras de nginx.
- [x] 6. CI en todas las ramas, `make check-clone`, `.nvmrc`, `make env` que completa variables.
- [x] 7. Auditoría axe (E2E-30) y corrección de los fallos encontrados.
- [x] 8. Imagen de demo y `render.yaml`, probados en local.
- [x] 9. Documentación: README corto, docs 00, 19 y 20, feedback resumido, trazabilidad de prompts, reporte 18.
- [x] 10. Revisión del subagente `adversarial-reviewer` sin BLOCKER (`docs/reviews/2026-12-23-address-final-feedback.md`).
- [ ] 11. Publicar la demo en Render (requiere la cuenta del propietario).
- [ ] 12. Decidir si se conecta un proveedor de IA real (change propio).
