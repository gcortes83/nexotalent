# Delta · recruiter-chat (capacidad nueva)

## ADDED Requirements

### Requirement: Conversación por vacante
`POST /v1/chat/conversations` SHALL abrir (o reutilizar) la conversación del candidato con la organización de una vacante
publicada o de una vacante a la que ya se postuló. Al crearla, el asistente MUST enviar un mensaje de bienvenida que
mencione `#Reclutador`. Solo el candidato dueño y los reclutadores de esa organización MUST poder leerla; cualquier otro
usuario recibe `404`.

#### Scenario: Abrir dos veces la misma vacante
- **GIVEN** una candidata con sesión y una vacante publicada
- **WHEN** abre la conversación dos veces
- **THEN** recibe la misma conversación, con un solo mensaje de bienvenida del asistente

#### Scenario: Vacante en borrador
- **WHEN** la candidata intenta abrir la conversación de una vacante en borrador a la que no se postuló
- **THEN** recibe `404`

#### Scenario: Otra organización
- **GIVEN** una conversación con una vacante de Fintech
- **WHEN** un reclutador de Retail consulta sus mensajes
- **THEN** recibe `404`

### Requirement: Asistente determinista
Mientras la conversación no esté escalada, cada mensaje de texto del candidato SHALL recibir una respuesta del asistente
calculada por reglas a partir de la vacante, la postulación del candidato y un FAQ del proceso, en el idioma pedido
(`es` | `en`). El asistente MUST NOT afirmar decisiones de contratación ni usar atributos protegidos; ante una pregunta que
no reconoce MUST sugerir `#Reclutador`.

#### Scenario: Pregunta de salario
- **GIVEN** una vacante con salario de US$4,000 a US$5,500 al mes
- **WHEN** la candidata pregunta «¿cuál es el sueldo?»
- **THEN** el asistente responde con ese rango en USD mensuales

#### Scenario: Estatus de su postulación
- **GIVEN** una candidata postulada en estatus `in_review`
- **WHEN** pregunta «¿cómo va mi proceso?»
- **THEN** el asistente responde que su postulación está «En revisión»

#### Scenario: Decisión de contratación
- **WHEN** la candidata pregunta «¿me van a contratar?»
- **THEN** el asistente aclara que la decisión la toma siempre una persona y no promete un resultado

#### Scenario: Pregunta desconocida
- **WHEN** la candidata escribe algo que el asistente no reconoce
- **THEN** el asistente sugiere escribir `#Reclutador`

### Requirement: Escalamiento con #Reclutador
Un mensaje del candidato que mencione `#Reclutador` (o `#Recruiter`), sin distinguir mayúsculas, SHALL escalar la
conversación: estado `escalated`, mensaje del sistema y alerta para los reclutadores de la organización
(`needsRecruiter = true` hasta que un reclutador lea la conversación). Desde el escalamiento el asistente MUST dejar de
responder. Un mensaje del reclutador también deja la conversación en `escalated`.

#### Scenario: El candidato pide un reclutador
- **WHEN** la candidata escribe «Quiero hablar con #reclutador»
- **THEN** la conversación queda `escalated`, se agrega un mensaje del sistema y el asistente no responde
- **AND** en la lista del reclutador la conversación aparece con `needsRecruiter = true`

#### Scenario: El reclutador atiende
- **GIVEN** una conversación escalada
- **WHEN** el reclutador abre sus mensajes
- **THEN** `needsRecruiter` pasa a `false` y su contador de no leídos queda en 0

### Requirement: Adjuntos y datos de contacto
`POST /v1/chat/conversations/{id}/attachments` SHALL aceptar imágenes PNG, JPG o WEBP y documentos PDF o TXT de hasta 5 MB.
El tipo MUST validarse por *magic bytes* y coincidir con el `Content-Type`; si no, `422`. El nombre del archivo MUST
sanearse. `GET /v1/chat/attachments/{id}` SHALL devolverlo solo a los participantes, con `X-Content-Type-Options: nosniff`.
Los mensajes de tipo `contact` SHALL llevar nombre, correo válido y teléfono opcional.

#### Scenario: Imagen válida
- **WHEN** la candidata adjunta un PNG
- **THEN** se crea un mensaje `attachment` con `kind = image` que el reclutador puede descargar

#### Scenario: Archivo disfrazado
- **WHEN** se sube un archivo con `Content-Type: image/png` cuyo contenido no es PNG
- **THEN** recibe `422` y no se guarda nada

### Requirement: Contadores, alertas y sonidos
`GET /v1/chat/conversations` SHALL devolver, para quien consulta, el total de mensajes no leídos y las conversaciones que
piden reclutador. La web SHALL reproducir un sonido de **notificación** cuando aparece una alerta `#Reclutador` nueva y un
sonido distinto de **mensaje nuevo** cuando llegan mensajes sin alerta; MUST respetar el silencio elegido por el usuario.

#### Scenario: Sonido de alerta frente a mensaje
- **GIVEN** un reclutador con el widget abierto
- **WHEN** llega una conversación con `needsRecruiter = true` que no había visto
- **THEN** suena la alerta de notificación, no la de mensaje
