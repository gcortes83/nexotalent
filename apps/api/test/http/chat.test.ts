/**
 * Change add-recruiter-chat · rutas HTTP del chat candidato ↔ reclutador:
 * conversación por vacante, asistente determinista, escalamiento con #Reclutador,
 * contadores de no leídos, contacto y adjuntos validados por magic bytes.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { testApp } from '../support/app.js';

let ctx: Awaited<ReturnType<typeof testApp>>;
let ana: Record<string, string>;
let sofia: Record<string, string>;
let ruben: Record<string, string>;
let rita: Record<string, string>;

beforeEach(async () => {
  ctx = await testApp();
  ana = await ctx.login('candidata@example.com');
  sofia = await ctx.login('nueva@example.com');
  ruben = await ctx.login('reclutador@example.com');
  rita = await ctx.login('reclutadora@example.com');
});
afterEach(() => ctx.app.close());

const get = (url: string, headers: Record<string, string> = {}) => ctx.app.inject({ method: 'GET', url, headers });
const post = (url: string, payload: unknown, headers: Record<string, string> = {}) =>
  ctx.app.inject({ method: 'POST', url, payload: payload as never, headers });

const open = async (jobId = 'job_backend_node', h = ana) => post('/v1/chat/conversations', { jobId, lang: 'es' }, h);
const openId = async (jobId = 'job_backend_node') => {
  const res = await open(jobId);
  expect([200, 201]).toContain(res.statusCode);
  return res.json().conversation.id as string;
};
const say = (id: string, text: string, h = ana) => post(`/v1/chat/conversations/${id}/messages`, { kind: 'text', text, lang: 'es' }, h);
const listOf = async (h: Record<string, string>) => (await get('/v1/chat/conversations', h)).json();
const findConv = (list: { items: { id: string }[] }, id: string) => list.items.find((c) => c.id === id) as Record<string, unknown> | undefined;

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('IHDR-sintetico-nexotalent')]);
const PDF = Buffer.from('%PDF-1.4 documento sintetico\n%%EOF\n');

const upload = (id: string, fileName: string, body: Buffer, contentType: string, h = ana) =>
  ctx.app.inject({
    method: 'POST',
    url: `/v1/chat/conversations/${id}/attachments?fileName=${encodeURIComponent(fileName)}`,
    payload: body,
    headers: { ...h, 'content-type': contentType },
  });

describe('abrir conversación por vacante', () => {
  it('201 la primera vez, 200 la segunda con la misma conversación y una sola bienvenida', async () => {
    const first = await open();
    expect(first.statusCode).toBe(201);
    expect(first.json().created).toBe(true);
    const conv = first.json().conversation;
    expect(conv).toMatchObject({
      id: expect.any(String),
      jobId: 'job_backend_node',
      jobTitle: expect.any(String),
      organizationName: expect.any(String),
      candidateName: expect.any(String),
      status: 'bot',
      needsRecruiter: false,
      unreadCount: expect.any(Number),
    });
    expect(conv).toHaveProperty('lastMessageAt');
    expect(conv).toHaveProperty('lastMessagePreview');
    expect(conv).toHaveProperty('lastSender');

    const second = await open();
    expect(second.statusCode).toBe(200);
    expect(second.json()).toMatchObject({ created: false, conversation: { id: conv.id } });

    const msgs = await get(`/v1/chat/conversations/${conv.id}/messages`, ana);
    expect(msgs.statusCode).toBe(200);
    expect(msgs.json().conversation.id).toBe(conv.id);
    const items = msgs.json().items as { sender: string; text: string | null }[];
    expect(items).toHaveLength(1);
    expect(items[0]!.sender).toBe('bot');
    expect(items[0]!.text).toContain('#Reclutador');
  });

  it('vacante en borrador → 404 (la ruta existe: una publicada sí abre)', async () => {
    expect((await open('job_backend_node')).statusCode).toBe(201);
    expect((await open('job_draft')).statusCode).toBe(404);
  });

  it('un reclutador no puede abrir conversaciones (403)', async () => {
    expect((await open('job_backend_node', ruben)).statusCode).toBe(403);
  });

  it('sin token → 401', async () => {
    expect((await post('/v1/chat/conversations', { jobId: 'job_backend_node' })).statusCode).toBe(401);
    expect((await get('/v1/chat/conversations')).statusCode).toBe(401);
  });
});

describe('listado y permisos', () => {
  it('la candidata ve solo las suyas; el reclutador ve las de su organización', async () => {
    const id = await openId();
    const sofiaId = (await post('/v1/chat/conversations', { jobId: 'job_frontend_react', lang: 'es' }, sofia)).json().conversation.id;
    const ids = (l: { items: { id: string }[] }) => l.items.map((c) => c.id);

    const mine = await listOf(ana);
    expect(mine).toMatchObject({ unreadCount: expect.any(Number), needsRecruiterCount: expect.any(Number) });
    expect(ids(mine)).toContain(id);
    expect(ids(mine)).not.toContain(sofiaId);

    const org = await listOf(ruben);
    expect(ids(org)).toEqual(expect.arrayContaining([id, sofiaId]));

    const retail = await listOf(rita);
    expect(ids(retail)).not.toContain(id);
    expect(ids(retail)).not.toContain(sofiaId);
  });

  it('otro candidato o un reclutador de otra organización recibe 404', async () => {
    const id = await openId();
    expect((await get(`/v1/chat/conversations/${id}/messages`, sofia)).statusCode).toBe(404);
    expect((await get(`/v1/chat/conversations/${id}/messages`, rita)).statusCode).toBe(404);
    expect((await say(id, 'hola', sofia)).statusCode).toBe(404);
  });
});

describe('asistente', () => {
  it('responde a la pregunta de salario con el rango en US$', async () => {
    const id = await openId();
    const res = await say(id, '¿Cuál es el sueldo?');
    expect(res.statusCode).toBe(201);
    const items = res.json().items;
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ sender: 'candidate', kind: 'text', text: '¿Cuál es el sueldo?', conversationId: id });
    expect(items[1].sender).toBe('bot');
    expect(items[1].text).toContain('US$');
  });

  it('mensajes en orden cronológico ascendente', async () => {
    const id = await openId();
    await say(id, 'Hola');
    const items = (await get(`/v1/chat/conversations/${id}/messages`, ana)).json().items as { createdAt: string; sender: string }[];
    expect(items.map((m) => m.sender)).toEqual(['bot', 'candidate', 'bot']);
    const times = items.map((m) => Date.parse(m.createdAt));
    expect([...times].sort((a, b) => a - b)).toEqual(times);
  });

  it('texto vacío o mayor a 2000 → 422', async () => {
    const id = await openId();
    expect((await say(id, '')).statusCode).toBe(422);
    expect((await say(id, 'a'.repeat(2001))).statusCode).toBe(422);
  });
});

describe('escalamiento con #Reclutador', () => {
  it('escala, alerta al reclutador, el bot deja de responder y el reclutador atiende', async () => {
    const id = await openId();

    const esc = await say(id, 'Necesito hablar con #Reclutador');
    expect(esc.statusCode).toBe(201);
    const items = esc.json().items;
    expect(items).toHaveLength(2);
    expect(items[0].sender).toBe('candidate');
    expect(items[1]).toMatchObject({ sender: 'system', kind: 'escalation' });

    const before = await listOf(ruben);
    expect(findConv(before, id)).toMatchObject({ needsRecruiter: true, status: 'escalated' });
    expect(before.needsRecruiterCount).toBeGreaterThanOrEqual(1);

    expect((await get(`/v1/chat/conversations/${id}/messages`, ruben)).statusCode).toBe(200);
    const after = await listOf(ruben);
    expect(findConv(after, id)).toMatchObject({ needsRecruiter: false, unreadCount: 0 });

    const again = await say(id, '¿Cuál es el sueldo?');
    expect(again.statusCode).toBe(201);
    expect(again.json().items).toHaveLength(1);
  });

  it('el reclutador responde y la candidata ve mensajes sin leer', async () => {
    const id = await openId();
    await say(id, 'Necesito hablar con #Reclutador');
    await get(`/v1/chat/conversations/${id}/messages`, ana);

    const reply = await say(id, 'Hola Ana, soy Rubén', ruben);
    expect(reply.statusCode).toBe(201);
    expect(reply.json().items).toHaveLength(1);
    expect(reply.json().items[0].sender).toBe('recruiter');

    const list = await listOf(ana);
    expect(findConv(list, id)!.unreadCount as number).toBeGreaterThanOrEqual(1);
    expect(list.unreadCount).toBeGreaterThanOrEqual(1);

    expect((await get(`/v1/chat/conversations/${id}/messages`, rita)).statusCode).toBe(404);
    expect((await get(`/v1/chat/conversations/${id}/messages`, sofia)).statusCode).toBe(404);
  });
});

describe('datos de contacto', () => {
  // El teléfono es opcional; se omite porque el hook pii-guard bloquea cualquier teléfono literal en pruebas.
  it('comparte contacto (201) y rechaza correo inválido (422)', async () => {
    const id = await openId();
    const contact = { name: 'Ana Ejemplo', email: 'candidata@example.com' };
    const ok = await post(`/v1/chat/conversations/${id}/messages`, { kind: 'contact', contact }, ana);
    expect(ok.statusCode).toBe(201);
    expect(ok.json().items[0]).toMatchObject({ kind: 'contact', contact });

    const bad = await post(`/v1/chat/conversations/${id}/messages`, { kind: 'contact', contact: { ...contact, email: 'no-es-correo' } }, ana);
    expect(bad.statusCode).toBe(422);
  });
});

describe('adjuntos', () => {
  it('sube un PNG y solo los participantes lo descargan con nosniff', async () => {
    const id = await openId();
    const res = await upload(id, 'foto.png', PNG, 'image/png');
    expect(res.statusCode).toBe(201);
    const msg = res.json().items[0];
    expect(msg).toMatchObject({ kind: 'attachment', attachment: { kind: 'image', contentType: 'image/png', fileName: 'foto.png' } });
    expect(msg.attachment.sizeBytes).toBe(PNG.length);

    const dl = await get(`/v1/chat/attachments/${msg.attachment.id}`, ruben);
    expect(dl.statusCode).toBe(200);
    expect(dl.headers['content-type']).toContain('image/png');
    expect(dl.headers['x-content-type-options']).toBe('nosniff');
    expect(Buffer.compare(dl.rawPayload, PNG)).toBe(0);

    expect((await get(`/v1/chat/attachments/${msg.attachment.id}`, rita)).statusCode).toBe(404);
    expect((await get(`/v1/chat/attachments/${msg.attachment.id}`, sofia)).statusCode).toBe(404);
  });

  it('PNG falso (texto con Content-Type image/png) → 422 y no se guarda', async () => {
    const id = await openId();
    const res = await upload(id, 'foto.png', Buffer.from('esto no es una imagen'), 'image/png');
    expect(res.statusCode).toBe(422);
    const items = (await get(`/v1/chat/conversations/${id}/messages`, ana)).json().items as { kind: string }[];
    expect(items.some((m) => m.kind === 'attachment')).toBe(false);
  });

  it('un PDF se guarda como documento y se descarga como attachment', async () => {
    const id = await openId();
    const res = await upload(id, 'cv.pdf', PDF, 'application/pdf');
    expect(res.statusCode).toBe(201);
    const att = res.json().items[0].attachment;
    expect(att).toMatchObject({ kind: 'document', contentType: 'application/pdf', fileName: 'cv.pdf' });

    const dl = await get(`/v1/chat/attachments/${att.id}`, ruben);
    expect(dl.statusCode).toBe(200);
    expect(dl.headers['content-disposition']).toContain('attachment');
  });
});

describe('revisión adversarial: endurecimiento', () => {
  it('vacante cerrada con postulación previa sí abre (la candidata ya se postuló)', async () => {
    expect((await post('/v1/employer/jobs/job_platform/close', {}, ruben)).statusCode).toBe(200);
    expect((await open('job_platform')).statusCode).toBe(201);
    expect((await open('job_platform', sofia)).statusCode).toBe(404);
  });

  it('#reclutador en minúsculas escala, y repetirlo con la alerta pendiente no genera otro aviso', async () => {
    const id = await openId();
    expect((await say(id, 'hola #reclutador')).json().items).toHaveLength(2);
    expect((await say(id, 'sigo esperando #Reclutador')).json().items).toHaveLength(1);
    await get(`/v1/chat/conversations/${id}/messages`, ruben);
    const again = (await say(id, 'otra vez #Reclutador')).json().items;
    expect(again.map((m: { kind: string }) => m.kind)).toEqual(['text', 'escalation']);
  });

  it('un reclutador de otra organización no puede escribir ni adjuntar (404)', async () => {
    const id = await openId();
    expect((await say(id, 'hola', rita)).statusCode).toBe(404);
    expect((await upload(id, 'foto.png', PNG, 'image/png', rita)).statusCode).toBe(404);
  });

  it('un texto llamado .bat se guarda como .txt y se descarga como attachment con nombre escapado', async () => {
    const id = await openId();
    const res = await upload(id, "CV (final)'.bat", Buffer.from('echo hola'), 'text/plain');
    expect(res.statusCode).toBe(201);
    const att = res.json().items[0].attachment;
    expect(att.fileName).toBe("CV (final)'.bat.txt");
    const dl = await get(`/v1/chat/attachments/${att.id}`, ruben);
    expect(dl.headers['content-disposition']).toMatch(/^attachment; /);
    expect(dl.headers['content-disposition']).toContain("filename*=UTF-8''CV%20%28final%29%27.bat.txt");
    expect(dl.headers['content-type']).toContain('text/plain');
  });

  it('las imágenes se descargan inline', async () => {
    const id = await openId();
    const att = (await upload(id, 'foto.png', PNG, 'image/png')).json().items[0].attachment;
    expect((await get(`/v1/chat/attachments/${att.id}`, ana)).headers['content-disposition']).toMatch(/^inline; /);
  });

  it('marcar como leído no borra una alerta que llegó después de lo que se mostró', async () => {
    const id = await openId();
    const before = (await ctx.deps.chat.getConversation(id))!.lastMessageAt!;
    await say(id, 'Necesito hablar con #Reclutador');
    // El reclutador «leyó» hasta la bienvenida; la escalada llegó después.
    await ctx.deps.chat.markRead(id, 'recruiter', before);
    const conv = findConv(await listOf(ruben), id)!;
    expect(conv).toMatchObject({ needsRecruiter: true, unreadCount: 2 });
  });

  it('cuota de adjuntos por conversación', async () => {
    const id = await openId();
    for (let i = 0; i < 20; i++) {
      await ctx.deps.chat.appendMessage(
        { id: `msg_q${i}`, conversationId: id, sender: 'candidate', senderUserId: 'usr_ana', kind: 'attachment', text: null, contact: null,
          attachment: { id: `att_q${i}`, fileName: 'a.png', contentType: 'image/png', kind: 'image', sizeBytes: PNG.length }, createdAt: new Date() },
        { preview: null, unreadForCandidate: false, unreadForRecruiter: true, escalate: false, recruiterAlertAt: null },
        { id: `att_q${i}`, conversationId: id, fileName: 'a.png', contentType: 'image/png', kind: 'image', sizeBytes: PNG.length, data: PNG, createdAt: new Date() },
      );
    }
    expect((await upload(id, 'foto.png', PNG, 'image/png')).statusCode).toBe(422);
  });

  it('límite de mensajes por minuto → 429', async () => {
    const id = await openId();
    const codes: number[] = [];
    for (let i = 0; i < 31; i++) codes.push((await say(id, `mensaje ${i}`)).statusCode);
    expect(codes.slice(0, 30).every((c) => c === 201)).toBe(true);
    expect(codes[30]).toBe(429);
  });

  it('una imagen no se acepta como CV', async () => {
    const res = await ctx.app.inject({ method: 'POST', url: '/v1/candidates/me/resume/file', payload: PNG, headers: { ...ana, 'content-type': 'image/png' } });
    expect(res.statusCode).toBe(422);
  });
});
