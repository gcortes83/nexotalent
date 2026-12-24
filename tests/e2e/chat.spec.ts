/**
 * E2E del change add-recruiter-chat en un navegador real (sin mocks de la API):
 * widget y burbuja → asistente con datos de la vacante → adjuntos, contacto y archivo disfrazado →
 * escalamiento #Reclutador con alerta sonora para el reclutador → respuesta del reclutador con sonido de mensaje
 * para la candidata → aislamiento entre organizaciones y silencio de sonidos.
 *
 * Los sonidos se verifican con un doble de `AudioContext` que registra las frecuencias que se reproducen:
 * notificación = 660 Hz + 990 Hz; mensaje nuevo = 520 Hz (docs/08 §7).
 * Usa una candidata nueva por corrida y la vacante sembrada `job_backend_node` (Fintech, reclutador Rubén).
 */
import { type Browser, expect, type Page, test } from '@playwright/test';

const run = Date.now().toString(36);
const candidate = { name: `Carla Chat ${run}`, email: `chat-${run}@example.com`, password: 'Segura123' };
const JOB_ID = 'job_backend_node';
const JOB_TITLE = 'Backend Engineer Node.js';
const NOTIFICATION = [660, 990];
const MESSAGE = [520];
/** PNG real de 1×1 px. */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const POLL = { timeout: 15_000 };

test.describe.configure({ mode: 'serial' });

/** Doble de Web Audio: guarda la frecuencia de cada tono en `window.__sounds`. */
const fakeAudio = () => {
  const w = window as unknown as { __sounds: number[]; AudioContext: unknown };
  w.__sounds = [];
  const param = { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} };
  w.AudioContext = class {
    currentTime = 0;
    destination = {};
    resume() { return Promise.resolve(); }
    createGain() { return { gain: { ...param }, connect: (n: unknown) => n }; }
    createOscillator() {
      const osc = { type: 'sine', frequency: { ...param }, connect: (n: unknown) => n, stop() {}, start() { w.__sounds.push(osc.frequency.value); } };
      return osc;
    }
  };
};

async function newUserPage(browser: Browser, { teaser = false } = {}) {
  const ctx = await browser.newContext();
  await ctx.addInitScript(fakeAudio);
  if (!teaser) await ctx.addInitScript(() => localStorage.setItem('nexo.chatTeaserDismissed', '1'));
  return ctx.newPage();
}
const sounds = (page: Page) => page.evaluate(() => (window as unknown as { __sounds: number[] }).__sounds);
const clearSounds = (page: Page) => page.evaluate(() => { (window as unknown as { __sounds: number[] }).__sounds = []; });

async function passwordLogin(page: Page, tab: 'Candidato' | 'Empleador', email: string, password: string) {
  await page.goto('/login');
  await page.getByRole('tab', { name: tab }).click();
  await page.getByLabel('Correo').fill(email);
  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: tab === 'Candidato' ? 'Entrar como candidato' : 'Entrar como empleador' }).click();
  await page.waitForURL(/\/(c|e)\/dashboard$/);
}
const loginCandidate = (page: Page) => passwordLogin(page, 'Candidato', candidate.email, candidate.password);
const loginRecruiter = (page: Page, email = 'reclutador@example.com') => passwordLogin(page, 'Empleador', email, 'Demo1234');

const chat = (page: Page) => page.getByRole('dialog', { name: 'Chat de NexoTalent' });
const log = (page: Page) => chat(page).getByRole('log', { name: 'Mensajes' });
async function send(page: Page, text: string) {
  await chat(page).getByLabel('Escribe un mensaje').fill(text);
  await chat(page).getByRole('button', { name: 'Enviar' }).click();
  await expect(log(page).getByText(text, { exact: true }).last()).toBeVisible();
}
async function openJobChat(page: Page) {
  await page.goto(`/jobs/${JOB_ID}`);
  await page.getByRole('button', { name: /Preguntar sobre esta vacante/ }).click();
  await expect(log(page).getByText(/Soy el asistente de NexoTalent/).first()).toBeVisible();
}

test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage();
  await page.goto('/registro/candidato');
  await page.getByLabel('Nombre completo').fill(candidate.name);
  await page.getByLabel('Correo').fill(candidate.email);
  await page.getByLabel('Contraseña').fill(candidate.password);
  await page.getByRole('checkbox', { name: /aviso de privacidad/ }).check();
  await page.getByRole('button', { name: 'Crear cuenta de candidato' }).click();
  await page.waitForURL(/\/c\/profile/);
  await page.context().close();
});

test('E2E-25 · el widget solo aparece con sesión; la burbuja menciona #Reclutador y se recuerda al cerrarla', async ({ browser }) => {
  const page = await newUserPage(browser, { teaser: true });
  await page.goto('/jobs');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: /Abrir chat/ })).toHaveCount(0);

  await loginCandidate(page);
  await expect(page.getByRole('button', { name: /Abrir chat/ })).toBeVisible();
  const teaser = page.getByRole('note').filter({ hasText: '#Reclutador' });
  await expect(teaser).toBeVisible();
  await page.getByRole('button', { name: 'Cerrar aviso del chat' }).click();
  await expect(teaser).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('button', { name: /Abrir chat/ })).toBeVisible();
  await expect(page.getByRole('note').filter({ hasText: '#Reclutador' })).toHaveCount(0);
  await page.context().close();
});

test('E2E-26 · el asistente responde con los datos de la vacante y la conversación se reutiliza', async ({ browser }) => {
  const page = await newUserPage(browser);
  await loginCandidate(page);
  await openJobChat(page);
  await expect(chat(page).getByText('#Reclutador').first()).toBeVisible(); // marca de agua y pista

  await send(page, '¿Cuál es el sueldo?');
  await expect(log(page).getByText(/El salario de «Backend Engineer Node\.js» es de US\$[\d,]+ – US\$[\d,]+ al mes/)).toBeVisible();
  await send(page, '¿Qué requisitos piden?');
  await expect(log(page).getByText(/se piden: .*obligatoria/)).toBeVisible();
  await send(page, '¿Me van a contratar?');
  await expect(log(page).getByText(/La decisión la toma siempre una persona/)).toBeVisible();

  // Volver a pulsar el botón reutiliza la misma conversación (una sola bienvenida).
  await chat(page).getByRole('button', { name: 'Cerrar chat' }).click();
  await openJobChat(page);
  await expect(log(page).getByText(/Soy el asistente de NexoTalent/)).toHaveCount(1);
  await chat(page).getByRole('button', { name: 'Volver a las conversaciones' }).click();
  await expect(chat(page).getByRole('button', { name: new RegExp(JOB_TITLE) })).toHaveCount(1);
  await page.context().close();
});

test('E2E-27 · imagen, documento renombrado, datos de contacto y archivo disfrazado rechazado', async ({ browser }) => {
  const page = await newUserPage(browser);
  await loginCandidate(page);
  await openJobChat(page);
  const attach = chat(page).getByLabel('Adjuntar imagen o documento');

  await attach.setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: PNG });
  await expect(log(page).getByRole('img', { name: 'foto.png' })).toBeVisible();

  // Un texto llamado .bat se guarda como .txt y se descarga con ese nombre.
  await attach.setInputFiles({ name: 'notas.bat', mimeType: 'text/plain', buffer: Buffer.from('Disponible de lunes a viernes.') });
  const doc = log(page).getByRole('button', { name: /notas\.bat\.txt/ });
  await expect(doc).toBeVisible();
  const download = page.waitForEvent('download');
  await doc.click();
  expect((await download).suggestedFilename()).toBe('notas.bat.txt');

  // Un texto disfrazado de PNG se rechaza y no aparece en la conversación.
  await attach.setInputFiles({ name: 'falso.png', mimeType: 'image/png', buffer: Buffer.from('esto no es una imagen') });
  await expect(chat(page).getByRole('alert')).toContainText('no coincide');
  await expect(log(page).getByText(/falso\.png/)).toHaveCount(0);

  await chat(page).getByRole('button', { name: 'Compartir mis datos de contacto' }).click();
  await expect(chat(page).getByLabel('Correo', { exact: true })).toHaveValue(candidate.email);
  await chat(page).getByRole('button', { name: 'Enviar datos' }).click();
  await expect(log(page).getByText('Datos de contacto').last()).toBeVisible();
  await expect(log(page).getByRole('link', { name: candidate.email })).toHaveAttribute('href', `mailto:${candidate.email}`);
  await page.context().close();
});

test('E2E-28 · #Reclutador alerta al reclutador con sonido de notificación y su respuesta suena como mensaje', async ({ browser }) => {
  test.setTimeout(90_000);
  const recruiter = await newUserPage(browser);
  await loginRecruiter(recruiter);
  await expect(recruiter.getByRole('button', { name: /Abrir chat/ })).toBeVisible();
  await recruiter.waitForTimeout(1500); // primera consulta del widget: no suena
  await clearSounds(recruiter);

  const cand = await newUserPage(browser);
  await loginCandidate(cand);
  await openJobChat(cand);
  await send(cand, 'Necesito hablar con #Reclutador');
  await expect(log(cand).getByText(/Avisamos al equipo de reclutamiento/)).toBeVisible();
  await expect(chat(cand).getByText('Atiende una persona')).toBeVisible();
  // El asistente ya no responde.
  await send(cand, '¿Cuál es el sueldo?');
  await cand.waitForTimeout(1000);
  await expect(log(cand).getByText(/El salario de/)).toHaveCount(1); // solo la respuesta de E2E-26
  await chat(cand).getByRole('button', { name: 'Cerrar chat' }).click();

  // Reclutador: sonido de notificación, contador y conversación resaltada.
  await expect.poll(() => sounds(recruiter), POLL).toEqual(expect.arrayContaining(NOTIFICATION));
  await expect(recruiter.getByLabel(/\d+ mensajes? sin leer/)).toBeVisible();
  await recruiter.getByRole('button', { name: /Abrir chat/ }).click();
  const conv = chat(recruiter).getByRole('button', { name: new RegExp(`${candidate.name} · ${JOB_TITLE}`) });
  await expect(conv).toContainText('Pide hablar con un reclutador');
  await conv.click();
  await expect(log(recruiter).getByRole('img', { name: 'foto.png' })).toBeVisible();
  await expect(log(recruiter).getByText(candidate.email)).toBeVisible();
  await expect(chat(recruiter).getByLabel('Escribe un mensaje')).toHaveAttribute('placeholder', 'Escribe tu respuesta…');

  await clearSounds(cand);
  await send(recruiter, 'Hola, soy Rubén. ¿Hablamos mañana a las 10:00?');

  // Candidata: sonido de mensaje (no de notificación), contador y la respuesta en su chat.
  await expect.poll(() => sounds(cand), POLL).toEqual(MESSAGE);
  await expect(cand.getByLabel(/\d+ mensajes? sin leer/)).toBeVisible();
  // Al reabrir, el widget vuelve a la conversación activa.
  await cand.getByRole('button', { name: /Abrir chat/ }).click();
  await expect(log(cand).getByText('Hola, soy Rubén. ¿Hablamos mañana a las 10:00?')).toBeVisible();

  // Al leerla, la alerta del reclutador se apaga.
  await chat(recruiter).getByRole('button', { name: 'Volver a las conversaciones' }).click();
  await expect(chat(recruiter).getByRole('button', { name: new RegExp(`${candidate.name} ·`) })).not.toContainText('Pide hablar', POLL);
  await recruiter.context().close();
  await cand.context().close();
});

test('E2E-29 · otra organización no ve la conversación y el silencio de sonidos se recuerda', async ({ browser }) => {
  test.setTimeout(60_000);
  const rita = await newUserPage(browser);
  await loginRecruiter(rita, 'reclutadora@example.com');
  await rita.getByRole('button', { name: /Abrir chat/ }).click();
  await expect(chat(rita)).toBeVisible();
  await expect(chat(rita).getByRole('button', { name: new RegExp(candidate.name) })).toHaveCount(0);
  await rita.context().close();

  const cand = await newUserPage(browser);
  await loginCandidate(cand);
  await cand.getByRole('button', { name: /Abrir chat/ }).click();
  await chat(cand).getByRole('button', { name: 'Silenciar sonidos' }).click();
  await cand.reload();
  await cand.getByRole('button', { name: /Abrir chat/ }).click();
  await expect(chat(cand).getByRole('button', { name: 'Activar sonidos' })).toBeVisible();
  await chat(cand).getByRole('button', { name: 'Cerrar chat' }).click();
  await clearSounds(cand);

  // Con el chat silenciado, un mensaje nuevo sube el contador pero no suena.
  const ruben = await newUserPage(browser);
  await loginRecruiter(ruben);
  await ruben.getByRole('button', { name: /Abrir chat/ }).click();
  await chat(ruben).getByRole('button', { name: new RegExp(`${candidate.name} ·`) }).click();
  await send(ruben, 'Te envío la invitación por correo.');
  await expect(cand.getByLabel(/\d+ mensajes? sin leer/)).toBeVisible(POLL);
  expect(await sounds(cand)).toEqual([]);
  await ruben.context().close();
  await cand.context().close();
});
