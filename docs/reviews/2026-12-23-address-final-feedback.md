# Revisión adversarial · address-final-feedback (23/12/2026)

**Revisor:** subagente `adversarial-reviewer` (contexto limpio, solo lectura). **Veredicto inicial:** CAMBIOS REQUERIDOS,
0 BLOCKER, 2 MAJOR, 8 MINOR. **Estado final:** nueve corregidos y uno (H-02) mitigado, pendiente de comprobar en Render. Las
correcciones no pasaron por una segunda revisión; las cubren las pruebas (`docs/evidence/tdd-hardening-review-red.log` → `tdd-hardening-green.log`).

| id | Severidad | Hallazgo | Resolución |
|---|---|---|---|
| H-01 | MAJOR | En Docker, `TRUST_PROXY=uniquelocal` incluía el gateway y permitía evadir el límite con `X-Forwarded-For` | ✅ nginx sobrescribe la cabecera y la API solo confía en su IP fija (red `edge`); prueba HTTP y comprobación en vivo por los dos puertos |
| H-02 | MAJOR | En Render, una CDN delante haría que varios visitantes compartieran el límite | ⏸️ Límite de 60 en el blueprint y comprobación obligatoria al desplegar (docs/20, paso 5) |
| H-03 | MINOR | `make env` reactivaba variables comentadas a propósito | ✅ Cuentan como presentes; aviso al añadir `DEMO_AUTH` o `DEV_EMAILS` |
| H-04 | MINOR | CSP de los adjuntos sin prueba | ✅ Prueba HTTP |
| H-05 | MINOR | La SPA respondía `200` a rutas que no son páginas | ✅ Decisión sobre la ruta decodificada; ocho casos de prueba |
| H-06 | MINOR | Una URL mal formada no llevaba cabeceras ni Problem Details | ✅ `frameworkErrors` |
| H-07 | MINOR | Los adjuntos podían agotar la memoria de la demo | ✅ Tope global de 100 MB en el adaptador en memoria (`507`) |
| H-08 | MINOR | La demo pública no avisaba al visitante | ✅ Aviso en todas las páginas de la imagen de demo |
| H-09 | MINOR | `make demo-up` no era repetible y perdía los logs | ✅ Reemplaza el contenedor previo y no lo borra al caer |
| H-10 | MINOR | Documentación de correos aún con `DEMO_AUTH` | ✅ Actualizada |
