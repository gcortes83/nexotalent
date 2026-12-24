# 20 · Despliegue

> **Estado (23/12/2026):** la demo está construida y probada en local, pero **todavía no hay URL pública**. Falta conectar el
> repositorio a una cuenta de Render (pasos abajo). La arquitectura en AWS ([11](11-infraestructura-aws.md)) es la visión v2 y no
> tiene IaC en este repositorio.

## Qué opción usar

| Opción | Para qué | Datos | Comando |
|---|---|---|---|
| `make start-memory` | Desarrollar o revisar | Sintéticos, en memoria | [README](../Readme.md) |
| `make docker-up` | Probar el stack completo en local | PostgreSQL; **se borran y recargan en cada arranque** | [19](19-operacion-local.md) |
| `make demo-up` | Probar en local la imagen que se publica | Sintéticos, en memoria | http://localhost:4100 |
| `render.yaml` | Demo pública | Sintéticos, en memoria | Pasos de abajo |

## Demo en un contenedor

`Dockerfile.demo` compila la web y la API en una sola imagen. La API sirve la SPA (`WEB_DIST`), así que no hacen falta nginx,
CORS ni base de datos. Al reiniciarse, los datos vuelven al estado inicial.

La CI construye esta imagen, la arranca y comprueba la web y el catálogo en cada push (job `demo-image`).

### Publicarla en Render

1. Haz push de la rama con `render.yaml`.
2. En Render: **New → Blueprint**, elige el repositorio y la rama.
3. Confirma el servicio `nexotalent-demo`. `JWT_SECRET` se genera solo.
4. Cuando termine, abre `/health`, `/login` y `/docs` en la URL asignada.
5. **Obligatorio: comprueba el límite de intentos.** Haz una petición y busca `remoteAddress` en los logs: debe ser tu IP pública.
   Si es la de una CDN, añade sus rangos CIDR a `TRUST_PROXY` (admite una lista). Con la IP correcta, quita `AUTH_RATE_LIMIT_MAX`.
6. Escribe la URL en el [README](../Readme.md) y en [00 · Ficha](00-ficha-del-proyecto.md) (§0.4).

En una demo pública cualquiera puede entrar con las cuentas sintéticas, que son compartidas; la web lo advierte en todas las páginas.
Los adjuntos en memoria tienen un tope global de 100 MB.

**Sin verificar en Render:** el blueprint no se ha ejecutado. Hasta completar el paso 5, varios visitantes podrían compartir el
límite de intentos; por eso el blueprint lo sube a 60 por minuto.

## Lista para un entorno con datos reales

| Variable | Valor | Por qué |
|---|---|---|
| `DEMO_AUTH` | sin definir (`false`) | Con `true` se entra a las cuentas existentes **sin contraseña** |
| `DEV_EMAILS` | sin definir (`false`) | Con `true` los correos se leen **sin autenticación** |
| `JWT_SECRET` | aleatorio, ≥ 32 caracteres, desde un gestor de secretos | Firma las sesiones |
| `STORAGE`, `DATABASE_URL` | `postgres` y su URL | En memoria los datos se pierden al reiniciar |
| `TRUST_PROXY` | IP exacta o CIDR del balanceador | Sin ella, todos comparten el límite de intentos. Un rango solo es seguro si ningún cliente puede conectarse desde él |
| `AUTH_RATE_LIMIT_MAX` | sin definir (10) | Frena la fuerza bruta en login y registro |
| `ALLOW_DEMO_SEED` | sin definir | El seed **borra** los datos; en producción se rechaza sin este permiso |
| `CORS_ORIGINS`, `APP_URL` | dominio público | Origen permitido y enlaces de los correos |

Migraciones: `node dist/cli/db.js migrate` (nunca `seed`).

Pendiente antes de un uso real: el límite de intentos vive en la memoria de cada proceso (con varias instancias hace falta un
almacén compartido o un WAF), verificación de correo, recuperación de contraseña y revocación de sesiones.
