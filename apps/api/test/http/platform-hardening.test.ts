/**
 * Change address-final-feedback: límite de intentos, cabeceras de seguridad, contrato navegable y SPA servida por la API.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { HTTPMethods } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { DEMO_PASSWORD } from '../../src/seed/seed-data.js';
import { testApp } from '../support/app.js';

type Ctx = Awaited<ReturnType<typeof testApp>>;
type Overrides = Parameters<typeof testApp>[0];
type Payload = Record<string, unknown>;

const open: Ctx[] = [];
const start = async (overrides?: Overrides) => {
  const ctx = await testApp(overrides);
  open.push(ctx);
  return ctx;
};
afterEach(async () => {
  await Promise.all(open.splice(0).map((c) => c.app.close()));
});

const LIMIT = 3;
const LOGIN = '/v1/auth/login';
const goodLogin = { email: 'candidata@example.com', password: DEMO_PASSWORD, kind: 'candidate' };
const badLogin = { ...goodLogin, password: 'Incorrecta1' };

const post = (app: Ctx['app'], url: string, payload: Payload, opts: { ip?: string; xff?: string } = {}) =>
  app.inject({
    method: 'POST',
    url,
    payload,
    remoteAddress: opts.ip ?? '192.0.2.10',
    headers: opts.xff ? { 'x-forwarded-for': opts.xff } : {},
  });

describe('límite de intentos de autenticación', () => {
  it.each<[string, string, (i: number) => Payload, number]>([
    ['login', LOGIN, () => badLogin, 401],
    ['login de demo', '/v1/auth/demo-login', () => ({ email: 'candidata@example.com' }), 200],
    ['registro de candidato', '/v1/auth/register/candidate', (i) => ({
      fullName: 'Persona Sintética', email: `persona${i}@example.com`, password: 'Segura123', acceptPrivacy: true,
    }), 201],
    ['registro de empleador', '/v1/auth/register/employer', (i) => ({
      companyName: `Empresa Ejemplo ${i}`, fullName: 'Persona Sintética', email: `empresa${i}@example.com`, password: 'Segura123', acceptPrivacy: true,
    }), 201],
  ])('%s: al superar el límite responde 429 y otra IP sigue pasando', async (_label, url, payload, normal) => {
    const { app } = await start({ authRateLimitMax: LIMIT });
    for (let i = 0; i < LIMIT; i++) expect((await post(app, url, payload(i))).statusCode).toBe(normal);

    const blocked = await post(app, url, payload(LIMIT));
    expect(blocked.statusCode).toBe(429);
    expect(String(blocked.headers['content-type'])).toMatch(/^application\/problem\+json/);
    expect(blocked.json().type).toMatch(/\/rate-limited$/);
    expect(blocked.json().status).toBe(429);
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);

    expect((await post(app, url, payload(LIMIT + 1), { ip: '192.0.2.20' })).statusCode).toBe(normal);
  });

  it('bloquea aunque la contraseña ya sea correcta', async () => {
    const { app } = await start({ authRateLimitMax: LIMIT });
    for (let i = 0; i < LIMIT; i++) await post(app, LOGIN, badLogin);
    expect((await post(app, LOGIN, goodLogin)).statusCode).toBe(429);
  });

  it('cuenta cada ruta por separado y no afecta a /health ni a /v1/jobs', async () => {
    const { app } = await start({ authRateLimitMax: LIMIT });
    for (let i = 0; i < LIMIT; i++) await post(app, LOGIN, badLogin);
    expect((await post(app, LOGIN, badLogin)).statusCode).toBe(429);
    expect((await post(app, '/v1/auth/demo-login', { email: 'candidata@example.com' })).statusCode).toBe(200);
    for (let i = 0; i < LIMIT + 2; i++) {
      expect((await app.inject({ url: '/health', remoteAddress: '192.0.2.10' })).statusCode).toBe(200);
      expect((await app.inject({ url: '/v1/jobs', remoteAddress: '192.0.2.10' })).statusCode).toBe(200);
    }
  });

  it('sin authRateLimitMax el límite es 10', async () => {
    const { app } = await start({ authRateLimitMax: undefined });
    for (let i = 0; i < 10; i++) expect((await post(app, LOGIN, badLogin)).statusCode).toBe(401);
    expect((await post(app, LOGIN, badLogin)).statusCode).toBe(429);
  });

  it.each([[undefined], [''], ['203.0.113.0/24']])('trustProxy=%s sin incluir al cliente: cambiar X-Forwarded-For no evita el límite', async (trustProxy) => {
    const { app } = await start({ authRateLimitMax: LIMIT, trustProxy });
    for (let i = 0; i < LIMIT; i++) await post(app, LOGIN, badLogin, { xff: `198.51.100.${i + 1}` });
    expect((await post(app, LOGIN, badLogin, { xff: '198.51.100.99' })).statusCode).toBe(429);
  });

  it('proxy de confianza: cuenta por la última IP (la del proxy), no por las que falsifica el cliente', async () => {
    const { app } = await start({ authRateLimitMax: LIMIT, trustProxy: '192.0.2.10' });
    for (let i = 0; i < LIMIT; i++) {
      expect((await post(app, LOGIN, badLogin, { xff: `198.51.100.${i + 1}, 203.0.113.7` })).statusCode).toBe(401);
    }
    expect((await post(app, LOGIN, badLogin, { xff: '198.51.100.99, 203.0.113.7' })).statusCode).toBe(429);
    // Otro cliente detrás del mismo proxy no hereda el bloqueo, ni siquiera si declara la IP bloqueada a la izquierda.
    expect((await post(app, LOGIN, badLogin, { xff: '203.0.113.8' })).statusCode).toBe(401);
    expect((await post(app, LOGIN, badLogin, { xff: '203.0.113.7, 203.0.113.8' })).statusCode).toBe(401);
  });
});

describe('cabeceras de seguridad', () => {
  it.each([
    ['/health', 200],
    ['/no-existe', 404],
    ['/v1/no-existe', 404],
  ])('%s (%i) incluye nosniff, protección de framing y CSP restrictiva', async (url, status) => {
    const { app } = await start();
    const r = await app.inject({ url });
    const csp = String(r.headers['content-security-policy']);
    expect(r.statusCode).toBe(status);
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['x-frame-options'] !== undefined || /frame-ancestors/.test(csp)).toBe(true);
    expect(csp).toContain("default-src 'none'");
  });

  it('la vista previa del correo conserva su propia CSP', async () => {
    const { app, deps } = await start();
    await deps.email.send({ to: 'candidata@example.com', subject: 'NexoTalent · Prueba', text: 'x', html: '<p>x</p>' });
    const r = await app.inject({ url: '/v1/dev/emails/0/html' });
    expect(r.statusCode).toBe(200);
    expect(r.headers['content-security-policy']).toBe("default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; sandbox; base-uri 'none'; form-action 'none'");
  });
});

// Hallazgos de la revisión adversarial (docs/reviews/2026-12-23-address-final-feedback.md)
describe('revisión adversarial', () => {
  it('H-01 · un cliente en IP privada que no es el proxy no falsifica su IP', async () => {
    const { app } = await start({ authRateLimitMax: LIMIT, trustProxy: '172.30.99.10' });
    for (let i = 0; i < LIMIT; i++) await post(app, LOGIN, badLogin, { ip: '172.30.99.1', xff: `198.51.100.${i + 1}` });
    expect((await post(app, LOGIN, badLogin, { ip: '172.30.99.1', xff: '198.51.100.99' })).statusCode).toBe(429);
  });

  it('H-04 · los adjuntos del chat conservan su CSP con sandbox', async () => {
    const { app, login } = await start();
    const headers = await login('candidata@example.com');
    const conv = await app.inject({ method: 'POST', url: '/v1/chat/conversations', headers, payload: { jobId: 'job_backend_node' } });
    const up = await app.inject({
      method: 'POST', url: `/v1/chat/conversations/${conv.json().conversation.id}/attachments?fileName=nota.txt`,
      headers: { ...headers, 'content-type': 'text/plain' }, payload: 'nota de prueba',
    });
    expect(up.statusCode).toBe(201);
    const r = await app.inject({ url: `/v1/chat/attachments/${up.json().items[0].attachment.id}`, headers });
    expect(r.headers['content-security-policy']).toBe("default-src 'none'; img-src 'self'; sandbox");
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['content-disposition']).toMatch(/^attachment; /);
  });

  it('H-06 · una URL mal formada responde Problem Details con cabeceras de seguridad', async () => {
    const { app } = await start();
    const r = await app.inject({ url: '/%' });
    expect(r.statusCode).toBe(400);
    expect(String(r.headers['content-type'])).toMatch(/^application\/problem\+json/);
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(String(r.headers['content-security-policy'])).toContain("default-src 'none'");
  });
});

interface Contract {
  info: { title: string };
  paths: Record<string, Record<string, { requestBody?: { content: Record<string, { example?: Payload }> } }>>;
}
const METHODS = ['get', 'post', 'put', 'patch', 'delete'];

async function contractOf(app: Ctx['app']): Promise<Contract> {
  await app.ready();
  const { swagger } = app as unknown as { swagger?: () => unknown };
  expect(swagger, 'app.swagger() debe publicar el contrato').toBeTypeOf('function');
  return swagger!.call(app) as Contract;
}
const contractRoutes = (contract: Contract) =>
  Object.entries(contract.paths).flatMap(([path, ops]) =>
    Object.keys(ops).filter((m) => METHODS.includes(m)).map((m) => `${m.toUpperCase()} ${path.replace(/\{(\w+)\}/g, ':$1')}`));

describe('contrato OpenAPI navegable y fiel', () => {
  it('GET /docs responde la interfaz en HTML y permite cargar sus scripts', async () => {
    const { app } = await start();
    let r = await app.inject({ url: '/docs' });
    for (let hops = 0; hops < 3 && r.statusCode >= 300 && r.statusCode < 400; hops++) {
      r = await app.inject({ url: new URL(String(r.headers.location), 'http://localhost/docs').pathname });
    }
    expect(r.statusCode).toBe(200);
    expect(String(r.headers['content-type'])).toMatch(/^text\/html/);
    expect(r.body).toMatch(/swagger-ui/i);
    expect(String(r.headers['content-security-policy'])).toMatch(/script-src[^;]*'self'/);
  });

  it('GET /docs/json devuelve el contrato', async () => {
    const { app } = await start();
    const r = await app.inject({ url: '/docs/json' });
    expect(r.statusCode).toBe(200);
    expect(Object.keys((r.json() as Contract).paths)).toContain(LOGIN);
  });

  it('cada operación del contrato existe en la API', async () => {
    const { app } = await start();
    const missing = contractRoutes(await contractOf(app)).filter((route) => {
      const [method, url] = route.split(' ') as [HTTPMethods, string];
      return !app.hasRoute({ method, url });
    });
    expect(missing).toEqual([]);
  });

  it('cada ruta /v1 y /health de la API está en el contrato', async () => {
    const { app } = await start();
    const source = readFileSync(new URL('../../src/infra/http/app.ts', import.meta.url), 'utf8');
    const routes = [...source.matchAll(/\bapp\s*\.(get|post|put|patch|delete)(?:<[^(]*>)?\(\s*['"`](\/(?:v1\/|health)[^'"`]*)/g)]
      .map((m) => `${m[1]!.toUpperCase()} ${m[2]!}`);
    // Si la regex dejara de reconocer las rutas, la comparación pasaría en vacío.
    expect(routes.length).toBeGreaterThan(30);
    const documented = contractRoutes(await contractOf(app));
    expect(routes.filter((r) => !documented.includes(r))).toEqual([]);
  });

  it('el ejemplo de POST /v1/auth/login inicia sesión con los datos de demo', async () => {
    const { app } = await start();
    const contract = await contractOf(app);
    const example = contract.paths[LOGIN]?.post?.requestBody?.content['application/json']?.example;
    expect(example).toBeDefined();
    const r = await post(app, LOGIN, example!);
    expect(r.statusCode).toBe(200);
    expect(r.json().token).toBeTypeOf('string');
  });
});

describe('SPA servida por la API (webDist)', () => {
  const INDEX = '<!doctype html><title>SPA de prueba</title><div id="root"></div>';
  let dir: string | undefined;
  const startWithSpa = () => {
    dir = mkdtempSync(join(tmpdir(), 'nexo-web-'));
    writeFileSync(join(dir, 'index.html'), INDEX);
    return start({ webDist: dir });
  };
  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
    dir = undefined;
  });

  it.each(['/', '/jobs/job_x'])('%s devuelve index.html con una CSP que permite sus scripts', async (url) => {
    const { app } = await startWithSpa();
    const r = await app.inject({ url, headers: { accept: 'text/html' } });
    expect(r.statusCode).toBe(200);
    expect(String(r.headers['content-type'])).toMatch(/^text\/html/);
    expect(r.body).toBe(INDEX);
    expect(String(r.headers['content-security-policy'])).toMatch(/script-src[^;]*'self'/);
  });

  it('una ruta inexistente de la API sigue siendo 404 en JSON', async () => {
    const { app } = await startWithSpa();
    const r = await app.inject({ url: '/v1/no-existe', headers: { accept: 'text/html' } });
    expect(r.statusCode).toBe(404);
    expect(String(r.headers['content-type'])).toMatch(/json/);
  });

  it.each(['/favicon.ico', '/health/x', '/V1/x', '//v1/x', '/%761/x', '/assets/x.js', '/assets%2fx.js', '/docs/x'])(
    'H-05 · %s no es una página: 404 en lugar de index.html', async (url) => {
      const { app } = await startWithSpa();
      const r = await app.inject({ url, headers: { accept: 'text/html' } });
      expect(r.statusCode).toBe(404);
      expect(r.body).not.toBe(INDEX);
    });

  it('sin webDist, / responde 404', async () => {
    const { app } = await start();
    expect((await app.inject({ url: '/' })).statusCode).toBe(404);
  });
});
