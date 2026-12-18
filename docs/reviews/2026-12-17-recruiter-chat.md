# Revisión adversarial · change `add-recruiter-chat` (17/12/2026)

Revisor: subagente `adversarial-reviewer` (solo lectura). Resultado inicial: **sin BLOCKER**, 3 MAJOR y 13 MINOR.
Abajo, cada hallazgo y su resolución.

**Lo que el revisor validó sin observaciones:** aislamiento entre organizaciones y candidatos (404), ausencia de XSS
(todo se renderiza como texto, `tel:` y `mailto:` saneados), cabeceras de descarga (`nosniff`, CSP `sandbox`,
`no-store`, sin SVG), ética del asistente (determinista, no repite al candidato, no decide), dominio puro, contrato
sincronizado (OpenAPI 0.3.0, `types.ts`, `client.ts`) y datos sintéticos.

| Id | Severidad | Hallazgo | Resolución |
|---|---|---|---|
| M1 | MAJOR | El nombre del adjunto conservaba cualquier extensión (`CV.bat` en texto) y caracteres bidi (U+202E) | ✅ `attachmentFileName` fuerza la extensión del tipo detectado (`CV.bat.txt`); `safeFileName` quita C0/C1 y `\p{Cf}`. Pruebas unitarias y HTTP |
| M2 | MAJOR | Carrera en «marcar como leído»: una alerta `#Reclutador` que llega durante la lectura se apagaba | ✅ Se marca como leído solo hasta el último mensaje devuelto y el contador se recalcula con los posteriores (memoria y SQL). Prueba HTTP |
| M3 | MAJOR | Consumo de recursos sin límite (mensajes, adjuntos, alertas repetidas) | ✅ Límite por usuario y minuto (20 aperturas, 30 mensajes, 10 adjuntos → `429`), cuota de 20 adjuntos por conversación (`422`) y sin alerta nueva si ya hay una pendiente. Pruebas HTTP. Sin dependencias nuevas; en despliegue lo sustituye API Gateway/WAF |
| m1 | MINOR | Orden del listado no indexable | ✅ `ORDER BY last_message_at DESC NULLS LAST` (usa los índices de la 0005) |
| m2 | MINOR | La respuesta de skills podía superar 2000 caracteres (500 en PostgreSQL) | ✅ `botReply` trunca a `MAX_CHAT_TEXT`. Prueba unitaria |
| m3 | MINOR | Último mensaje sobrescrito sin comparar en escrituras concurrentes | ✅ `GREATEST` y `CASE` en `appendMessage` |
| m4 | MINOR | Regex de decisión frágil («me quedo con dudas…») | ✅ Se quitó `me quedo`; se agregaron `rechaz…`, `seleccionad…`, `get hired`, `reject…`. Pruebas |
| m5 | MINOR | El estado del widget sobrevivía al cambio de sesión | ✅ `key={user.id}` reinicia el estado |
| m6 | MINOR | Errores de apertura y de mensajes no se mostraban | ✅ `role="alert"` con `problemMessage`. Prueba de componente |
| m7 | MINOR | Sonido de «mensaje» por la respuesta del asistente | ⏸️ Aceptado y documentado en `design.md` |
| m8 | MINOR | `fileName` en el query string puede quedar en logs | ⏸️ Aceptado para el MVP; documentado (encabezado redactado en v2) |
| m9 | MINOR | El parser binario aceptaba imágenes en CV e importación | ✅ Esas rutas rechazan `image/*` con `422`. Prueba HTTP |
| m10 | MINOR | Huecos de prueba | ✅ Vacante cerrada con postulación, `#reclutador` en minúsculas por HTTP, escritura de otra organización (404), `inline`/`attachment`, nombre escapado, cuota, 429, carrera de lectura y error visible en el widget. Integración ejecutada con `make test-int` (7/7) |
| m11 | MINOR | Listas sin paginación y `GET` que marca como leído | ⏸️ Aceptado y documentado; el adaptador en memoria ahora también limita a 100 |
| m12 | MINOR | Nombres copiados al abrir la conversación | ⏸️ Aceptado y documentado |
| m13 | MINOR | `filename*` sin escapar `'()*` | ✅ Codificación RFC 5987 completa. Prueba HTTP |

**Estado final:** `npm test` en verde (API 258, web 95), `npm run typecheck` en verde y `make test-int` 7/7.
