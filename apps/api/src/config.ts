import { isIP } from 'node:net';
import { z } from 'zod';
import { DEFAULT_APP_URL } from './shared/app-url.js';

const isProxy = (p: string) => /^(loopback|linklocal|uniquelocal)$/.test(p) || isIP(p.replace(/\/\d{1,3}$/, '')) > 0;

const schema = z.object({
  PORT: z.coerce.number().int().default(4000),
  HOST: z.string().default('0.0.0.0'),
  STORAGE: z.enum(['memory', 'postgres']).default('memory'),
  DATABASE_URL: z.string().optional(),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET debe tener al menos 32 caracteres'),
  // Seguro por defecto: login sin contraseña y bandeja de correos sin autenticación solo si se piden explícitamente.
  DEMO_AUTH: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
  DEV_EMAILS: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
  // Peticiones de login/registro por IP, ruta y minuto
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(10),
  // Proxies de confianza: IP o CIDR separados por comas, o loopback/linklocal/uniquelocal. Vacío = se ignora X-Forwarded-For
  TRUST_PROXY: z
    .string()
    .trim()
    .refine((v) => v === '' || v.split(',').every((p) => isProxy(p.trim())), 'TRUST_PROXY debe listar IP, CIDR, loopback, linklocal o uniquelocal')
    .default(''),
  // Carpeta con la web compilada para servirla desde la API (demo de un contenedor)
  WEB_DIST: z.string().min(1).optional(),
  CORS_ORIGINS: z.string().default('http://localhost:5173'),
  AI_PROVIDER: z.enum(['mock']).default('mock'),
  LOG_LEVEL: z.string().default('info'),
  // log = correos simulados (GET /v1/dev/emails si DEV_EMAILS=true); smtp = Mailpit en local/Docker (http://localhost:8025)
  EMAIL_PROVIDER: z.enum(['log', 'smtp']).default('log'),
  SMTP_URL: z.string().default('smtp://localhost:1025'),
  // URL pública de la web: los botones de los correos apuntan aquí
  APP_URL: z
    .string()
    .url()
    .refine((u) => /^https?:$/.test(new URL(u).protocol), 'APP_URL debe usar http o https')
    .default(DEFAULT_APP_URL),
  EMAIL_FROM: z.string().default('NexoTalent AI <no-reply@nexotalent.example.com>'),
});

export type Env = z.infer<typeof schema>;

export function loadEnv(env: NodeJS.ProcessEnv = process.env): Env {
  const parsed = schema.parse(env);
  if (parsed.STORAGE === 'postgres' && !parsed.DATABASE_URL) {
    throw new Error('STORAGE=postgres requiere DATABASE_URL');
  }
  return parsed;
}
