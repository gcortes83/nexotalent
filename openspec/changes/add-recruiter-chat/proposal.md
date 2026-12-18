# Change: add-recruiter-chat

**Estado:** implementado · **Solicitado por:** product owner (17/12/2026). Decisiones confirmadas en la sesión:
bot determinista (sin LLM), una conversación por vacante, polling y adjuntos en la base de datos.

## Por qué
El candidato no tiene un canal para resolver dudas sobre una vacante ni sobre su proceso, y el reclutador no se entera
cuando alguien necesita hablar con una persona. Un chat con un asistente que responde lo frecuente y que escala a un
humano con `#Reclutador` reduce el *ghosting* sin abrir el alcance a un copiloto con LLM.

## Qué cambia
1. **Conversación por vacante** entre el candidato y la organización de la vacante. El candidato la abre desde el detalle
   de la vacante (publicada o a la que ya se postuló) o desde el widget del chat; el reclutador ve las de su organización.
2. **Asistente determinista** (sin LLM ni RAG): responde con los datos reales de la vacante (salario, modalidad, skills,
   posiciones), el estatus de la postulación del candidato y un FAQ del proceso. Nunca toma decisiones de contratación ni
   habla de atributos protegidos; ante lo que no sabe, sugiere `#Reclutador`.
3. **Escalamiento con `#Reclutador`** (también `#Recruiter` en inglés): el mensaje del candidato deja una alerta en el chat
   del reclutador; desde ese momento el asistente deja de responder en esa conversación (atiende una persona).
4. **Mensajes de texto, imágenes (PNG, JPG, WEBP), documentos (PDF, TXT) y datos de contacto** (nombre, correo, teléfono).
   Adjuntos de hasta 5 MB validados por *magic bytes*.
5. **Widget flotante** abajo a la derecha (mock en `docs/chat/`): botón con contador de no leídos, burbuja de bienvenida
   descartable, lista de conversaciones y conversación con la marca de agua «#Reclutador».
6. **Sonidos distintos**: uno para **notificación** (alerta `#Reclutador` en el lado del reclutador) y otro para
   **mensaje nuevo**. Generados con Web Audio API (sin archivos de audio). Respeta un botón de silencio.
7. **Polling** cada 4 s (mismo enfoque que las notificaciones; WebSocket en v2).

## Fuera de alcance
Respuestas con LLM o RAG, chat en tiempo real por WebSocket/SSE, notificaciones push o por correo de mensajes del chat,
antivirus de adjuntos (v2 con S3 + escaneo), edición o borrado de mensajes, chat entre reclutadores.

## Impacto
- Migración expand-only `0005_recruiter_chat.sql` (esquema `chat`: `conversation`, `message`, `attachment`).
- OpenAPI 0.3.0: `/v1/chat/**`. `apps/web/src/api/types.ts` sincronizado.
- Puerto nuevo `ChatRepo` (`src/ports.ts`) con adaptadores en memoria y PostgreSQL.
- `MATCH_MODEL_VERSION` sin cambio: el chat no toca el match.
- `AGENTS.md`: el chat con asistente determinista sale de «fuera de alcance»; RAG/copiloto sigue fuera.
