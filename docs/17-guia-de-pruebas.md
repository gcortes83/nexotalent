# 17 · Guía para probar la aplicación

Cómo probar a mano, en el navegador y con la API, todos los flujos del núcleo MVP: credenciales, datos de prueba,
payloads y capturas de pantalla de cada paso. Lo que ya funciona en código está en
[16 · Funcionalidades operativas](16-funcionalidades-operativas.md).

## Flujos principales

| # | Flujo | Cuenta | Empieza en | Cómo probarlo |
|---|---|---|---|---|
| F1 | Explorar vacantes con filtros, urgentes y detalle | Sin sesión | `/jobs` | [Ver F1](#f1) |
| F2 | Registro y login (contraseña y demo) | Nueva o sembrada | `/login` | [Ver F2](#f2) |
| F3 | Empleador crea y publica una vacante | Empleador nuevo | `/registro/empleador` | [Ver F3](#f3) |
| F4 | Candidata sube su CV y confirma skills | Candidata nueva | `/registro/candidato` | [Ver F4](#f4) |
| F5 | Match explicable (score, radares, fortalezas y brechas) y postulación | Candidata | `/jobs/:jobId` | [Ver F5](#f5) |
| F6 | Reclutador cambia el estatus y la candidata recibe la notificación | Empleador + candidata | `/e/jobs/:jobId` | [Ver F6](#f6) |
| F7 | Importar vacantes por CSV / JSON / PDF | Empleador | `/e/importar` | [Ver F7](#f7) |
| F8 | Cerrar vacante (soft delete) y avisar a postulantes | Empleador + candidata | `/e/vacantes` | [Ver F8](#f8) |
| F9 | Dashboards con stepper y postulaciones estancadas a 3/5 días | Ana · Rita (demo) | `/c/dashboard` · `/e/dashboard` | [Ver F9](#f9) |
| F10 | Idioma ES/EN, diseño responsivo y correos con plantilla | Cualquiera | `/?lang=en` | [Ver F10](#f10) |
| F11 | Chat con el reclutador: asistente, `#Reclutador`, adjuntos, contacto y sonidos | Ana + Rubén (demo) | `/jobs/job_backend_node` | [Ver F11](#f11) |

Orden recomendado para una demo completa: **F1 → F3 → F4 → F5 → F6 → F8 → F11**. Ese recorrido usa cuentas nuevas y no
depende de los datos sembrados.

---

## Antes de empezar

| Paso | Comando | Notas |
|---|---|---|
| 1. Primera vez | `make setup` | Instala dependencias, crea los `.env`, levanta las bases y migra |
| 2a. Levantar sin base de datos | `make start-memory` | **Recomendado para probar:** datos de demo limpios en cada arranque |
| 2b. Levantar con PostgreSQL | `make start` | Para volver a los datos iniciales: `make db-seed` |
| 2c. Todo en Docker | `make docker-up` | Web en http://localhost:8080 y correos en Mailpit (http://localhost:8025) |
| 3. Detener | `make stop` (o `make docker-down`) | |

| Servicio | URL local |
|---|---|
| Web | http://localhost:5173 |
| API | http://localhost:4000 (salud: http://localhost:4000/health) |
| Correos simulados | Bandeja JSON: http://localhost:4000/v1/dev/emails · vista del correo: http://localhost:4000/v1/dev/emails/0/html (`EMAIL_PROVIDER=log` y `DEV_EMAILS=true`) |
| Contrato de la API | http://localhost:4000/docs |

---

## Credenciales

Todos los datos son **sintéticos** (`@example.com`). Las cuentas sembradas usan la contraseña **`Demo1234`**; también
entran sin contraseña desde http://localhost:5173/login?demo=1.

| Correo | Nombre | Rol | Pestaña de login | Úsala para |
|---|---|---|---|---|
| `candidata@example.com` | Ana Ejemplo | Candidata con skills | Candidato | Radar, score, postulaciones y stepper |
| `nueva@example.com` | Sofía Demo | Candidata sin skills | Candidato | Subir CV → confirmar skills → postular |
| `candidato@example.com` | Luis Prueba | Candidato Java | Candidato | Postulación estancada (6 días) |
| `valeria@example.com` · `diego@example.com` · `mariana@example.com` · `jorge@example.com` | Valeria, Diego, Mariana, Jorge | Candidatos con skills técnicas y soft skills | Candidato | Perfiles completos |
| `reclutador@example.com` | Rubén Reclutador | Reclutador · Fintech Ejemplo | Empleador | Candidatos por match y cambio de estatus |
| `reclutadora@example.com` | Rita Retail | Reclutadora · Retail Ejemplo | Empleador | Postulaciones estancadas a 3/5 días |
| `salud@` · `logistica@` · `edtech@` · `banca@` · `agro@` · `turismo@example.com` | Sara, Leo, Eva, Bruno, Alma, Tomás | Reclutadores de las demás organizaciones | Empleador | Gestionar sus vacantes |

**Cuentas nuevas:** los flujos F3–F8 crean cuentas propias. Usa un correo distinto en cada prueba (por ejemplo,
`carla-01@example.com`) y una contraseña de al menos 8 caracteres con letras y números (por ejemplo, `Segura123`).

---

## Datos de prueba

| Dato | Valor |
|---|---|
| Vacantes publicadas | 100 en 6 países, 18 urgentes 🔥, salarios en USD mensuales |
| Vacante para ver el radar de Ana | `job_backend_node` · Backend Engineer Node.js (http://localhost:5173/jobs/job_backend_node) |
| Búsqueda con resultados | `python fintech` (encuentra «Data Scientist») |
| Filtros de ejemplo | Remoto + Senior → 14 vacantes; + AWS → 9 vacantes |
| Skills disponibles | `GET /v1/skills` (técnicas y soft skills) |

**CV de ejemplo** (pégalo en «Pega el texto de tu CV» o guárdalo como `cv.txt` para subirlo):

```text
Carla Candidata — QA Engineer.
Experiencia avanzada en testing automatizado con Playwright y TypeScript.
Uso diario de SQL y Git; nociones de Docker. Inglés intermedio. Buena comunicación y trabajo en equipo.
```

**CSV de vacantes** (guárdalo como `vacantes.csv`; la fila 2 falla a propósito porque no tiene descripción):

```csv
externalId,title,description,seniority,modality,country,city,salaryMin,salaryMax,currency,positions,skills
DEMO-1,Data Engineer,"Pipelines de datos batch y streaming.",senior,remote,MX,,4500,5500,USD,1,"Python:4:must;SQL:4"
DEMO-2,Sin descripción,,mid,remote,MX,,,,USD,1,SQL:3
```

**JSON de vacantes** (`CanonicalJob`):

```json
[
  {
    "externalId": "DEMO-3",
    "title": "Gerente de tienda",
    "description": "Liderazgo de tienda.",
    "seniority": "lead",
    "location": { "country": "MX", "modality": "onsite" },
    "positions": 1,
    "skills": ["Liderazgo"]
  }
]
```

---

## Flujos paso a paso

Cada flujo trae los pasos en la web, el resultado esperado, las capturas y el equivalente con la API.

<a id="f1"></a>
### F1 · Explorar vacantes con filtros, urgentes y detalle

**Cuenta:** ninguna.

1. Abre http://localhost:5173/ y pulsa **Ver vacantes**.
2. En el panel **Filtros** marca **Remoto** y **Senior**: la URL cambia (`?modality=remote&seniority=senior`) y el conteo se actualiza.
3. Pulsa **Limpiar todo** y marca **Solo vacantes urgentes**: aparecen 18 vacantes con la marca 🔥 Urgente.
4. Abre cualquier vacante sin sesión: el detalle invita a crear cuenta o iniciar sesión para postular.

**Resultado esperado:** los filtros se conservan al recargar (la URL es compartible) y cada opción muestra su conteo.

| Landing | Vacantes | Filtros Remoto + Senior |
|---|---|---|
| ![Landing](img/pruebas/01-landing.png) | ![Vacantes](img/pruebas/05-vacantes.png) | ![Filtros](img/pruebas/06-vacantes-filtros.png) |

| Solo urgentes | Detalle sin sesión |
|---|---|
| ![Urgentes](img/pruebas/07-vacantes-urgentes.png) | ![Detalle sin sesión](img/pruebas/08-detalle-sin-sesion.png) |

**API:**

```bash
# Búsqueda con filtros (público)
curl -s "http://localhost:4000/v1/jobs?q=python&modality=remote&seniority=senior&urgent=true&sort=salary_desc&page=1&pageSize=10"
# Detalle
curl -s http://localhost:4000/v1/jobs/job_backend_node
```

Parámetros de `GET /v1/jobs`: `q`, `modality` (`onsite,hybrid,remote`), `seniority` (`junior,mid,senior,lead`), `country`
(ISO de 2 letras), `skills`, `minSalary`, `urgent` (`true|false`), `sort`, `page`, `pageSize`. Los valores múltiples van
separados por comas. Respuesta: `{ items, total, page, pageSize, facets: { modality, seniority, country, skills, salary, urgent } }`.

<a id="f2"></a>
### F2 · Registro y login

**Cuenta:** cualquiera de la tabla de credenciales.

1. Abre http://localhost:5173/login. Elige la pestaña **Candidato** o **Empleador**, escribe el correo y `Demo1234`.
2. Para entrar sin contraseña abre http://localhost:5173/login?demo=1 y elige una cuenta.
3. Prueba el caso de error: una cuenta de empleador en la pestaña Candidato devuelve «Correo o contraseña incorrectos…».

**Resultado esperado:** la candidata llega a `/c/dashboard` y el empleador a `/e/dashboard`. Un candidato que abre
`/e/dashboard` (o al revés) es redirigido a su propio portal.

| Login con contraseña | Login de demo |
|---|---|
| ![Login](img/pruebas/03-login.png) | ![Login demo](img/pruebas/04-login-demo.png) |

**API:**

```bash
# Login con contraseña: kind = candidate | employer
curl -s -X POST http://localhost:4000/v1/auth/login \
  -H 'content-type: application/json' \
  -d '{"email":"reclutador@example.com","password":"Demo1234","kind":"employer"}'

# Login de demo (solo con DEMO_AUTH=true)
curl -s -X POST http://localhost:4000/v1/auth/demo-login \
  -H 'content-type: application/json' \
  -d '{"email":"candidata@example.com"}'

# Guarda el token para las siguientes llamadas
TOKEN=$(curl -s -X POST http://localhost:4000/v1/auth/demo-login -H 'content-type: application/json' \
  -d '{"email":"candidata@example.com"}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).token')
curl -s http://localhost:4000/v1/me -H "authorization: Bearer $TOKEN"
```

Error esperado con credenciales inválidas (RFC 9457):

```json
{
  "type": "https://nexotalent.example.com/problems/invalid-credentials",
  "title": "Correo o contraseña incorrectos. Verifica también el tipo de cuenta (candidato o empleador).",
  "status": 401,
  "instance": "/v1/auth/login"
}
```

<a id="f3"></a>
### F3 · El empleador crea y publica una vacante

**Cuenta:** empleador nuevo.

1. Abre http://localhost:5173/registro/empleador. Llena empresa, nombre, correo de trabajo y contraseña; acepta el aviso
   de privacidad y pulsa **Crear cuenta de empleador**.
2. En **Mis vacantes** pulsa **＋ Nueva vacante**.
3. Llena título (por ejemplo, «QA Automation»), descripción y seniority **Mid**. Agrega las skills **Testing
   automatizado** (marca **Obligatoria**), **TypeScript** y **SQL**, y la soft skill **Comunicación**.
4. Pulsa **Publicar vacante**.

**Resultado esperado:** la vacante aparece en **Mis vacantes** con estatus **Publicada** y en el catálogo público.

| Registro de empleador | Nueva vacante | Mis vacantes |
|---|---|---|
| ![Registro empleador](img/pruebas/09-registro-empleador.png) | ![Nueva vacante](img/pruebas/10-nueva-vacante.png) | ![Mis vacantes](img/pruebas/11-mis-vacantes.png) |

**API:**

```bash
# Registro (crea la organización; el usuario queda como employer_admin)
curl -s -X POST http://localhost:4000/v1/auth/register/employer \
  -H 'content-type: application/json' \
  -d '{"companyName":"Logística Demo","fullName":"Elena Empleadora","email":"empresa-01@example.com","password":"Segura123","acceptPrivacy":true}'

# Crear vacante como borrador (añade "publish": true para publicarla de una vez)
curl -s -X POST http://localhost:4000/v1/employer/jobs \
  -H "authorization: Bearer $EMP_TOKEN" -H 'content-type: application/json' \
  -d '{"title":"QA Automation","description":"Pruebas automatizadas end to end.","seniority":"mid","modality":"remote","country":"MX","positionsTotal":1,"skills":[{"name":"Testing automatizado","level":3,"mustHave":true},{"name":"SQL","level":3}]}'

# Publicar, editar y listar
curl -s -X POST http://localhost:4000/v1/employer/jobs/$JOB_ID/publish -H "authorization: Bearer $EMP_TOKEN"
curl -s -X PUT  http://localhost:4000/v1/employer/jobs/$JOB_ID -H "authorization: Bearer $EMP_TOKEN" -H 'content-type: application/json' -d '{ …mismo cuerpo…, "positionsTotal": 2 }'
curl -s http://localhost:4000/v1/employer/jobs -H "authorization: Bearer $EMP_TOKEN"
```

Respuestas esperadas: `201` con `status: "draft"` al crear; `status: "published"` al publicar; `404` si otra
organización consulta la vacante; `403` si una candidata intenta crearla.

<a id="f4"></a>
### F4 · La candidata sube su CV y confirma skills

**Cuenta:** candidata nueva (o `nueva@example.com`).

1. Abre http://localhost:5173/registro/candidato, llena nombre, correo y contraseña, acepta el aviso de privacidad y
   pulsa **Crear cuenta de candidato**.
2. En **Mi perfil** elige seniority **Mid** y pulsa **Guardar mis datos**.
3. Sube `cv.txt` en **Sube tu CV** (también acepta PDF y MD) o pega el texto y pulsa **✦ Extraer skills con IA**.
4. Revisa las skills propuestas (✦): ajusta el nivel, desmarca o agrega; las soft skills aparecen en verde.
5. Pulsa **Confirmar N skills**.

**Resultado esperado:** mensaje «Skills confirmadas. Tu match se recalculó.». Hasta que las confirmes, las skills
propuestas **no cuentan** para el match.

| Registro de candidata | Skills propuestas por la IA | Skills confirmadas |
|---|---|---|
| ![Registro candidata](img/pruebas/12-registro-candidato.png) | ![Skills propuestas](img/pruebas/13-skills-propuestas.png) | ![Skills confirmadas](img/pruebas/14-skills-confirmadas.png) |

**API:**

```bash
curl -s -X POST http://localhost:4000/v1/auth/register/candidate \
  -H 'content-type: application/json' \
  -d '{"fullName":"Carla Candidata","email":"carla-01@example.com","password":"Segura123","acceptPrivacy":true}'

# Datos del perfil
curl -s -X PUT http://localhost:4000/v1/candidates/me \
  -H "authorization: Bearer $CAND_TOKEN" -H 'content-type: application/json' \
  -d '{"fullName":"Carla Candidata","headline":"QA","seniority":"mid","country":"MX","preferredModalities":["remote"],"salaryExpectation":2800}'

# CV como texto → devuelve proposedSkills (sin confirmar)
curl -s -X POST http://localhost:4000/v1/candidates/me/resume \
  -H "authorization: Bearer $CAND_TOKEN" -H 'content-type: application/json' \
  -d '{"text":"Experiencia avanzada en testing automatizado, TypeScript y SQL. Git diario."}'

# CV como archivo (text/plain, text/markdown o application/pdf)
curl -s -X POST http://localhost:4000/v1/candidates/me/resume/file \
  -H "authorization: Bearer $CAND_TOKEN" -H 'content-type: text/plain' --data-binary @cv.txt

# Confirmar skills (skillId de proposedSkills; level de 1 a 5)
curl -s -X PUT http://localhost:4000/v1/candidates/me/skills \
  -H "authorization: Bearer $CAND_TOKEN" -H 'content-type: application/json' \
  -d '{"skills":[{"skillId":"<skillId>","level":4},{"skillId":"<skillId>","level":3}]}'
```

<a id="f5"></a>
### F5 · Match explicable y postulación

**Cuenta:** la candidata de F4 (o Ana, `candidata@example.com`, en `job_backend_node`).

1. En **Vacantes** busca la vacante creada en F3 y ábrela.
2. Revisa **Tu match**: el score, el resumen, **Fortalezas**, **Brechas** y los dos radares (skills técnicas y soft
   skills, vacante vs. tú).
3. Pulsa **Postular**. Luego **Ver mi postulación** muestra el stepper en «Enviada».

**Resultado esperado:** el score cambia solo con skills confirmadas, la nota «La IA no decide…» siempre es visible y
una segunda postulación a la misma vacante se rechaza.

| Detalle con match y radares | Postulación enviada | Dashboard con stepper |
|---|---|---|
| ![Detalle con match](img/pruebas/15-detalle-match.png) | ![Postulación](img/pruebas/16-postulacion.png) | ![Dashboard candidata](img/pruebas/17-dashboard-candidata.png) |

**API:**

```bash
# Match (incluye ETag; repetir con If-None-Match devuelve 304)
curl -s -i http://localhost:4000/v1/jobs/job_backend_node/match -H "authorization: Bearer $TOKEN"
curl -s -i http://localhost:4000/v1/jobs/job_backend_node/match -H "authorization: Bearer $TOKEN" -H 'if-none-match: "<etag>"'

# Postular: 201; una segunda vez: 409
curl -s -X POST http://localhost:4000/v1/jobs/$JOB_ID/applications -H "authorization: Bearer $CAND_TOKEN"

# Dashboard de la candidata (postulaciones + stepper + 3 recomendadas)
curl -s http://localhost:4000/v1/bff/candidate/dashboard -H "authorization: Bearer $CAND_TOKEN"
```

Fragmento de respuesta del match (Ana en `job_backend_node`):

```json
{
  "candidateId": "cand_ana",
  "jobId": "job_backend_node",
  "modelVersion": "match-v1",
  "score": 0.8436,
  "scorePercent": 84,
  "factors": { "skillCoverage": 0.9583, "semanticSimilarity": 0.5412, "seniorityFit": 1, "preferenceFit": 1, "mustHavePenalty": 0 },
  "radar": [{ "axis": "Lenguajes", "required": 4, "candidate": 5 }, { "axis": "Cloud", "required": 3, "candidate": 2 }],
  "strengths": ["TypeScript", "Node.js", "PostgreSQL", "Testing automatizado", "Inglés"],
  "gaps": [{ "skill": "AWS", "required": 3, "candidate": 2, "mustHave": false }],
  "missingMustHaves": []
}
```

<a id="f6"></a>
### F6 · El reclutador cambia el estatus y la candidata recibe la notificación

**Cuenta:** el empleador de F3 y después la candidata de F4.

1. Entra como empleador. En **Mis vacantes** pulsa **Candidatos** en la vacante de F3.
2. La lista está ordenada por match y solo ofrece las transiciones válidas. Pulsa **En revisión** y luego **Preseleccionado**.
3. Sal y entra como la candidata: aparece el toast **¡Fuiste preseleccionado!**.
4. En **Mi perfil**, la vacante muestra la marca **Seleccionado**.

**Resultado esperado:** la IA nunca pasa a nadie a `rejected` ni a `hired`; solo una persona puede hacerlo. El stepper
de la candidata refleja cada cambio y sale un correo (ver F10).

| Dashboard del empleador | Candidatos por match | Estatus actualizado |
|---|---|---|
| ![Dashboard empleador](img/pruebas/18-dashboard-empleador.png) | ![Candidatos por match](img/pruebas/19-candidatos-por-match.png) | ![Cambio de estatus](img/pruebas/20-cambio-estatus.png) |

| Toast de preselección | Marca «Seleccionado» |
|---|---|
| ![Toast](img/pruebas/21-toast-preseleccion.png) | ![Marca seleccionado](img/pruebas/22-marca-seleccionado.png) |

**API:**

```bash
# Candidatos de la vacante, ordenados por match
curl -s http://localhost:4000/v1/jobs/$JOB_ID/applications -H "authorization: Bearer $EMP_TOKEN"

# Cambiar estatus: If-Match con la versión actual es obligatorio
curl -s -X PATCH http://localhost:4000/v1/applications/$APP_ID/status \
  -H "authorization: Bearer $EMP_TOKEN" -H 'content-type: application/json' -H 'if-match: "1"' \
  -d '{"status":"in_review"}'
curl -s -X PATCH http://localhost:4000/v1/applications/$APP_ID/status \
  -H "authorization: Bearer $EMP_TOKEN" -H 'content-type: application/json' -H 'if-match: "2"' \
  -d '{"status":"shortlisted"}'

# Notificaciones de la candidata
curl -s "http://localhost:4000/v1/notifications?unread=true" -H "authorization: Bearer $CAND_TOKEN"
curl -s -X POST http://localhost:4000/v1/notifications/read-all -H "authorization: Bearer $CAND_TOKEN"   # 204

# Retiro por la candidata (queda terminal)
curl -s -X POST http://localhost:4000/v1/applications/$APP_ID/withdraw -H "authorization: Bearer $CAND_TOKEN"
```

| Caso | Respuesta |
|---|---|
| Sin `If-Match` | `428` |
| Versión vieja en `If-Match` | `412` |
| Transición inválida (por ejemplo, saltar etapas) | `409` con `from` y `to` |
| Reclutador de otra organización | `404` |

Estatus que puede fijar el reclutador: `in_review`, `shortlisted`, `interview_scheduled`, `interview_done`, `offer`, `hired`, `rejected`.

<a id="f7"></a>
### F7 · Importar vacantes por CSV / JSON / PDF

**Cuenta:** cualquier empleador.

1. Abre **Importar** (http://localhost:5173/e/importar).
2. Elige `vacantes.csv` (sección [Datos de prueba](#datos-de-prueba)) y pulsa **⇪ Importar**.
3. Revisa el reporte: «1 creadas · 0 actualizadas · 1 con errores» y el detalle **Fila 2: …**.
4. Importa el mismo archivo otra vez: ahora cuenta como **actualizada** (upsert por `externalId`).

| Reporte de importación |
|---|
| ![Importar CSV](img/pruebas/23-importar-csv.png) |

**API:**

```bash
curl -s -X POST "http://localhost:4000/v1/employer/jobs/imports?format=csv" \
  -H "authorization: Bearer $EMP_TOKEN" -H 'content-type: text/csv' --data-binary @vacantes.csv

curl -s -X POST "http://localhost:4000/v1/employer/jobs/imports?format=json" \
  -H "authorization: Bearer $EMP_TOKEN" -H 'content-type: application/json' --data-binary @vacantes.json
```

Respuesta esperada: `{ "created": 1, "updated": 0, "errors": [{ "row": 2, … }] }`. Una moneda distinta de `USD` se
rechaza en el reporte de esa fila.

<a id="f8"></a>
### F8 · Cerrar vacante y avisar a postulantes

**Cuenta:** el empleador de F3 y después la candidata de F4.

1. En **Mis vacantes** pulsa **Cerrar vacante** en la vacante de F3 y confirma.
2. Aparece «Avisamos a 1 candidato…» y el estatus pasa a **Cerrada**.
3. Entra como la candidata: aparece el toast **Vacante cerrada** y la marca en **Mi perfil**.

**Resultado esperado:** es un soft delete: la vacante sale del catálogo público (`404`) pero queda en el historial de la
candidata. Cerrarla de nuevo devuelve `409`.

| Vacante cerrada | Toast de la candidata |
|---|---|
| ![Vacante cerrada](img/pruebas/24-vacante-cerrada.png) | ![Toast vacante cerrada](img/pruebas/25-toast-vacante-cerrada.png) |

**API:**

```bash
curl -s -X POST http://localhost:4000/v1/employer/jobs/$JOB_ID/close -H "authorization: Bearer $EMP_TOKEN"
# → { "status": "closed", "notifiedCandidates": 1, … }
```

<a id="f9"></a>
### F9 · Dashboards con stepper y postulaciones estancadas

**Cuentas:** Ana (`candidata@example.com`) y Rita (`reclutadora@example.com`), desde `/login?demo=1`.

1. Entra como **Ana**: el dashboard muestra sus postulaciones con el stepper y **Recomendadas para ti**.
2. Abre http://localhost:5173/jobs/job_backend_node para ver su radar completo.
3. Entra como **Rita**: **Postulaciones sin movimiento** lista las estancadas a 3 días (aviso) y 5 días (urgente).

**Resultado esperado:** si alguien ya movió esas postulaciones, Rita ve «Todo al día». Para recuperarlas, reinicia
`make start-memory` o ejecuta `make db-seed`.

| Dashboard de Ana | Radar de Ana | Estancadas (Rita) |
|---|---|---|
| ![Dashboard Ana](img/pruebas/26-dashboard-ana.png) | ![Radar Ana](img/pruebas/27-radar-ana.png) | ![Estancadas](img/pruebas/28-estancadas.png) |

**API:**

```bash
curl -s http://localhost:4000/v1/bff/candidate/dashboard -H "authorization: Bearer $TOKEN"       # Ana
curl -s http://localhost:4000/v1/bff/employer/dashboard  -H "authorization: Bearer $RITA_TOKEN"  # Rita
```

<a id="f10"></a>
### F10 · Idioma, diseño responsivo y correos con plantilla

1. **Idioma:** abre http://localhost:5173/?lang=en o usa el selector **ES / EN** al pie de la página; la elección se recuerda.
2. **Responsivo:** reduce la ventana a 390 px (o usa las herramientas de dispositivo del navegador): menú plegable,
   tablas en tarjetas y sin scroll horizontal.
3. **Correos:** después de F6 y F8 se enviaron los avisos «¡Fuiste preseleccionado!» y «Vacante cerrada». Cada correo
   sale con **plantilla HTML** (y su versión de texto plano) por el puerto `EmailSender`:
   - **Sin Docker** (`EMAIL_PROVIDER=log` y `DEV_EMAILS=true`): http://localhost:4000/v1/dev/emails lista la bandeja en JSON (asunto, texto y
     HTML) y http://localhost:4000/v1/dev/emails/0/html muestra el correo **ya renderizado** (`0` = el más reciente,
     `1` = el anterior, etc.).
   - **Con Docker** (`make docker-up`): ábrelos en Mailpit, http://localhost:8025, con las pestañas HTML y Text.

**Resultado esperado del correo:**
- Cabecera con la marca, saludo con el nombre, título del aviso y una línea con la vacante y la empresa.
- Tono según el aviso: **verde** en preselección, oferta y contratación; **morado** en rechazo y otros cambios;
  **gris** en vacante cerrada.
- Botón **Ver mi postulación** (→ `/c/dashboard`) o **Explorar vacantes** (→ `/jobs` en vacante cerrada), con el
  enlace también en texto por si el botón no funciona. Los enlaces usan `APP_URL` (por defecto http://localhost:5173;
  en Docker, http://localhost:8080).
- Pie: «La IA orienta; las decisiones de contratación siempre son humanas».
- Sin imágenes remotas, scripts ni píxeles de rastreo; los datos dinámicos se escapan.

| Landing en inglés | Vista móvil (390 px) |
|---|---|
| ![Landing EN](img/pruebas/02-landing-en.png) | ![Móvil](img/pruebas/29-movil.png) |

| Correo de preselección | Correo de vacante cerrada |
|---|---|
| ![Correo de preselección](img/pruebas/30-correos.png) | ![Correo de vacante cerrada](img/pruebas/37-correo-vacante-cerrada.png) |

```bash
# Bandeja simulada (JSON) y vista previa del correo más reciente
curl -s http://localhost:4000/v1/dev/emails | jq '.items[] | {to, subject}'
curl -s http://localhost:4000/v1/dev/emails/0/html -o correo.html && open correo.html
```

<a id="f11"></a>
### F11 · Chat con el reclutador (asistente, #Reclutador, adjuntos y contacto)

**Cuentas:** Ana (`candidata@example.com`) y Rubén (`reclutador@example.com`), desde `/login?demo=1`. Para oír los dos
sonidos, usa dos navegadores (o una ventana normal y otra privada) con el audio activado.

1. Entra como **Ana**. Abajo a la derecha aparecen el botón del chat y la burbuja de bienvenida, que menciona `#Reclutador`.
2. Abre http://localhost:5173/jobs/job_backend_node y pulsa **💬 Preguntar sobre esta vacante**. Se abre la
   conversación con la bienvenida del asistente.
3. Pregunta **«¿Cuál es el sueldo?»** y **«¿Qué requisitos piden?»**. El asistente responde con los datos reales de la vacante.
   Prueba también «¿Es remoto?», «¿Cuántas vacantes hay?», «¿Cómo va mi proceso?» y «¿Me van a contratar?» (responde que
   decide una persona).
4. Escribe **«Necesito hablar con #Reclutador»**. Aparece el aviso del sistema y el encabezado cambia a «Atiende una
   persona». Desde aquí el asistente deja de responder.
5. Pulsa 📎 y adjunta una imagen (PNG, JPG o WEBP) o un documento (PDF o TXT) de hasta 5 MB. Después pulsa 👤 →
   **Enviar datos** para compartir tus datos de contacto.
6. Entra como **Rubén** en otra ventana. Suena la **notificación** (dos tonos), el contador pulsa y la conversación aparece
   resaltada con «🔔 Pide hablar con un reclutador».
7. Rubén abre la conversación (la alerta se apaga), ve la imagen y el contacto, y responde. En la ventana de Ana suena el
   **mensaje nuevo** (un tono) y sube su contador.
8. Con 🔔 / 🔕 en el encabezado del chat se silencian los sonidos (la preferencia se recuerda).

**Resultado esperado:**
- La conversación es única por vacante: volver a pulsar el botón la reutiliza.
- Rita (otra organización) y Sofía (otra candidata) no ven la conversación: la API les responde `404`.
- Un archivo cuyo contenido no coincide con su tipo (por ejemplo, un texto con `Content-Type: image/png`) se rechaza con `422`.

| Burbuja de bienvenida | Asistente con datos de la vacante | Escalamiento `#Reclutador` |
|---|---|---|
| ![Burbuja del chat](img/pruebas/31-chat-burbuja.png) | ![Asistente](img/pruebas/32-chat-asistente.png) | ![Escalamiento](img/pruebas/33-chat-escalamiento.png) |

| Imagen y datos de contacto | Alerta para el reclutador | Respuesta del reclutador |
|---|---|---|
| ![Adjuntos y contacto](img/pruebas/34-chat-adjuntos-contacto.png) | ![Alerta reclutador](img/pruebas/35-chat-alerta-reclutador.png) | ![Respuesta](img/pruebas/36-chat-respuesta-reclutador.png) |

**API** (`$TOKEN` = candidata, `$REC_TOKEN` = Rubén; tokens como en [F2](#f2)):

```bash
# 1. Abrir (o reutilizar) la conversación de una vacante: 201 la primera vez, 200 después
CNV=$(curl -s -X POST http://localhost:4000/v1/chat/conversations -H "authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' -d '{"jobId":"job_platform","lang":"es"}' \
  | node -pe 'JSON.parse(require("fs").readFileSync(0)).conversation.id')

# 2. Pregunta al asistente → 201 { items: [candidate, bot] }
curl -s -X POST http://localhost:4000/v1/chat/conversations/$CNV/messages -H "authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' -d '{"kind":"text","text":"¿Cuál es el sueldo?","lang":"es"}'
# bot: El salario de «Platform Engineer (AWS)» es de US$4,900 – US$6,500 al mes (bruto mensual).

# 3. Escalar → { items: [candidate/text, system/escalation] }
curl -s -X POST http://localhost:4000/v1/chat/conversations/$CNV/messages -H "authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' -d '{"kind":"text","text":"Quiero hablar con #Reclutador","lang":"es"}'

# 4. Datos de contacto (phone es opcional; un correo inválido → 422)
curl -s -X POST http://localhost:4000/v1/chat/conversations/$CNV/messages -H "authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' -d '{"kind":"contact","contact":{"name":"Sofía Nueva","email":"nueva@example.com"}}'

# 5. Adjunto: el cuerpo es el archivo; Content-Type debe coincidir con su contenido (magic bytes)
printf 'Notas de disponibilidad: lunes a viernes.\n' > notas.txt
curl -s -X POST "http://localhost:4000/v1/chat/conversations/$CNV/attachments?fileName=notas.txt" \
  -H "authorization: Bearer $TOKEN" -H 'content-type: text/plain' --data-binary @notas.txt
curl -s -X POST "http://localhost:4000/v1/chat/conversations/$CNV/attachments?fileName=x.png" \
  -H "authorization: Bearer $TOKEN" -H 'content-type: image/png' --data-binary @notas.txt
# → 422 «El contenido del archivo no coincide con su tipo»

# 6. El reclutador ve la alerta, lee (la alerta se apaga) y responde
curl -s http://localhost:4000/v1/chat/conversations -H "authorization: Bearer $REC_TOKEN"
# → { "needsRecruiterCount": 1, "items": [ { "status": "escalated", "needsRecruiter": true, "unreadCount": 5, … } ] }
curl -s http://localhost:4000/v1/chat/conversations/$CNV/messages -H "authorization: Bearer $REC_TOKEN"
curl -s -X POST http://localhost:4000/v1/chat/conversations/$CNV/messages -H "authorization: Bearer $REC_TOKEN" \
  -H 'content-type: application/json' -d '{"kind":"text","text":"Hola, soy Rubén. ¿Hablamos mañana?","lang":"es"}'

# 7. Descargar un adjunto (solo participantes): nosniff, inline para imágenes y attachment para documentos
curl -s -D - -o /dev/null http://localhost:4000/v1/chat/attachments/$ATT_ID -H "authorization: Bearer $REC_TOKEN"
```

---

## Pruebas automatizadas

| Comando | Qué prueba | Requisito |
|---|---|---|
| `make test` | Unitarias y HTTP de la API (incluye `chat-domain` y `chat`), páginas y componentes de la web (incluye `ChatWidget` y `chat-sounds`), hooks | Ninguno |
| `make test-functional` | Casos de uso UC-00…UC-16 contra la API y la web en vivo | App levantada |
| `make test-e2e` | E2E-01…E2E-29 (incluye el chat: E2E-25…E2E-29) y la auditoría responsiva con Playwright | App levantada |
| `make test-int` | Adaptadores PostgreSQL con pgvector real (incluye el chat: orden estable, alertas y adjuntos `bytea`) | `make db-up` |

## Regenerar las capturas

Las capturas de esta guía salen de `tests/e2e/capture-screenshots.mjs`, que recorre los flujos F1–F11 con cuentas
nuevas en cada corrida:

```bash
make start-memory                          # en otra terminal
node tests/e2e/capture-screenshots.mjs     # guarda las capturas en docs/img/pruebas/
```

Usa Google Chrome por defecto (`PW_CHANNEL=chromium` para el Chromium de Playwright) y `WEB_URL` / `API_URL` para
apuntar a Docker (`WEB_URL=http://localhost:8080`).
