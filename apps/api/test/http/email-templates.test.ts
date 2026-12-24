/**
 * Change add-email-templates: los avisos salen con HTML + texto y hay vista previa en desarrollo.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createLogEmailSender } from '../../src/infra/email/email-senders.js';
import { buildApp } from '../../src/infra/http/app.js';
import { createMemoryDeps } from '../../src/infra/memory/memory-adapters.js';
import { buildSeed } from '../../src/seed/seed-data.js';
import { fixedClock } from '../../src/shared/clock.js';
import { NOW, testApp } from '../support/app.js';

type Ctx = Awaited<ReturnType<typeof testApp>>;
type Outbox = () => Array<{ to: string; subject: string; text: string; html?: string; sentAt: string }>;

let ctx: Ctx;
beforeEach(async () => {
  ctx = await testApp();
});
afterEach(() => ctx.app.close());

async function shortlistAna(app: Ctx['app'], login: Ctx['login']) {
  const rec = await login('reclutador@example.com');
  const url = '/v1/applications/app_ana_platform/status';
  const r1 = await app.inject({ method: 'PATCH', url, headers: { ...rec, 'if-match': '"1"' }, payload: { status: 'in_review' } });
  expect(r1.statusCode).toBe(200);
  const r2 = await app.inject({ method: 'PATCH', url, headers: { ...rec, 'if-match': '"2"' }, payload: { status: 'shortlisted' } });
  expect(r2.statusCode).toBe(200);
}

describe('correo con plantilla HTML', () => {
  it('la preselección envía HTML y texto con el botón "Ver mi postulación"', async () => {
    await shortlistAna(ctx.app, ctx.login);
    const mail = (ctx.outbox as Outbox)()[0]!;
    expect(mail.to).toBe('candidata@example.com');
    expect(mail.subject).toBe('NexoTalent · ¡Fuiste preseleccionado!');
    expect(mail.html).toBeDefined();
    expect(mail.html).toContain('Ver mi postulación');
    expect(mail.html).toContain('http://localhost:5173/c/dashboard');
    expect(mail.text).toContain('Ver mi postulación: http://localhost:5173/c/dashboard');
  });

  it('cerrar una vacante con postulaciones envía "Explorar vacantes" hacia /jobs', async () => {
    const h = await ctx.login('reclutador@example.com');
    const closed = await ctx.app.inject({ method: 'POST', url: '/v1/employer/jobs/job_frontend_react/close', headers: h });
    expect(closed.statusCode).toBe(200);
    const mail = (ctx.outbox as Outbox)()[0]!;
    expect(mail.html).toContain('Explorar vacantes');
    expect(mail.html).toContain('http://localhost:5173/jobs');
  });

  it('usa deps.appUrl cuando está definido', async () => {
    const clock = fixedClock(NOW);
    const email = createLogEmailSender();
    const deps = createMemoryDeps(buildSeed(clock.now()), clock, email);
    deps.appUrl = 'https://nexo.example.com';
    const app = await buildApp(deps, {
      jwtSecret: 'test-secret-test-secret-test-secret-123',
      demoAuth: true,
      corsOrigins: ['http://localhost:5173'],
      outbox: email.outbox,
    });
    try {
      const login = async (who: string) => {
        const res = await app.inject({ method: 'POST', url: '/v1/auth/demo-login', payload: { email: who } });
        return { authorization: `Bearer ${res.json().token as string}` };
      };
      await shortlistAna(app, login);
      const mail = (email.outbox as Outbox)()[0]!;
      expect(mail.html).toContain('https://nexo.example.com/c/dashboard');
      expect(mail.text).toContain('Ver mi postulación: https://nexo.example.com/c/dashboard');
    } finally {
      await app.close();
    }
  });
});

describe('vista previa de correos simulados', () => {
  it('GET /v1/dev/emails/0/html devuelve el HTML con cabeceras seguras', async () => {
    await shortlistAna(ctx.app, ctx.login);
    const r = await ctx.app.inject({ url: '/v1/dev/emails/0/html' });
    expect(r.statusCode).toBe(200);
    expect(String(r.headers['content-type'])).toMatch(/^text\/html/);
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['content-security-policy']).toBe("default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; sandbox; base-uri 'none'; form-action 'none'");
    expect(r.body).toContain('¡Fuiste preseleccionado!');
  });

  it('índice inexistente → 404; índice no numérico → 404 o 422', async () => {
    await shortlistAna(ctx.app, ctx.login);
    expect((await ctx.app.inject({ url: '/v1/dev/emails/99/html' })).statusCode).toBe(404);
    expect((await ctx.app.inject({ url: '/v1/dev/emails/abc/html' })).statusCode).toBe(404);
  });

  // Revisión adversarial H1: la guarda de la ruta dev responde 404 sin DEV_EMAILS o sin bandeja simulada.
  // Change address-final-feedback: la bandeja ya no depende de DEMO_AUTH.
  it.each([
    ['DEV_EMAILS=false con DEMO_AUTH=true', { devEmails: false, demoAuth: true, withOutbox: true, status: 404 }],
    ['EMAIL_PROVIDER=smtp (sin bandeja)', { devEmails: true, demoAuth: true, withOutbox: false, status: 404 }],
    ['DEV_EMAILS=true con DEMO_AUTH=false', { devEmails: true, demoAuth: false, withOutbox: true, status: 200 }],
  ])('%s → mismo estado en la bandeja y en la vista previa', async (_label, { devEmails, demoAuth, withOutbox, status }) => {
    const clock = fixedClock(NOW);
    const email = createLogEmailSender();
    const app = await buildApp(createMemoryDeps(buildSeed(clock.now()), clock, email), {
      jwtSecret: 'test-secret-test-secret-test-secret-123',
      demoAuth,
      devEmails,
      corsOrigins: ['http://localhost:5173'],
      outbox: withOutbox ? email.outbox : undefined,
    });
    try {
      await email.send({ to: 'candidata@example.com', subject: 'NexoTalent · Prueba', text: 'x', html: '<p>x</p>' });
      expect((await app.inject({ url: '/v1/dev/emails' })).statusCode).toBe(status);
      expect((await app.inject({ url: '/v1/dev/emails/0/html' })).statusCode).toBe(status);
    } finally {
      await app.close();
    }
  });
});
