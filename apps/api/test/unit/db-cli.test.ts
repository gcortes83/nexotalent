/** Change address-final-feedback: el seed borra datos, así que en producción exige permiso explícito. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runDbCommands } from '../../src/cli/db.js';

/** Puerto cerrado: si el comando intentara conectarse, fallaría con ECONNREFUSED y no con el mensaje esperado. */
const CLOSED_URL = 'postgres://demo:demo@localhost:1/nexotalent';
const seedError = () => runDbCommands(['seed'], CLOSED_URL).then(() => 'sin error', (e: unknown) => String(e));

afterEach(() => vi.unstubAllEnvs());

describe('db.js seed', () => {
  it.each([[undefined], ['false'], ['1']])('NODE_ENV=production con ALLOW_DEMO_SEED=%s → se rechaza sin conectarse', async (allow) => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('ALLOW_DEMO_SEED', allow);
    expect(await seedError()).toMatch(/ALLOW_DEMO_SEED/);
  });

  it.each([
    ['production', 'true'],
    ['development', undefined],
  ])('NODE_ENV=%s con ALLOW_DEMO_SEED=%s → pasa la guarda e intenta conectarse', async (nodeEnv, allow) => {
    vi.stubEnv('NODE_ENV', nodeEnv);
    vi.stubEnv('ALLOW_DEMO_SEED', allow);
    const message = await seedError();
    expect(message).not.toBe('sin error');
    expect(message).not.toMatch(/ALLOW_DEMO_SEED/);
  });
});
