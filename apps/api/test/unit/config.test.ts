import { describe, expect, it } from 'vitest';
import { loadEnv } from '../../src/config.js';

const SECRET = 'x'.repeat(32);

describe('loadEnv', () => {
  it('aplica valores por defecto seguros', () => {
    const env = loadEnv({ JWT_SECRET: SECRET });
    expect(env).toMatchObject({ PORT: 4000, HOST: '0.0.0.0', STORAGE: 'memory', AI_PROVIDER: 'mock' });
    expect(env).toMatchObject({ DEMO_AUTH: false, DEV_EMAILS: false, AUTH_RATE_LIMIT_MAX: 10, TRUST_PROXY: '' });
    expect(env.WEB_DIST).toBeUndefined();
  });

  it('convierte PORT y DEMO_AUTH', () => {
    const env = loadEnv({ JWT_SECRET: SECRET, PORT: '8080', DEMO_AUTH: 'false' });
    expect(env.PORT).toBe(8080);
    expect(env.DEMO_AUTH).toBe(false);
  });

  it('convierte DEV_EMAILS, AUTH_RATE_LIMIT_MAX, TRUST_PROXY y WEB_DIST', () => {
    const env = loadEnv({
      JWT_SECRET: SECRET, DEMO_AUTH: 'true', DEV_EMAILS: 'true', AUTH_RATE_LIMIT_MAX: '3', TRUST_PROXY: 'uniquelocal, 192.0.2.0/24', WEB_DIST: '/srv/web',
    });
    expect(env).toMatchObject({ DEMO_AUTH: true, DEV_EMAILS: true, AUTH_RATE_LIMIT_MAX: 3, TRUST_PROXY: 'uniquelocal, 192.0.2.0/24', WEB_DIST: '/srv/web' });
  });

  it.each([
    ['DEV_EMAILS', 'si'],
    ['AUTH_RATE_LIMIT_MAX', '0'],
    ['AUTH_RATE_LIMIT_MAX', '2.5'],
    ['TRUST_PROXY', '1'],
    ['TRUST_PROXY', 'true'],
  ])('rechaza %s=%s', (key, value) => {
    expect(() => loadEnv({ JWT_SECRET: SECRET, [key]: value })).toThrow(new RegExp(key));
  });

  it('rechaza un JWT_SECRET corto', () => {
    expect(() => loadEnv({ JWT_SECRET: 'corto' })).toThrow(/32 caracteres/);
  });

  it('STORAGE=postgres exige DATABASE_URL', () => {
    expect(() => loadEnv({ JWT_SECRET: SECRET, STORAGE: 'postgres' })).toThrow(/DATABASE_URL/);
    expect(loadEnv({ JWT_SECRET: SECRET, STORAGE: 'postgres', DATABASE_URL: 'postgres://x' }).STORAGE).toBe('postgres');
  });

  // Revisión adversarial H2: APP_URL solo acepta http(s).
  it('APP_URL por defecto y solo http(s)', () => {
    expect(loadEnv({ JWT_SECRET: SECRET }).APP_URL).toBe('http://localhost:5173');
    expect(loadEnv({ JWT_SECRET: SECRET, APP_URL: 'https://nexo.example.com' }).APP_URL).toBe('https://nexo.example.com');
    expect(() => loadEnv({ JWT_SECRET: SECRET, APP_URL: 'javascript:alert(1)' })).toThrow(/APP_URL/);
    expect(() => loadEnv({ JWT_SECRET: SECRET, APP_URL: 'data:text/html,x' })).toThrow(/APP_URL/);
  });

  it('rechaza un proveedor de IA no soportado', () => {
    expect(() => loadEnv({ JWT_SECRET: SECRET, AI_PROVIDER: 'bedrock' })).toThrow();
  });
});
