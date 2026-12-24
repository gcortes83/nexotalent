# Feedback de la entrega final (LIDR, 23/12/2026) · Aprobado con notas

Informe completo: [PDF](Guillermo%20Cortés%20-%20NexoTalent%20AI.pdf) ·
[copia en Drive](https://drive.google.com/file/d/1VplfDmRAi8L9ysaK4VN_gMaEKRhWt9Uy/view)

**Resumen:** mucha ingeniería para un MVP, pero la rama entregada no arrancaba porque faltaban archivos sin `git add`. Lo más
valioso: comprobar un clon limpio, llevarlo a la CI, publicar una demo y dejar `DEMO_AUTH=false` por defecto.

Change: [`address-final-feedback`](../../../openspec/changes/address-final-feedback/proposal.md).
✅ resuelto · 🟡 parcial · ⏸️ pendiente de una decisión o de una cuenta externa.

| Área | Tipo | Punto | Estado | Qué se hizo |
|---|---|---|---|---|
| Arranque | Bug | API, web, typecheck y pruebas no cargan | ✅ | Archivos incorporados en `7e1b082`; verificado en un clon limpio |
| Prompting | Mixto | Prompts móviles pendientes ocupan espacio | ✅ | Movidos a [`docs/future/`](../../future/) |
| Prompting | Mixto | No se sabe qué prompts son del chat ni su commit | ✅ | Tabla «Trazabilidad: prompt → commit» en [`prompts.md`](../../../prompts.md) |
| Documentación | Débil | El reporte afirma cosas que no se reproducen | ✅ | [Reporte](../../18-reporte-de-pruebas.md) regenerado; se recuperaron los docs 01, 09, 11 y 12, que el índice enlazaba sin existir |
| Documentación | Débil | README de 65 KB | ✅ | README corto con arranque en cinco comandos; el resto en [00](../../00-ficha-del-proyecto.md) y [19](../../19-operacion-local.md) |
| Documentación | Mixto | `feedback.md` solo tiene un enlace | ✅ | Este resumen y el de la [entrega 1](../01/feedback.md) |
| Testing | Débil | 6 de 11 ficheros de la API no cargan; integración importa un chat inexistente | ✅ | Resuelto en `7e1b082` |
| Testing | Débil | Falta `chat.spec.ts` | ✅ | Resuelto en `7e1b082`; pasa |
| Testing | Mixto | La CI no se ejecuta en la rama de entrega | ✅ | Push a cualquier rama; `make check-clone` en local |
| Frontend | Débil | `ChatWidget` no existe | ✅ | Resuelto en `7e1b082` |
| Frontend | Mixto | Accesibilidad sin comprobar | 🟡 | Auditoría axe WCAG A/AA en 16 páginas y el chat (`a11y.spec.ts`), con 5 tipos de fallo corregidos. Falta revisar a mano el contraste sobre gradientes y probar con lector de pantalla |
| Backend | Débil | `config.ts` depende de un módulo de dominio | ✅ | `DEFAULT_APP_URL` en `shared/app-url.ts` |
| Backend | Mixto | El «match con IA» no usa un modelo real | ⏸️ | Se aclara en el README. Requiere decidir proveedor, costo y tratamiento de los datos del CV |
| Backend | Mixto | No hay `/docs`; confusión entre `kind` y `role` | ✅ | `GET /docs`; diferencia explicada en el contrato, con un ejemplo que se prueba; una prueba compara contrato y rutas |
| Base de datos | Mixto | No hay migración del chat | ✅ | `0005_recruiter_chat.sql`, en `7e1b082` junto con `chat-adapter.ts` |
| Base de datos | Mixto | `make docker-up` recarga los datos | ✅ | Avisos en Makefile, compose y README; el seed se rechaza en producción sin `ALLOW_DEMO_SEED=true` |
| Seguridad | Débil | `DEMO_AUTH=true` por defecto | ✅ | `false` por defecto; se activa en `env.example`, Docker y CI |
| Seguridad | Débil | Sin límite en login y registro; sin `helmet` | ✅ | 10 por IP y minuto con `429`; `helmet`; además nginx perdía sus cabeceras en la SPA |
| Seguridad | Mixto | `/v1/dev/emails` depende de `demoAuth` | ✅ | Variable propia `DEV_EMAILS`, `false` por defecto |
| DevOps | Débil | Sin `.nvmrc` | ✅ | `.nvmrc` (24), que también usa la CI |
| DevOps | Débil | Sin despliegue ni URL pública | ⏸️ | Imagen de demo probada y `render.yaml` listos; falta publicarla desde una cuenta de Render ([20](../../20-despliegue.md)) |
| DevOps | Mixto | Commits llamados `mend` | ✅ | Ya tienen mensajes descriptivos; desde C22, un commit por prompt |
