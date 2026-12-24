# Delta · platform-hardening

## ADDED Requirements

### Requirement: Configuración segura por defecto
Sin variables explícitas, la API SHALL arrancar con el login de demo y la bandeja de correos simulados deshabilitados.

#### Scenario: Valores por defecto
- **GIVEN** un entorno que solo define `JWT_SECRET`
- **WHEN** se carga la configuración
- **THEN** `DEMO_AUTH` y `DEV_EMAILS` son `false`, `AUTH_RATE_LIMIT_MAX` es 10 y `TRUST_PROXY` está vacío

#### Scenario: La bandeja no depende del login de demo
- **GIVEN** `DEMO_AUTH=true` y `DEV_EMAILS=false`
- **WHEN** se pide `GET /v1/dev/emails` o `GET /v1/dev/emails/0/html`
- **THEN** responde `404`
- **AND** con `DEMO_AUTH=false`, `DEV_EMAILS=true` y `EMAIL_PROVIDER=log` responde `200`

### Requirement: Límite de intentos de autenticación
Login, login de demo y registros SHALL limitarse a `AUTH_RATE_LIMIT_MAX` peticiones por IP, ruta y minuto.

#### Scenario: Se supera el límite
- **GIVEN** un límite de 3 y 3 logins fallidos desde la misma IP
- **WHEN** llega el cuarto intento, aunque la contraseña sea correcta
- **THEN** responde `429` en `application/problem+json` con código `rate-limited` y cabecera `Retry-After`
- **AND** otra IP y las rutas que no son de autenticación siguen respondiendo

#### Scenario: Cabecera X-Forwarded-For
- **GIVEN** `TRUST_PROXY` vacío, o una conexión que no viene de un proxy de la lista
- **WHEN** un cliente cambia `X-Forwarded-For` en cada intento
- **THEN** el límite se aplica igual
- **AND** si la conexión viene de un proxy de la lista, se cuenta por la IP que este añadió (la última), no por las que envía
  el cliente

### Requirement: Cabeceras de seguridad en la API
Toda respuesta de la API SHALL incluir `X-Content-Type-Options: nosniff`, protección contra *framing* y una CSP
restrictiva, sin sustituir las CSP propias de los adjuntos del chat ni de la vista previa de correos.

#### Scenario: Respuesta JSON y error
- **WHEN** se pide `/health` o una ruta inexistente
- **THEN** ambas incluyen las cabeceras y una CSP con `default-src 'none'`

### Requirement: Contrato navegable y fiel
La API SHALL publicar el contrato en `GET /docs`, y el contrato SHALL describir todas las rutas `/v1` y `/health`.

#### Scenario: Contrato y rutas coinciden
- **WHEN** se comparan las rutas registradas con `api/openapi.yaml`
- **THEN** no falta ni sobra ninguna
- **AND** el ejemplo de `POST /v1/auth/login` del contrato inicia sesión con los datos de demo

### Requirement: Seed solo con permiso explícito en producción
#### Scenario: Imagen de producción sin permiso
- **GIVEN** `NODE_ENV=production` sin `ALLOW_DEMO_SEED=true`
- **WHEN** se ejecuta `db.js seed`
- **THEN** falla sin conectarse a la base de datos

### Requirement: SPA servida por la API (demo en un contenedor)
#### Scenario: WEB_DIST configurado
- **GIVEN** `WEB_DIST` apunta a una compilación de la web
- **WHEN** el navegador pide `/` o una ruta de la SPA como `/jobs/job_x`
- **THEN** recibe `index.html` con una CSP que permite los scripts propios
- **AND** una ruta `/v1` inexistente sigue respondiendo `404` JSON
