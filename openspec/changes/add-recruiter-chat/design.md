# Diseño · add-recruiter-chat

## Módulo `chat` (hexagonal)

| Capa | Archivo | Responsabilidad |
|---|---|---|
| Dominio (puro) | `modules/chat/domain/chat.ts` | Tipos, `mentionsRecruiter`, `previewOf`, `needsRecruiter`, límites |
| Dominio (puro) | `modules/chat/domain/chat-bot.ts` | `detectIntent`, `botReply`, `welcomeMessage` (ES/EN, sin I/O) |
| Dominio (puro) | `modules/chat/domain/attachment.ts` | `classifyAttachment` (magic bytes), `safeFileName` |
| Aplicación | `modules/chat/application/chat.ts` | Casos de uso sobre el puerto `ChatRepo` |
| Infra | `infra/memory`, `infra/db` | Adaptadores de `ChatRepo` |
| HTTP | `infra/http/app.ts` | Rutas `/v1/chat/**` |
| Web | `components/ChatWidget.tsx`, `components/chat-sounds.ts` | Widget flotante, polling y sonidos |

## Decisiones

1. **Bot determinista, no LLM.** Intenciones por palabras clave normalizadas (sin acentos, minúsculas) con prioridad fija:
   decisión → estatus → salario → modalidad → skills → posiciones → entrevista → proceso → postular → saludo → gracias →
   *fallback*. Respuestas desde la vacante y la postulación; el texto del candidato nunca se interpreta como instrucción.
2. **Una conversación por (vacante, candidato)** con índice único. Se desnormalizan en la conversación el último mensaje,
   los contadores de no leídos por lado y las marcas de lectura, para listar sin N+1.
3. **Alerta `#Reclutador`.** `recruiterAlertAt` se fija con el aviso de escalamiento; `needsRecruiter = recruiterAlertAt >
   recruiterReadAt`. Leer la conversación (`GET …/messages`) marca como leído el lado de quien consulta **solo hasta el
   último mensaje devuelto** y recalcula el contador con los posteriores, para que una alerta que llega durante la
   lectura no se pierda. Repetir `#Reclutador` con una alerta aún sin atender no genera otra.
4. **Adjuntos en la base de datos** (`bytea`, máx. 5 MB) para no introducir S3 en el MVP. Se sirven con
   `Content-Disposition` (`inline` solo para imágenes) y `nosniff`. En v2 pasan a S3 con URL prefirmada y antivirus.
5. **Polling de 4 s** con TanStack Query. El widget compara el estado anterior y el nuevo con la función pura
   `soundFor(prev, next)`: alerta nueva → `notification`; más no leídos → `message`.
6. **Sonidos con Web Audio API**: notificación = dos tonos ascendentes (660 Hz → 990 Hz); mensaje = un tono corto
   (520 Hz). Silencio recordado en `nexo.chatMuted`.
7. **Privacidad.** El chat solo muestra el nombre del candidato a la organización de la vacante. Los datos de contacto
   los comparte el usuario de forma explícita. Los logs redactan `*.text`.
8. **Archivos seguros.** El nombre se sanea (sin rutas, C0/C1 ni caracteres bidi `\p{Cf}`) y siempre termina con la
   extensión del tipo detectado (`CV.bat` en texto → `CV.bat.txt`). `filename*` se codifica según RFC 5987. Las rutas de
   CV e importación rechazan imágenes.
9. **Abuso y cuotas (MVP, una instancia).** Límite por usuario y minuto en memoria del proceso: 20 aperturas, 30 mensajes
   y 10 adjuntos (`429 rate-limited`); máximo 20 adjuntos por conversación (`422`); la respuesta del asistente se trunca
   a 2000 caracteres. Al desplegarse, el límite pasa a API Gateway/WAF.

### Limitaciones aceptadas para el MVP (revisión adversarial 17/12/2026)
- Las listas devuelven las 100 conversaciones más recientes y los 200 mensajes más recientes, sin paginación.
- `GET …/messages` marca como leído (no es idempotente); en v2 será `POST …/read` explícito.
- `jobTitle`, `organizationName` y `candidateName` son una copia del momento de abrir la conversación.
- El nombre del adjunto viaja en el query string (`?fileName=`) y puede aparecer en los logs de acceso; en v2 pasa a un
  encabezado redactado.
- El candidato puede oír el sonido de «mensaje» por la respuesta del asistente si la lista se refresca antes de marcar
  como leído.

## Modelo de datos (migración 0005)

```
chat.conversation (id PK, job_id, organization_id, candidate_id, candidate_user_id, job_title, organization_name,
  candidate_name, status bot|escalated, recruiter_alert_at, candidate_read_at, recruiter_read_at, last_message_at,
  last_message_preview, last_sender, unread_for_candidate, unread_for_recruiter, created_at)
  UNIQUE (job_id, candidate_id) · INDEX (organization_id, last_message_at DESC) · INDEX (candidate_user_id, last_message_at DESC)
chat.message (id PK, conversation_id FK, sender candidate|bot|recruiter|system, sender_user_id, kind text|attachment|contact|escalation,
  text ≤ 2000, attachment jsonb, contact jsonb, created_at) · INDEX (conversation_id, created_at)
chat.attachment (id PK, conversation_id FK, file_name, content_type, kind image|document, size_bytes ≤ 5 MB, data bytea, created_at)
```
