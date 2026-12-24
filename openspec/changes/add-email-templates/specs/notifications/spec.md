# Delta · notifications

## ADDED Requirements

### Requirement: Correo con plantilla HTML
Cada aviso que amerita correo SHALL enviarse por el puerto `EmailSender` con `subject`, `text` y `html`. El HTML MUST
incluir el nombre de la persona, el título y el cuerpo del aviso, un botón de acción absoluto basado en `APP_URL` (solo `http`/`https`; otro esquema usa la URL por defecto) y el pie
«La IA orienta; las decisiones de contratación siempre son humanas». Todo dato dinámico MUST escaparse y el HTML MUST NOT
contener `<script>`, imágenes remotas ni píxeles de rastreo.

#### Scenario: Preselección
- **GIVEN** una candidata «Ana Ejemplo» postulada a «Backend Engineer Node.js»
- **WHEN** el reclutador la pasa a `shortlisted`
- **THEN** recibe un correo con asunto «NexoTalent · ¡Fuiste preseleccionado!», texto y HTML con su nombre, la vacante y el
  botón **Ver mi postulación** que apunta a `{APP_URL}/c/dashboard`

#### Scenario: Vacante cerrada
- **WHEN** la empresa cierra una vacante con postulaciones activas
- **THEN** cada candidata recibe un correo con tono gris (`closed`) y el botón **Explorar vacantes** hacia `{APP_URL}/jobs`

#### Scenario: Datos con HTML
- **GIVEN** un nombre o un título de vacante con `<script>` o `&`
- **WHEN** se genera el correo
- **THEN** el HTML los muestra escapados y no contiene ninguna etiqueta `<script>`

### Requirement: Vista previa de correos simulados
Con `DEV_EMAILS=true` y `EMAIL_PROVIDER=log`, `GET /v1/dev/emails/{index}/html` SHALL devolver el HTML del correo simulado
número `index` (0 = el más reciente) con `Content-Type: text/html`, `X-Content-Type-Options: nosniff` y una CSP que bloquee
scripts. Un índice inexistente, o la bandeja desactivada, MUST responder `404`.

#### Scenario: Ver el último correo
- **GIVEN** que se envió el aviso de preselección
- **WHEN** se abre `/v1/dev/emails/0/html`
- **THEN** se ve el correo con la marca, el título y el botón

#### Scenario: Índice fuera de rango
- **WHEN** se pide `/v1/dev/emails/99/html` con menos de 100 correos
- **THEN** responde `404`
