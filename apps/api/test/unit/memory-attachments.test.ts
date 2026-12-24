/** Revisión adversarial H-07: los adjuntos en memoria tienen un tope global (la demo pública no tiene base de datos). */
import { describe, expect, it } from 'vitest';
import { createMemoryDeps, MAX_MEMORY_ATTACHMENT_BYTES } from '../../src/infra/memory/memory-adapters.js';
import { sendAttachment, openConversation } from '../../src/modules/chat/application/chat.js';
import { buildSeed } from '../../src/seed/seed-data.js';
import { fixedClock } from '../../src/shared/clock.js';

describe('adjuntos en memoria', () => {
  it('rechaza con 507 al superar el tope global y no guarda el mensaje', async () => {
    const clock = fixedClock('2026-11-17T12:00:00.000Z');
    const deps = createMemoryDeps(buildSeed(clock.now()), clock);
    const ana = (await deps.users.getByEmail('candidata@example.com'))!;
    const file = Buffer.alloc(5 * 1024 * 1024 - 1, 'a');
    const jobs = (await deps.jobs.listPublished()).slice(0, 3);
    const max = Math.floor(MAX_MEMORY_ATTACHMENT_BYTES / file.length);
    let sent = 0;
    let error: { status?: number } | undefined;
    for (const job of jobs) {
      const { conversation } = await openConversation(deps, ana, job.id, 'es');
      for (let i = 0; i < 20 && !error; i++) {
        await sendAttachment(deps, ana, conversation.id, file, 'text/plain', `f${i}.txt`).then(() => { sent++; }, (e) => { error = e; });
      }
    }
    expect(error?.status).toBe(507);
    expect(sent).toBe(max);
  });
});
