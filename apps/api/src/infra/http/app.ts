import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import jwt from '@fastify/jwt';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import Fastify, { type FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  applyToJob,
  candidateDashboard,
  changeApplicationStatus,
  employerDashboard,
  listJobApplications,
  withdrawApplication,
} from '../../modules/applications/application/applications.js';
import { RECRUITER_SETTABLE_STATUSES } from '../../modules/applications/domain/status.js';
import {
  confirmSkills,
  getMyProfile,
  MAX_RESUME_CHARS,
  submitResume,
  updateMyProfile,
  updateProfileSchema,
} from '../../modules/candidates/application/resume.js';
import {
  loginSchema,
  loginWithPassword,
  registerCandidate,
  registerCandidateSchema,
  registerEmployer,
  registerEmployerSchema,
} from '../../modules/identity/application/accounts.js';
import type { User } from '../../modules/identity/domain/user.js';
import { importJobs } from '../../modules/jobs/application/import-jobs.js';
import {
  closeJob,
  createJob,
  getEmployerJob,
  jobInputSchema,
  listEmployerJobs,
  publishJob,
  updateJob,
} from '../../modules/jobs/application/manage-jobs.js';
import {
  listMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../modules/notifications/application/notifications.js';
import {
  getAttachment,
  listConversations,
  listMessages,
  openConversation,
  sendAttachment,
  sendMessage,
} from '../../modules/chat/application/chat.js';
import { MAX_CHAT_TEXT } from '../../modules/chat/domain/chat.js';
import type { OutboxEmail } from '../email/email-senders.js';
import { documentText, MAX_UPLOAD_BYTES, PDF_TYPE } from '../files/document-text.js';
import { getPublishedJob, searchPublishedJobs } from '../../modules/jobs/application/jobs.js';
import { JOB_SORTS, MAX_PAGE_SIZE } from '../../modules/jobs/domain/job-search.js';
import { getJobMatch } from '../../modules/matching/application/get-job-match.js';
import type { Deps } from '../../ports.js';
import { DomainError, NotFoundError, ValidationError } from '../../shared/errors.js';
import { makeAuth } from './auth.js';
import { problemHandler } from './problem.js';

export interface AppConfig {
  jwtSecret: string;
  demoAuth: boolean;
  corsOrigins: string[];
  logger?: boolean;
  /** Correos simulados (EMAIL_PROVIDER=log), expuestos sin autenticación en GET /v1/dev/emails solo si devEmails. */
  outbox?: () => OutboxEmail[];
  devEmails?: boolean;
  /** Peticiones de login y registro por IP, ruta y minuto (10 si no se indica). */
  authRateLimitMax?: number;
  /** IP o CIDR (separados por comas) de los proxies de confianza; vacío = se ignora X-Forwarded-For. */
  trustProxy?: string;
  /** Carpeta con la web compilada; si se indica, la API también sirve la SPA. */
  webDist?: string;
}

/** api/openapi.yaml en el repo; /api/openapi.yaml en las imágenes Docker (mismo recorrido relativo desde dist). */
const OPENAPI_PATH = fileURLToPath(new URL('../../../../../api/openapi.yaml', import.meta.url));

const API_CSP = "default-src 'none'; frame-ancestors 'none'";
/** Rutas de React Router: sin punto (no son archivos) y fuera de los prefijos de la API. */
const SPA_PAGE = /^\/(?!\/)(?!(?:v1|docs|assets|health)(?:\/|$))[^.]*$/i;
/** Misma política que apps/web/security-headers.conf (nginx). */
const SPA_CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";

const idParam = z.object({ id: z.string().min(1).max(64) });
const jobParam = z.object({ jobId: z.string().min(1).max(64) });

class PreconditionRequiredError extends DomainError {
  constructor() {
    super(428, 'precondition-required', 'Se requiere el header If-Match con la versión de la postulación');
  }
}

/** If-Match: "3" | W/"3" | 3 → 3 */
const parseVersion = (h: string | undefined): number | null => {
  const m = h?.match(/^(?:W\/)?"?(\d+)"?$/);
  return m ? Number(m[1]) : null;
};

export async function buildApp(deps: Deps, config: AppConfig): Promise<FastifyInstance> {
  const app = Fastify({
    logger: config.logger
      ? { redact: ['req.headers.authorization', '*.email', '*.resumeText', '*.text'] }
      : false,
    trustProxy: config.trustProxy || false,
    // Una URL mal formada (/%) se rechaza antes de los hooks: hay que poner aquí las cabeceras de seguridad.
    frameworkErrors: (error, req, reply) => {
      reply.header('X-Content-Type-Options', 'nosniff').header('X-Frame-Options', 'DENY').header('Content-Security-Policy', API_CSP);
      problemHandler(error, req, reply);
    },
    genReqId: (req) => (req.headers['x-correlation-id'] as string | undefined) ?? crypto.randomUUID(),
  });
  // La API responde JSON: nada que cargar ni enmarcar. Las rutas con HTML o archivos definen su propia CSP.
  await app.register(helmet, {
    contentSecurityPolicy: { useDefaults: false, directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
    frameguard: { action: 'deny' },
  });
  await app.register(cors, { origin: config.corsOrigins, exposedHeaders: ['ETag', 'X-Correlation-Id', 'Retry-After'] });
  await app.register(jwt, { secret: config.jwtSecret, sign: { expiresIn: '8h' } });
  // Contador en memoria: vale para una instancia; con varias hace falta un almacén compartido (Redis) o el WAF.
  await app.register(rateLimit, {
    global: false,
    errorResponseBuilder: () => new DomainError(429, 'rate-limited', 'Demasiados intentos; espera un minuto y vuelve a intentar'),
  });
  const authLimit = { config: { rateLimit: { max: config.authRateLimitMax ?? 10, timeWindow: '1 minute' } } };
  app.setErrorHandler(problemHandler);
  app.addHook('onSend', async (req, reply) => {
    reply.header('X-Correlation-Id', req.id);
  });
  const requireUser = makeAuth(app, deps);
  const issueToken = (user: User) => app.jwt.sign({ sub: user.id, role: user.role, org: user.organizationId });

  // Archivos (CV y vacantes) como cuerpo binario: PDF, texto, Markdown y CSV (máx. 5 MB).
  app.addContentTypeParser(
    [PDF_TYPE, 'text/plain', 'text/markdown', 'text/csv', 'application/octet-stream', 'image/png', 'image/jpeg', 'image/webp'],
    { parseAs: 'buffer', bodyLimit: MAX_UPLOAD_BYTES },
    (_req, body, done) => done(null, body),
  );
  const fileBody = (req: { body: unknown; headers: Record<string, unknown> }) => {
    if (!Buffer.isBuffer(req.body)) throw new ValidationError('Envía el archivo como cuerpo (application/pdf, text/plain o text/csv)');
    // Las imágenes solo se aceptan como adjuntos del chat; aquí serían texto basura.
    if (String(req.headers['content-type'] ?? '').startsWith('image/')) throw new ValidationError('Tipo de archivo no permitido');
    return documentText(req.body, String(req.headers['content-type'] ?? ''));
  };

  app.get('/health', async () => ({ status: 'ok' }));

  // ── Auth de demo (simula Cognito; deshabilitado si DEMO_AUTH=false) ────────────────
  app.post('/v1/auth/demo-login', authLimit, async (req) => {
    if (!config.demoAuth) throw new NotFoundError('Ruta');
    const { email } = z.object({ email: z.email() }).parse(req.body);
    const user = await deps.users.getByEmail(email);
    if (!user) throw new NotFoundError('Usuario de demo');
    return { token: issueToken(user), user };
  });

  app.get('/v1/me', async (req) => requireUser(req));
  app.get('/v1/skills', async () => deps.skills.list());

  // ── Vacantes (lectura pública) ───────────────────────────────────────────────────
  // Listas en query como CSV: ?modality=remote,hybrid&skills=React,TypeScript
  const csvList = <T extends z.ZodType>(item: T) =>
    z.preprocess((v) => (typeof v === 'string' ? v.split(',').map((x) => x.trim()).filter(Boolean) : v), z.array(item).max(20).optional());
  const jobSearchQuery = z.object({
    q: z.string().max(100).optional(),
    modality: csvList(z.enum(['onsite', 'hybrid', 'remote'])),
    seniority: csvList(z.enum(['junior', 'mid', 'senior', 'lead'])),
    country: csvList(z.string().length(2).toUpperCase()),
    skills: csvList(z.string().min(1).max(60)),
    minSalary: z.coerce.number().int().min(0).max(10_000_000).optional(),
    urgent: z.enum(['true', 'false']).optional().transform((v) => (v === undefined ? undefined : v === 'true')),
    sort: z.enum(JOB_SORTS).optional(),
    page: z.coerce.number().int().min(1).max(1000).optional(),
    pageSize: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).optional(),
  });
  app.get('/v1/jobs', async (req) => searchPublishedJobs(deps, jobSearchQuery.parse(req.query)));
  app.get('/v1/jobs/:jobId', async (req) => getPublishedJob(deps, jobParam.parse(req.params).jobId));

  // ── Candidato ────────────────────────────────────────────────────────────────────
  app.get('/v1/jobs/:jobId/match', async (req, reply) => {
    const user = await requireUser(req, 'candidate');
    const view = await getJobMatch(deps, user.id, jobParam.parse(req.params).jobId);
    reply.header('ETag', view.etag).header('Cache-Control', 'private, no-cache');
    if (req.headers['if-none-match'] === view.etag) return reply.status(304).send();
    return { ...view.result, computedAt: view.computedAt.toISOString() };
  });

  app.post('/v1/jobs/:jobId/applications', async (req, reply) => {
    const user = await requireUser(req, 'candidate');
    const created = await applyToJob(deps, user.id, jobParam.parse(req.params).jobId);
    return reply.status(201).header('ETag', `"${created.version}"`).send(created);
  });

  app.get('/v1/candidates/me', async (req) => getMyProfile(deps, (await requireUser(req, 'candidate')).id));

  app.post('/v1/candidates/me/resume', async (req) => {
    const user = await requireUser(req, 'candidate');
    const { text } = z.object({ text: z.string().max(MAX_RESUME_CHARS) }).parse(req.body);
    return submitResume(deps, user.id, text);
  });

  app.put('/v1/candidates/me/skills', async (req) => {
    const user = await requireUser(req, 'candidate');
    const { skills } = z
      .object({ skills: z.array(z.object({ skillId: z.string().min(1), level: z.number().int().min(1).max(5) })).max(60) })
      .parse(req.body);
    return confirmSkills(deps, user.id, skills);
  });

  app.get('/v1/bff/candidate/dashboard', async (req) => candidateDashboard(deps, (await requireUser(req, 'candidate')).id));

  app.post('/v1/applications/:id/withdraw', async (req) => {
    const user = await requireUser(req, 'candidate');
    return withdrawApplication(deps, user.id, idParam.parse(req.params).id);
  });

  // ── Empleador ────────────────────────────────────────────────────────────────────
  app.get('/v1/bff/employer/dashboard', async (req) =>
    employerDashboard(deps, await requireUser(req, 'recruiter', 'employer_admin')),
  );

  app.get('/v1/jobs/:jobId/applications', async (req) => {
    const user = await requireUser(req, 'recruiter', 'employer_admin');
    return { items: await listJobApplications(deps, user, jobParam.parse(req.params).jobId) };
  });

  app.patch('/v1/applications/:id/status', async (req, reply) => {
    const user = await requireUser(req, 'recruiter', 'employer_admin');
    const expectedVersion = parseVersion(req.headers['if-match']);
    if (expectedVersion === null) throw new PreconditionRequiredError();
    const body = z
      .object({ status: z.enum(RECRUITER_SETTABLE_STATUSES), reason: z.string().max(500).nullish() })
      .parse(req.body);
    const updated = await changeApplicationStatus(deps, user, {
      applicationId: idParam.parse(req.params).id,
      to: body.status,
      expectedVersion,
      reason: body.reason ?? null,
    });
    return reply.header('ETag', `"${updated.version}"`).send(updated);
  });

  // ── Cuentas: registro y login con contraseña (change add-accounts-jobs-notifications) ──
  app.post('/v1/auth/register/candidate', authLimit, async (req, reply) => {
    const user = await registerCandidate(deps, registerCandidateSchema.parse(req.body));
    return reply.status(201).send({ token: issueToken(user), user });
  });
  app.post('/v1/auth/register/employer', authLimit, async (req, reply) => {
    const user = await registerEmployer(deps, registerEmployerSchema.parse(req.body));
    return reply.status(201).send({ token: issueToken(user), user });
  });
  app.post('/v1/auth/login', authLimit, async (req) => {
    const user = await loginWithPassword(deps, loginSchema.parse(req.body));
    return { token: issueToken(user), user };
  });

  // ── Perfil del candidato ─────────────────────────────────────────────────────────
  app.put('/v1/candidates/me', async (req) => {
    const user = await requireUser(req, 'candidate');
    return updateMyProfile(deps, user.id, updateProfileSchema.parse(req.body));
  });
  app.post('/v1/candidates/me/resume/file', async (req) => {
    const user = await requireUser(req, 'candidate');
    const text = (await fileBody(req)).slice(0, MAX_RESUME_CHARS);
    return submitResume(deps, user.id, text);
  });

  // ── Gestión de vacantes del empleador ───────────────────────────────────────────
  const employer = (req: Parameters<typeof requireUser>[0]) => requireUser(req, 'recruiter', 'employer_admin');
  const publishFlag = z.object({ publish: z.coerce.boolean().optional().default(false) });

  app.get('/v1/employer/jobs', async (req) => ({ items: await listEmployerJobs(deps, await employer(req)) }));
  app.post('/v1/employer/jobs', async (req, reply) => {
    const user = await employer(req);
    const { publish } = publishFlag.parse(req.body ?? {});
    return reply.status(201).send(await createJob(deps, user, jobInputSchema.parse(req.body), publish));
  });
  app.get('/v1/employer/jobs/:jobId', async (req) => getEmployerJob(deps, await employer(req), jobParam.parse(req.params).jobId));
  app.put('/v1/employer/jobs/:jobId', async (req) =>
    updateJob(deps, await employer(req), jobParam.parse(req.params).jobId, jobInputSchema.parse(req.body)),
  );
  app.post('/v1/employer/jobs/:jobId/publish', async (req) => publishJob(deps, await employer(req), jobParam.parse(req.params).jobId));
  app.post('/v1/employer/jobs/:jobId/close', async (req) => closeJob(deps, await employer(req), jobParam.parse(req.params).jobId));

  app.post('/v1/employer/jobs/imports', { bodyLimit: MAX_UPLOAD_BYTES }, async (req) => {
    const user = await employer(req);
    const q = z
      .object({ format: z.enum(['csv', 'json', 'pdf']), publish: z.enum(['true', 'false']).default('false') })
      .parse(req.query);
    const content = q.format === 'json'
      ? (Buffer.isBuffer(req.body) ? JSON.parse((req.body as Buffer).toString('utf8')) : req.body)
      : await fileBody(req);
    return importJobs(deps, user, { format: q.format, content, publish: q.publish === 'true' });
  });

  // ── Notificaciones in-app ────────────────────────────────────────────────────────
  app.get('/v1/notifications', async (req) => {
    const user = await requireUser(req);
    const { unread } = z.object({ unread: z.enum(['true', 'false']).optional() }).parse(req.query);
    return listMyNotifications(deps, user.id, unread === 'true');
  });
  app.post('/v1/notifications/:id/read', async (req, reply) => {
    const user = await requireUser(req);
    await markNotificationRead(deps, user.id, idParam.parse(req.params).id);
    return reply.status(204).send();
  });
  app.post('/v1/notifications/read-all', async (req, reply) => {
    await markAllNotificationsRead(deps, (await requireUser(req)).id);
    return reply.status(204).send();
  });

  // ── Chat candidato ↔ reclutador (change add-recruiter-chat) ─────────────────────
  const rfc5987 = (v: string) => encodeURIComponent(v).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  const chatLang = z.enum(['es', 'en']).default('es');
  /**
   * Límite por usuario y minuto para escribir en el chat (ventana deslizante en memoria del proceso). En el MVP corre
   * una sola instancia; al desplegarse lo sustituye el throttling de API Gateway/WAF.
   */
  const CHAT_LIMITS = { open: 20, message: 30, attachment: 10 } as const;
  const chatHits = new Map<string, number[]>();
  const chatRateLimit = (userId: string, bucket: keyof typeof CHAT_LIMITS) => {
    const now = Date.now();
    const key = `${bucket}:${userId}`;
    const recent = (chatHits.get(key) ?? []).filter((t) => now - t < 60_000);
    if (recent.length >= CHAT_LIMITS[bucket]) {
      throw new DomainError(429, 'rate-limited', 'Demasiados mensajes en poco tiempo; espera un momento');
    }
    recent.push(now);
    chatHits.set(key, recent);
    if (chatHits.size > 10_000) chatHits.clear();
  };
  const chatMessageSchema = z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('text'), text: z.string().trim().min(1).max(MAX_CHAT_TEXT), lang: chatLang }),
    z.object({
      kind: z.literal('contact'),
      contact: z.object({
        name: z.string().trim().min(1).max(120),
        email: z.email().max(200),
        phone: z.string().trim().regex(/^[+\d\s().-]{6,30}$/).nullish().transform((v) => v || null),
      }),
    }),
  ]);
  app.get('/v1/chat/conversations', async (req) => listConversations(deps, await requireUser(req)));
  app.post('/v1/chat/conversations', async (req, reply) => {
    const user = await requireUser(req, 'candidate');
    chatRateLimit(user.id, 'open');
    const { jobId, lang } = z.object({ jobId: z.string().min(1).max(64), lang: chatLang }).parse(req.body);
    const res = await openConversation(deps, user, jobId, lang);
    return reply.status(res.created ? 201 : 200).send(res);
  });
  app.get('/v1/chat/conversations/:id/messages', async (req) =>
    listMessages(deps, await requireUser(req), idParam.parse(req.params).id));
  app.post('/v1/chat/conversations/:id/messages', async (req, reply) => {
    const user = await requireUser(req);
    chatRateLimit(user.id, 'message');
    const res = await sendMessage(deps, user, idParam.parse(req.params).id, chatMessageSchema.parse(req.body));
    return reply.status(201).send(res);
  });
  app.post('/v1/chat/conversations/:id/attachments', async (req, reply) => {
    const user = await requireUser(req);
    chatRateLimit(user.id, 'attachment');
    const { fileName } = z.object({ fileName: z.string().max(200).default('archivo') }).parse(req.query);
    if (!Buffer.isBuffer(req.body)) throw new ValidationError('Envía el archivo como cuerpo (PNG, JPG, WEBP, PDF o TXT)');
    const res = await sendAttachment(deps, user, idParam.parse(req.params).id, req.body, String(req.headers['content-type'] ?? ''), fileName);
    return reply.status(201).send(res);
  });
  app.get('/v1/chat/attachments/:id', async (req, reply) => {
    const file = await getAttachment(deps, await requireUser(req), idParam.parse(req.params).id);
    const asciiName = file.fileName.replace(/[^\x20-\x7e]|["\\]/g, '_');
    const disposition = file.kind === 'image' ? 'inline' : 'attachment';
    return reply
      .header('Content-Type', file.contentType === 'text/plain' ? 'text/plain; charset=utf-8' : file.contentType)
      .header('X-Content-Type-Options', 'nosniff')
      .header('Content-Security-Policy', "default-src 'none'; img-src 'self'; sandbox")
      .header('Cache-Control', 'private, no-store')
      .header('Content-Disposition', `${disposition}; filename="${asciiName}"; filename*=UTF-8''${rfc5987(file.fileName)}`)
      .send(file.data);
  });

  // ── Solo desarrollo: correos simulados (DEV_EMAILS=true y EMAIL_PROVIDER=log) ───
  app.get('/v1/dev/emails', async () => {
    if (!config.devEmails || !config.outbox) throw new NotFoundError('Ruta');
    return { items: config.outbox() };
  });

  // Vista previa del correo simulado ya renderizado (0 = el más reciente). La CSP bloquea scripts y recursos remotos.
  app.get('/v1/dev/emails/:index/html', async (req, reply) => {
    if (!config.devEmails || !config.outbox) throw new NotFoundError('Ruta');
    const raw = (req.params as { index: string }).index;
    const mail = /^\d{1,2}$/.test(raw) ? config.outbox()[Number(raw)] : undefined;
    if (!mail?.html) throw new NotFoundError('Correo');
    return reply
      .type('text/html; charset=utf-8')
      .header('X-Content-Type-Options', 'nosniff')
      .header('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; sandbox; base-uri 'none'; form-action 'none'")
      .header('Cache-Control', 'no-store')
      .send(mail.html);
  });

  // ── Contrato navegable (Swagger UI) ─────────────────────────────────────────────
  await app.register(swagger, { mode: 'static', specification: { path: OPENAPI_PATH, baseDir: dirname(OPENAPI_PATH) } });
  await app.register(swaggerUi, { routePrefix: '/docs', staticCSP: true });

  // ── SPA (solo con WEB_DIST): archivos estáticos e index.html para las rutas de React Router ──
  if (config.webDist) {
    await app.register(fastifyStatic, {
      root: resolve(config.webDist),
      wildcard: false,
      decorateReply: true,
      cacheControl: false,
      setHeaders: (res, path) => {
        res.header('Content-Security-Policy', SPA_CSP);
        res.header('Cache-Control', path.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache');
      },
    });
  }
  app.setNotFoundHandler((req, reply) => {
    // Fastify ya rechazó las URL que no se pueden decodificar (400).
    const isPage = SPA_PAGE.test(decodeURIComponent(req.url.split('?')[0]!));
    if (config.webDist && isPage && (req.method === 'GET' || req.method === 'HEAD')) return reply.sendFile('index.html');
    throw new NotFoundError('Ruta');
  });

  return app;
}
