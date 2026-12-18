# Revisión adversarial · add-email-templates (17/12/2026)

**Revisor:** subagente `adversarial-reviewer` (contexto limpio, solo lectura). **Veredicto inicial:** CAMBIOS REQUERIDOS,
sin BLOCKER. **Estado final:** hallazgos MAJOR y MINOR corregidos con pruebas primero
(`docs/evidence/tdd-email-review-red.log` → `tdd-email-green.log`).

| id | Severidad | Hallazgo | Resolución |
|---|---|---|---|
| H1 | MAJOR | Sin prueba del `404` de las rutas dev con `DEMO_AUTH=false` o sin bandeja (SMTP) | ✅ Prueba HTTP parametrizada para `/v1/dev/emails` y `/v1/dev/emails/0/html` |
| H2 | MAJOR | `APP_URL` aceptaba `javascript:` y `data:` (`z.string().url()`) | ✅ `config.ts` exige http(s); la plantilla cae en `DEFAULT_APP_URL` ante otro esquema o URL inválida |
| H3 | MINOR | La spec decía «tono neutro» para vacante cerrada; el código usa `closed` (gris) | ✅ Spec corregida |
| H4 | MINOR | `tasks.md` sin marcar | ✅ Marcadas |
| H5 | MINOR | Nada probaba que SMTP envíe `html` | ✅ `email-senders.test.ts` con `nodemailer` simulado |
| H6 | MINOR | El pie decía «Datos de demostración (sintéticos)» también en correos reales | ✅ Frase eliminada de la plantilla |
| H7 | MINOR | La vista previa no exige autenticación | ⏸️ Riesgo aceptado: mismo patrón que `/v1/dev/emails`, solo con `DEMO_AUTH=true` y `EMAIL_PROVIDER=log`, nunca en producción |
| H8 | NIT | `status` no se usa en la plantilla | ⏸️ Se conserva para tonos por estatus en v2 |
| H9 | NIT | URL por defecto duplicada | ✅ `config.ts` usa `DEFAULT_APP_URL`; `Deps.appUrl` sigue opcional (adaptadores de prueba) |
| H10 | NIT | CSP sin `frame-ancestors` ni `sandbox`; `img-src data:` sobraba | ✅ `default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; sandbox; base-uri 'none'; form-action 'none'` |
| H11 | NIT | Aserciones tolerantes (CSP con OR, `404 o 422`) | ✅ Valores exactos |

**Confirmado sin hallazgos:** dominio puro, escape de todo dato dinámico, asunto sin inyección de cabeceras (títulos
constantes), pie ético en HTML y texto, log sin PII, datos sintéticos, OpenAPI 0.3.1.
