/**
 * Video demo narrado (2–3 min) de los flujos principales del empleador y del candidato.
 *
 * 1. Genera la narración en español por escena con la voz «Paulina» (es-MX) de macOS (`say`).
 * 2. Graba el navegador con Playwright; cada escena dura al menos lo que su narración.
 * 3. Une video y voz con ffmpeg (H.264 + AAC) y escribe subtítulos .srt.
 *
 * Uso (con la app arriba: `make start-memory`):
 *   node tests/e2e/record-demo.mjs        → docs/video/nexotalent-demo.mp4 y .srt
 * Requisitos: macOS (`say`), ffmpeg y Google Chrome (PW_CHANNEL=chromium para el de Playwright).
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const WEB = process.env.WEB_URL ?? 'http://localhost:5173';
const OUT_DIR = 'docs/video';
const VOICE = process.env.VOICE ?? 'Paulina';
const RATE = process.env.RATE ?? '178';
const SIZE = { width: 1280, height: 720 };
const TMP = mkdtempSync(join(tmpdir(), 'nexo-demo-'));

const run = Date.now().toString(36);
const employer = { company: 'Logística Demo', name: 'Elena Empleadora', email: `empresa-${run}@example.com`, password: 'Segura123' };
const candidate = { name: 'Carla Candidata', email: `carla-${run}@example.com`, password: 'Segura123' };
const JOB_TITLE = `QA Automation ${run.slice(-3).toUpperCase()}`;
const CV = `Carla Candidata — QA Engineer.
Experiencia avanzada en testing automatizado con Playwright y TypeScript.
Uso diario de SQL y Git; nociones de Docker. Inglés intermedio. Buena comunicación y trabajo en equipo.`;

// ── Guion: texto narrado (pronunciable) y subtítulo de cada escena ───────────
const SCENES = [
  { id: 'intro', say: 'Bienvenido a NexoTalent AI, la plataforma de reclutamiento con match explicable para talento de tecnología. En este video recorremos los flujos principales del empleador y del candidato.' },
  { id: 'employer-signup', say: 'Empezamos con el empleador. Se registra con el nombre de su empresa, su correo de trabajo y una contraseña.' },
  { id: 'job-form', say: 'Crea una vacante: título, descripción, seniority, salario mensual en dólares y las habilidades requeridas, marcando cuáles son obligatorias.' },
  { id: 'job-published', say: 'Al publicarla, aparece en su lista de vacantes y en el catálogo público, lista para recibir candidatos.' },
  { id: 'candidate-signup', say: 'Ahora el candidato. Crea su cuenta en segundos, sin datos sensibles como edad, género o fotografía.' },
  { id: 'cv-skills', say: 'Sube su currículum. La inteligencia artificial propone sus habilidades con un nivel, pero ninguna cuenta para el match hasta que el candidato las confirma.' },
  { id: 'match', say: 'Busca la vacante y ve su match: un puntaje con radar, fortalezas y brechas, explicado habilidad por habilidad. La inteligencia artificial orienta, pero la decisión siempre es humana.' },
  { id: 'apply-chat', say: 'Se postula con un clic. Si tiene dudas, abre el chat de la vacante: el asistente responde con el salario real, y al escribir hashtag Reclutador, avisa de inmediato al equipo de reclutamiento.' },
  { id: 'dashboard', say: 'En su panel sigue cada etapa de la postulación con un indicador de avance.' },
  { id: 'recruiter-chat', say: 'De vuelta con el empleador: una alerta sonora y un contador le indican que alguien pidió hablar con un reclutador. Abre la conversación y responde.' },
  { id: 'pipeline', say: 'En la vacante ve a sus candidatos ordenados por match. Solo una persona cambia el estatus: la pasa a revisión y luego la preselecciona.' },
  { id: 'notified', say: 'La candidata recibe la notificación al instante en la aplicación, y también por correo.' },
  { id: 'outro', say: 'Así funciona el núcleo de NexoTalent AI de punta a punta: vacantes, match explicable, postulación, chat con el reclutador y seguimiento. Gracias por ver.' },
];

// ── 1. Narración ─────────────────────────────────────────────────────────────
const probe = (file) =>
  Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).toString().trim());
for (const [i, s] of SCENES.entries()) {
  s.audio = join(TMP, `${String(i).padStart(2, '0')}-${s.id}.aiff`);
  execFileSync('say', ['-v', VOICE, '-r', RATE, '-o', s.audio, s.say]);
  s.duration = probe(s.audio);
}
const voiceTotal = SCENES.reduce((n, s) => n + s.duration, 0);
console.log(`Narración: ${SCENES.length} escenas, ${voiceTotal.toFixed(1)} s`);

// ── 2. Grabación ─────────────────────────────────────────────────────────────
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'chrome', slowMo: 60 });
const ctx = await browser.newContext({
  baseURL: WEB, locale: 'es-MX', viewport: SIZE, recordVideo: { dir: TMP, size: SIZE }, reducedMotion: 'no-preference',
});
await ctx.addInitScript(() => localStorage.setItem('nexo.chatTeaserDismissed', '1'));
const page = await ctx.newPage();
const t0 = Date.now();
const pause = (ms) => page.waitForTimeout(ms);
const type = (locator, text) => locator.pressSequentially(text, { delay: 25 });

/** Ejecuta la escena y espera, como mínimo, a que termine su narración. */
async function scene(id, fn) {
  const s = SCENES.find((x) => x.id === id);
  s.start = (Date.now() - t0) / 1000;
  await fn();
  const left = s.start + s.duration + 0.6 - (Date.now() - t0) / 1000;
  if (left > 0) await pause(left * 1000);
  console.log(`✔ ${id} @ ${s.start.toFixed(1)} s`);
}

async function logout() {
  await page.getByRole('button', { name: /^Salir/ }).click();
  await page.getByRole('link', { name: 'Entrar', exact: true }).waitFor();
}
async function login(tab, email, password) {
  await page.goto('/login');
  await page.getByRole('tab', { name: tab }).click();
  await page.getByLabel('Correo').fill(email);
  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: tab === 'Candidato' ? 'Entrar como candidato' : 'Entrar como empleador' }).click();
  await page.waitForURL(/\/(c|e)\/dashboard$/);
}
const smoothScroll = (y) => page.evaluate((top) => window.scrollTo({ top, behavior: 'smooth' }), y);
const chat = () => page.getByRole('dialog', { name: 'Chat de NexoTalent' });

try {
  await scene('intro', async () => {
    await page.goto('/');
    await pause(4000);
    await smoothScroll(700);
  });

  await scene('employer-signup', async () => {
    await page.goto('/registro/empleador');
    await type(page.getByLabel('Nombre de la empresa'), employer.company);
    await type(page.getByLabel('Tu nombre'), employer.name);
    await page.getByLabel('Correo de trabajo').fill(employer.email);
    await page.getByLabel('Contraseña').fill(employer.password);
    await page.getByRole('checkbox', { name: /aviso de privacidad/ }).check();
    await pause(500);
    await page.getByRole('button', { name: 'Crear cuenta de empleador' }).click();
    await page.waitForURL(/\/e\/vacantes/);
  });

  await scene('job-form', async () => {
    await page.getByRole('link', { name: '＋ Nueva vacante' }).click();
    await type(page.getByLabel('Título'), JOB_TITLE);
    await type(page.getByLabel('Descripción'), 'Automatización de pruebas E2E y de API para un equipo de logística.');
    await page.getByLabel('Seniority').selectOption('mid');
    await page.getByLabel('Salario mínimo (USD/mes)').fill('3800');
    await page.getByLabel('Salario máximo (USD/mes)').fill('4800');
    for (const skill of ['Testing automatizado', 'TypeScript', 'SQL']) {
      await page.getByLabel('Agregar skill requerida').selectOption({ label: skill });
      await page.getByRole('group', { name: 'Skills requeridas' }).getByRole('button', { name: 'Agregar', exact: true }).click();
    }
    await page.getByRole('checkbox', { name: 'Obligatoria' }).first().check();
    await page.getByRole('group', { name: 'Skills requeridas' }).scrollIntoViewIfNeeded();
  });

  await scene('job-published', async () => {
    await page.getByRole('button', { name: 'Publicar vacante' }).click();
    await page.waitForURL(/\/e\/vacantes$/);
    await page.getByRole('row').filter({ hasText: JOB_TITLE }).getByText('Publicada').waitFor();
  });

  // Cada escena cierra la sesión anterior al empezar, para que la narración coincida con lo que se ve.
  await scene('candidate-signup', async () => {
    await logout();
    await page.goto('/registro/candidato');
    await type(page.getByLabel('Nombre completo'), candidate.name);
    await page.getByLabel('Correo').fill(candidate.email);
    await page.getByLabel('Contraseña').fill(candidate.password);
    await page.getByRole('checkbox', { name: /aviso de privacidad/ }).check();
    await pause(400);
    await page.getByRole('button', { name: 'Crear cuenta de candidato' }).click();
    await page.waitForURL(/\/c\/profile/);
  });

  await scene('cv-skills', async () => {
    await page.getByLabel('Seniority').selectOption('mid');
    await page.getByRole('button', { name: 'Guardar mis datos' }).click();
    await page.getByText('Datos actualizados. Tu match se recalculó.').waitFor();
    await page.getByLabel(/Sube tu CV/).setInputFiles({ name: 'cv.txt', mimeType: 'text/plain', buffer: Buffer.from(CV) });
    const confirm = page.getByRole('button', { name: /^Confirmar \d+ skills?$/ });
    await confirm.waitFor();
    await confirm.scrollIntoViewIfNeeded();
    await pause(3500);
    await confirm.click();
    await page.getByText('Skills confirmadas. Tu match se recalculó.').waitFor();
  });

  await scene('match', async () => {
    await page.goto('/jobs');
    await type(page.getByLabel('Buscar vacantes'), JOB_TITLE);
    await page.getByRole('button', { name: 'Buscar' }).click();
    await page.getByRole('link', { name: JOB_TITLE, exact: true }).click();
    await page.getByRole('meter', { name: /^Match: \d+%$/ }).waitFor();
    await pause(3000);
    await smoothScroll(520);
    await pause(3500);
    await smoothScroll(0);
  });

  await scene('apply-chat', async () => {
    await page.getByRole('button', { name: 'Postular' }).click();
    await page.getByText(/Te postulaste/).waitFor();
    await pause(800);
    await page.getByRole('button', { name: /Preguntar sobre esta vacante/ }).click();
    await chat().getByRole('log', { name: 'Mensajes' }).getByText(/Soy el asistente/).first().waitFor();
    const input = chat().getByLabel('Escribe un mensaje');
    await type(input, '¿Cuál es el sueldo?');
    await chat().getByRole('button', { name: 'Enviar' }).click();
    await chat().getByText(/El salario de/).last().waitFor();
    await pause(2500);
    await type(input, 'Me gustaría hablar con #Reclutador');
    await chat().getByRole('button', { name: 'Enviar' }).click();
    await chat().getByText(/Avisamos al equipo/).last().waitFor();
  });

  await scene('dashboard', async () => {
    await chat().getByRole('button', { name: 'Cerrar chat' }).click();
    await page.goto('/c/dashboard');
    await page.getByRole('list', { name: 'Avance de tu postulación' }).first().waitFor();
  });

  await scene('recruiter-chat', async () => {
    await logout();
    await login('Empleador', employer.email, employer.password);
    await page.getByRole('button', { name: /Abrir chat/ }).click();
    await chat().getByText(/Pide hablar con un reclutador/).first().waitFor();
    await pause(1500);
    await chat().getByRole('button', { name: new RegExp(`${candidate.name} ·`) }).click();
    await type(chat().getByLabel('Escribe un mensaje'), 'Hola Carla, soy Elena. ¿Te parece una llamada mañana?');
    await chat().getByRole('button', { name: 'Enviar' }).click();
    await chat().getByText(/soy Elena/).last().waitFor();
  });

  await scene('pipeline', async () => {
    await chat().getByRole('button', { name: 'Cerrar chat' }).click();
    await page.goto('/e/vacantes');
    await page.getByRole('row').filter({ hasText: JOB_TITLE }).getByRole('link', { name: 'Candidatos' }).click();
    const group = page.getByRole('group', { name: `Cambiar estatus de ${candidate.name}` });
    await group.waitFor();
    await pause(2500);
    await group.getByRole('button', { name: 'En revisión' }).click();
    await page.getByText('Estatus actualizado a “En revisión”').waitFor();
    await pause(1500);
    await group.getByRole('button', { name: 'Preseleccionado' }).click();
    await page.getByText('Estatus actualizado a “Preseleccionado”').waitFor();
  });

  await scene('notified', async () => {
    await logout();
    await login('Candidato', candidate.email, candidate.password);
    await page.getByTestId('toast').filter({ hasText: '¡Fuiste preseleccionado!' }).waitFor();
  });

  await scene('outro', async () => {
    await pause(2500);
    await page.goto('/');
  });
} finally {
  await page.close();
  await ctx.close();
  await browser.close();
}

// ── 3. Montaje ───────────────────────────────────────────────────────────────
const video = join(TMP, readdirSync(TMP).find((f) => f.endsWith('.webm')));
mkdirSync(OUT_DIR, { recursive: true });
const out = join(OUT_DIR, 'nexotalent-demo.mp4');
const recorded = SCENES.filter((s) => s.start !== undefined);
const inputs = recorded.flatMap((s) => ['-i', s.audio]);
const delays = recorded.map((s, i) => `[${i + 1}:a]adelay=${Math.round(s.start * 1000)}:all=1[a${i}]`).join(';');
const mix = `${recorded.map((_, i) => `[a${i}]`).join('')}amix=inputs=${recorded.length}:normalize=0,apad[aout]`;
execFileSync('ffmpeg', [
  '-y', '-loglevel', 'error', '-i', video, ...inputs,
  '-filter_complex', `${delays};${mix}`,
  '-map', '0:v', '-map', '[aout]', '-shortest',
  '-c:v', 'libx264', '-preset', 'medium', '-crf', '22', '-pix_fmt', 'yuv420p', '-r', '30',
  '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', out,
], { stdio: 'inherit' });

const ts = (sec) => {
  const ms = Math.round(sec * 1000);
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${p(Math.floor(ms / 3_600_000))}:${p(Math.floor(ms / 60_000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
};
const srt = recorded
  .map((s, i) => `${i + 1}\n${ts(s.start)} --> ${ts(s.start + s.duration)}\n${s.say.replace('hashtag Reclutador', '#Reclutador')}\n`)
  .join('\n');
writeFileSync(join(OUT_DIR, 'nexotalent-demo.srt'), srt);
console.log(`\nListo: ${out} (${probe(out).toFixed(1)} s) y subtítulos ${join(OUT_DIR, 'nexotalent-demo.srt')}`);
