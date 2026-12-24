# Change: add-email-templates

**Estado:** implementado · **Solicitado por:** product owner (17/12/2026), al revisar F10 de la guía de pruebas: los
correos solo se veían como JSON y como texto plano.

## Por qué
Los avisos por correo (preselección, oferta, contratación, rechazo y vacante cerrada) salían como texto plano
`Hola {nombre}: … — NexoTalent AI`, sin marca, sin botón de acción y sin el recordatorio de que la IA no decide. En modo
`EMAIL_PROVIDER=log` solo se podían revisar como JSON en `GET /v1/dev/emails`.

## Qué cambia
1. **Plantilla HTML por tipo de aviso** (dominio puro `notifications/domain/email-template.ts`): cabecera con la marca,
   saludo, título con el tono del aviso (celebración en selección/oferta/contratación, neutro en rechazo y gris en vacante
   cerrada), cuerpo, botón de acción (**Ver mi postulación** → `/c/dashboard`; **Explorar vacantes** → `/jobs` en vacante
   cerrada) y pie con «La IA orienta; las decisiones de contratación siempre son humanas».
2. **Versión de texto** equivalente (`text`) para clientes sin HTML; el correo se envía *multipart/alternative*.
3. **Seguro por diseño:** todo dato dinámico se escapa; solo CSS en línea, sin imágenes remotas, scripts ni píxeles de
   rastreo; los enlaces usan `APP_URL` (nueva variable, por defecto `http://localhost:5173`; solo `http`/`https`).
4. **Vista previa en desarrollo:** `GET /v1/dev/emails/{index}/html` muestra el correo simulado ya renderizado
   (solo con `DEV_EMAILS=true` y `EMAIL_PROVIDER=log`), con CSP que bloquea scripts.

## Fuera de alcance
Plantillas por idioma del usuario (el correo sale en español, como hasta hoy), preferencias de envío, imágenes alojadas,
proveedor de correo en la nube (SES en v2) y correos del chat.

## Impacto
- `EmailMessage` gana `html?: string`; el puerto `EmailSender` no cambia de forma.
- `Deps.appUrl` opcional; `APP_URL` en `config.ts` y `docker-compose.yml`.
- OpenAPI 0.3.1: documenta `GET /v1/dev/emails` y `GET /v1/dev/emails/{index}/html` (etiqueta Dev). La web no los consume.
- Sin migraciones. `MATCH_MODEL_VERSION` sin cambio.
