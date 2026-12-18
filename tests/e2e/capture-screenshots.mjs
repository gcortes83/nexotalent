/**
 * Genera las capturas de pantalla de docs/17-guia-de-pruebas.md recorriendo todos los flujos
 * contra la app YA levantada (make start-memory recomendado: datos de demo limpios).
 *
 *   node tests/e2e/capture-screenshots.mjs                # WEB_URL=http://localhost:5173
 *   WEB_URL=http://localhost:8080 node tests/e2e/capture-screenshots.mjs
 *
 * Usa Google Chrome (PW_CHANNEL=chrome, por defecto) o Chromium de Playwright (PW_CHANNEL=chromium).
 * Correos únicos por corrida: es re-ejecutable.
 */
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';

const WEB = process.env.WEB_URL ?? 'http://localhost:5173';
const API = process.env.API_URL ?? 'http://localhost:4000';
const OUT = 'docs/img/pruebas';
mkdirSync(OUT, { recursive: true });

const run = Date.now().toString(36);
const employer = { company: `Logística Demo ${run}`, name: 'Elena Empleadora', email: `empresa-${run}@example.com`, password: 'Segura123' };
const candidate = { name: 'Carla Candidata', email: `carla-${run}@example.com`, password: 'Segura123' };
const JOB_TITLE = `QA Automation ${run}`;
const CV = `Carla Candidata — QA Engineer.
Experiencia avanzada en testing automatizado con Playwright y TypeScript.
Uso diario de SQL y Git; nociones de Docker. Inglés intermedio. Buena comunicación y trabajo en equipo.`;
const CSV = `externalId,title,description,seniority,modality,country,city,salaryMin,salaryMax,currency,positions,skills
DEMO-${run}-1,Data Engineer ${run},"Pipelines de datos batch y streaming.",senior,remote,MX,,4500,5500,USD,1,"Python:4:must;SQL:4"
DEMO-${run}-2,Sin descripción,,mid,remote,MX,,,,USD,1,SQL:3`;

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'chrome' });
const failures = [];

async function newPage({ chatTeaser = false, ...opts } = {}) {
  const ctx = await browser.newContext({ baseURL: WEB, locale: 'es-MX', viewport: { width: 1366, height: 900 }, reducedMotion: 'reduce', ...opts });
  // La burbuja del chat se descarta de antemano para que no tape contenido; las capturas del chat la muestran.
  if (!chatTeaser) await ctx.addInitScript(() => localStorage.setItem('nexo.chatTeaserDismissed', '1'));
  return ctx.newPage();
}

async function shot(page, name, { fullPage = false } = {}) {
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage });
  console.log(`✔ ${name}`);
}

async function step(name, fn) {
  try {
    await fn();
  } catch (err) {
    failures.push(name);
    console.error(`✖ ${name}: ${err.message.split('\n')[0]}`);
  }
}

async function logout(page) {
  await page.getByRole('button', { name: /^Salir/ }).click();
  await page.getByRole('link', { name: 'Entrar', exact: true }).waitFor();
}

async function demoLogin(page, account) {
  await page.goto('/login?demo=1');
  await page.getByRole('button', { name: account }).click();
  await page.waitForURL(/\/(c|e)\/dashboard$/);
}

async function passwordLogin(page, tab, email, password) {
  await page.goto('/login');
  await page.getByRole('tab', { name: tab }).click();
  await page.getByLabel('Correo').fill(email);
  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: tab === 'Candidato' ? 'Entrar como candidato' : 'Entrar como empleador' }).click();
  await page.waitForURL(/\/(c|e)\/dashboard$/);
}

const page = await newPage();

// ── Público ────────────────────────────────────────────────────────────────
await step('01-landing', async () => { await page.goto('/'); await shot(page, '01-landing'); });
await step('02-landing-en', async () => {
  const en = await newPage();
  await en.goto('/?lang=en');
  await shot(en, '02-landing-en');
  await en.context().close();
});
await step('03-login', async () => { await page.goto('/login'); await shot(page, '03-login'); });
await step('04-login-demo', async () => { await page.goto('/login?demo=1'); await shot(page, '04-login-demo'); });
await step('05-vacantes', async () => { await page.goto('/jobs'); await shot(page, '05-vacantes'); });
await step('06-vacantes-filtros', async () => {
  const filters = page.getByRole('complementary', { name: 'Filtros' });
  await filters.getByRole('checkbox', { name: /Remoto/ }).click();
  await page.waitForURL(/modality=remote/);
  await filters.getByRole('checkbox', { name: /Senior/ }).click();
  await page.waitForURL(/seniority=senior/);
  await shot(page, '06-vacantes-filtros');
});
await step('07-vacantes-urgentes', async () => {
  await page.goto('/jobs');
  await page.getByRole('checkbox', { name: /Solo vacantes urgentes/ }).click();
  await page.waitForURL(/urgent=true/);
  await shot(page, '07-vacantes-urgentes');
});
await step('08-detalle-sin-sesion', async () => { await page.goto('/jobs/job_backend_node'); await shot(page, '08-detalle-sin-sesion'); });

// ── Empleador: registro, crear y publicar vacante ──────────────────────────
await step('09-registro-empleador', async () => {
  await page.goto('/registro/empleador');
  await page.getByLabel('Nombre de la empresa').fill(employer.company);
  await page.getByLabel('Tu nombre').fill(employer.name);
  await page.getByLabel('Correo de trabajo').fill(employer.email);
  await page.getByLabel('Contraseña').fill(employer.password);
  await page.getByRole('checkbox', { name: /aviso de privacidad/ }).check();
  await shot(page, '09-registro-empleador');
  await page.getByRole('button', { name: 'Crear cuenta de empleador' }).click();
  await page.waitForURL(/\/e\/vacantes/);
});
await step('10-nueva-vacante', async () => {
  await page.getByRole('link', { name: '＋ Nueva vacante' }).click();
  await page.getByLabel('Título').fill(JOB_TITLE);
  await page.getByLabel('Descripción').fill('Automatización de pruebas E2E y de API para un equipo de logística.');
  await page.getByLabel('Seniority').selectOption('mid');
  for (const skill of ['Testing automatizado', 'TypeScript', 'SQL']) {
    await page.getByLabel('Agregar skill requerida').selectOption({ label: skill });
    await page.getByRole('group', { name: 'Skills requeridas' }).getByRole('button', { name: 'Agregar', exact: true }).click();
  }
  await page.getByRole('checkbox', { name: 'Obligatoria' }).first().check();
  const soft = page.getByRole('group', { name: 'Soft skills (opcional)' });
  await soft.getByLabel('Agregar soft skill').selectOption({ label: 'Comunicación' });
  await soft.getByRole('button', { name: 'Agregar', exact: true }).click();
  await shot(page, '10-nueva-vacante', { fullPage: true });
  await page.getByRole('button', { name: 'Publicar vacante' }).click();
  await page.waitForURL(/\/e\/vacantes$/);
});
await step('11-mis-vacantes', async () => {
  await page.getByRole('row').filter({ hasText: JOB_TITLE }).getByText('Publicada').waitFor();
  await shot(page, '11-mis-vacantes');
  await logout(page);
});

// ── Candidata: registro, CV, skills, match y postulación ───────────────────
await step('12-registro-candidato', async () => {
  await page.goto('/registro/candidato');
  await page.getByLabel('Nombre completo').fill(candidate.name);
  await page.getByLabel('Correo').fill(candidate.email);
  await page.getByLabel('Contraseña').fill(candidate.password);
  await page.getByRole('checkbox', { name: /aviso de privacidad/ }).check();
  await shot(page, '12-registro-candidato');
  await page.getByRole('button', { name: 'Crear cuenta de candidato' }).click();
  await page.waitForURL(/\/c\/profile/);
});
await step('13-skills-propuestas', async () => {
  await page.getByLabel('Seniority').selectOption('mid');
  await page.getByRole('button', { name: 'Guardar mis datos' }).click();
  await page.getByText('Datos actualizados. Tu match se recalculó.').waitFor();
  await page.getByLabel(/Sube tu CV/).setInputFiles({ name: 'cv.txt', mimeType: 'text/plain', buffer: Buffer.from(CV) });
  const confirm = page.getByRole('button', { name: /^Confirmar \d+ skills?$/ });
  await confirm.waitFor();
  await confirm.scrollIntoViewIfNeeded();
  await shot(page, '13-skills-propuestas', { fullPage: true });
});
await step('14-skills-confirmadas', async () => {
  await page.getByRole('button', { name: /^Confirmar \d+ skills?$/ }).click();
  await page.getByText('Skills confirmadas. Tu match se recalculó.').waitFor();
  await shot(page, '14-skills-confirmadas');
});
await step('15-detalle-match', async () => {
  await page.goto('/jobs');
  await page.getByLabel('Buscar vacantes').fill(JOB_TITLE);
  await page.getByRole('button', { name: 'Buscar' }).click();
  await page.getByRole('link', { name: JOB_TITLE, exact: true }).click();
  await page.getByRole('meter', { name: /^Match: \d+%$/ }).waitFor();
  await shot(page, '15-detalle-match', { fullPage: true });
});
await step('16-postulacion', async () => {
  await page.getByRole('button', { name: 'Postular' }).click();
  await page.getByText(/Te postulaste/).waitFor();
  await page.getByText(/Te postulaste/).scrollIntoViewIfNeeded();
  await shot(page, '16-postulacion');
});
await step('17-dashboard-candidata', async () => {
  await page.goto('/c/dashboard');
  await page.getByRole('list', { name: 'Avance de tu postulación' }).first().waitFor();
  await shot(page, '17-dashboard-candidata');
  await logout(page);
});

// ── Empleador: pipeline y cambio de estatus ────────────────────────────────
await step('18-dashboard-empleador', async () => {
  await passwordLogin(page, 'Empleador', employer.email, employer.password);
  await shot(page, '18-dashboard-empleador');
});
await step('19-candidatos-por-match', async () => {
  await page.goto('/e/vacantes');
  await page.getByRole('row').filter({ hasText: JOB_TITLE }).getByRole('link', { name: 'Candidatos' }).click();
  await page.getByRole('group', { name: `Cambiar estatus de ${candidate.name}` }).waitFor();
  await shot(page, '19-candidatos-por-match');
});
await step('20-cambio-estatus', async () => {
  const group = page.getByRole('group', { name: `Cambiar estatus de ${candidate.name}` });
  await group.getByRole('button', { name: 'En revisión' }).click();
  await page.getByText('Estatus actualizado a “En revisión”').waitFor();
  await group.getByRole('button', { name: 'Preseleccionado' }).click();
  await page.getByText('Estatus actualizado a “Preseleccionado”').waitFor();
  await shot(page, '20-cambio-estatus');
  await logout(page);
});
await step('21-toast-preseleccion', async () => {
  await passwordLogin(page, 'Candidato', candidate.email, candidate.password);
  await page.getByTestId('toast').filter({ hasText: '¡Fuiste preseleccionado!' }).waitFor();
  await shot(page, '21-toast-preseleccion');
});
await step('22-marca-seleccionado', async () => {
  await page.goto('/c/profile');
  const row = page.getByRole('row').filter({ hasText: JOB_TITLE });
  await row.getByText(/Seleccionado/).waitFor();
  await row.scrollIntoViewIfNeeded();
  await shot(page, '22-marca-seleccionado');
  await logout(page);
});

// ── Empleador: importar y cerrar vacante ───────────────────────────────────
await step('23-importar-csv', async () => {
  await passwordLogin(page, 'Empleador', employer.email, employer.password);
  await page.goto('/e/importar');
  await page.getByLabel(/Archivo CSV/).setInputFiles({ name: 'vacantes.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });
  await page.getByRole('button', { name: '⇪ Importar' }).click();
  await page.getByText(/Fila 2:/).waitFor();
  await shot(page, '23-importar-csv', { fullPage: true });
});
await step('24-vacante-cerrada', async () => {
  await page.goto('/e/vacantes');
  const row = page.getByRole('row').filter({ hasText: JOB_TITLE });
  page.once('dialog', (d) => d.accept());
  await row.getByRole('button', { name: 'Cerrar vacante' }).click();
  await page.getByText(/Avisamos a 1 candidato/).waitFor();
  await shot(page, '24-vacante-cerrada');
  await logout(page);
});
await step('25-toast-vacante-cerrada', async () => {
  await passwordLogin(page, 'Candidato', candidate.email, candidate.password);
  await page.getByTestId('toast').filter({ hasText: 'Vacante cerrada' }).waitFor();
  await shot(page, '25-toast-vacante-cerrada');
  await logout(page);
});

// ── Cuentas de demo sembradas ──────────────────────────────────────────────
await step('26-dashboard-ana', async () => {
  await demoLogin(page, /Ana · candidata con skills/);
  await shot(page, '26-dashboard-ana');
});
await step('27-radar-ana', async () => {
  await page.goto('/jobs/job_backend_node');
  await page.getByRole('meter', { name: /^Match: \d+%$/ }).waitFor();
  await shot(page, '27-radar-ana', { fullPage: true });
  await logout(page);
});
await step('28-estancadas', async () => {
  await demoLogin(page, /Rita · reclutadora/);
  await page.getByRole('heading', { name: 'Postulaciones sin movimiento' }).waitFor();
  await shot(page, '28-estancadas');
  await logout(page);
});

// ── Responsivo y correos ───────────────────────────────────────────────────
await step('29-movil', async () => {
  const mobile = await newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await mobile.goto('/jobs');
  await shot(mobile, '29-movil');
  await mobile.context().close();
});
// Correos con plantilla (change add-email-templates): vista previa renderizada de los avisos simulados.
async function emailShot(name, subject) {
  const { items } = await (await fetch(`${API}/v1/dev/emails`)).json();
  const index = items.findIndex((m) => m.subject.includes(subject));
  if (index < 0) throw new Error(`No hay correo «${subject}»`);
  const mail = await newPage({ viewport: { width: 760, height: 900 } });
  await mail.goto(`${API}/v1/dev/emails/${index}/html`);
  await shot(mail, name, { fullPage: true });
  await mail.context().close();
}
await step('30-correos', () => emailShot('30-correos', '¡Fuiste preseleccionado!'));
await step('37-correo-vacante-cerrada', () => emailShot('37-correo-vacante-cerrada', 'Vacante cerrada'));

// ── Chat candidato ↔ reclutador (change add-recruiter-chat) ─────────────────
const chat = await newPage({ chatTeaser: true });
const chatDialog = () => chat.getByRole('dialog', { name: 'Chat de NexoTalent' });
const say = async (text, expectText) => {
  await chatDialog().getByLabel('Escribe un mensaje').fill(text);
  await chatDialog().getByRole('button', { name: 'Enviar' }).click();
  await chatDialog().getByRole('log', { name: 'Mensajes' }).getByText(expectText).last().waitFor();
};
await step('31-chat-burbuja', async () => {
  await demoLogin(chat, /Ana · candidata con skills/);
  await chat.getByRole('button', { name: 'Cerrar aviso del chat' }).waitFor();
  await shot(chat, '31-chat-burbuja');
});
await step('32-chat-asistente', async () => {
  await chat.goto('/jobs/job_backend_node');
  await chat.getByRole('button', { name: /Preguntar sobre esta vacante/ }).click();
  await chatDialog().getByRole('log', { name: 'Mensajes' }).getByText(/Soy el asistente/).first().waitFor();
  await say('¿Cuál es el sueldo?', /El salario de/);
  await say('¿Qué requisitos piden?', /se piden/);
  await shot(chat, '32-chat-asistente');
});
await step('33-chat-escalamiento', async () => {
  await say('Necesito hablar con #Reclutador, por favor', /Avisamos al equipo/);
  await shot(chat, '33-chat-escalamiento');
});
await step('34-chat-adjuntos-contacto', async () => {
  await chatDialog().getByLabel('Adjuntar imagen o documento').setInputFiles(`${OUT}/27-radar-ana.png`);
  await chatDialog().getByRole('img', { name: '27-radar-ana.png' }).waitFor();
  await chatDialog().getByRole('button', { name: 'Compartir mis datos de contacto' }).click();
  await chatDialog().getByRole('button', { name: 'Enviar datos' }).click();
  await chatDialog().getByText('Datos de contacto').last().waitFor();
  await shot(chat, '34-chat-adjuntos-contacto');
  await chatDialog().getByRole('button', { name: 'Cerrar chat' }).click();
  await logout(chat);
});
await step('35-chat-alerta-reclutador', async () => {
  await demoLogin(chat, /Rubén · reclutador/);
  await chat.getByRole('button', { name: /Abrir chat/ }).click();
  await chatDialog().getByText(/Pide hablar con un reclutador/).first().waitFor();
  await shot(chat, '35-chat-alerta-reclutador');
});
await step('36-chat-respuesta-reclutador', async () => {
  await chatDialog().getByRole('button', { name: /Ana Ejemplo · Backend/ }).click();
  await say('Hola Ana, soy Rubén. ¿Te parece una llamada mañana a las 10:00?', /soy Rubén/);
  await shot(chat, '36-chat-respuesta-reclutador');
  await chat.context().close();
});

await browser.close();
if (failures.length) {
  console.error(`\n${failures.length} capturas fallaron: ${failures.join(', ')}`);
  process.exit(1);
}
console.log('\nListo: capturas en', OUT);
