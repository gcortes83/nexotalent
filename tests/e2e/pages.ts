/** Páginas que recorren las auditorías responsiva y de accesibilidad. */
import type { Page } from '@playwright/test';

export type Who = 'anon' | 'candidata@example.com' | 'reclutador@example.com';
export const PAGES: { path: string; who: Who; ready: RegExp | string }[] = [
  { path: '/', who: 'anon', ready: /explicado skill por skill/ },
  { path: '/login', who: 'anon', ready: 'Inicia sesión' },
  { path: '/login?demo=1', who: 'anon', ready: 'Entra con una cuenta de demo' },
  { path: '/registro/candidato', who: 'anon', ready: 'Crea tu cuenta de candidato' },
  { path: '/registro/empleador', who: 'anon', ready: 'Registra tu empresa' },
  { path: '/jobs', who: 'anon', ready: 'vacantes' },
  { path: '/jobs/job_backend_node', who: 'candidata@example.com', ready: 'Tu match' },
  { path: '/c/dashboard', who: 'candidata@example.com', ready: 'Mis postulaciones' },
  { path: '/c/profile', who: 'candidata@example.com', ready: 'Vacantes a las que me postulé' },
  { path: '/e/dashboard', who: 'reclutador@example.com', ready: 'Dashboard del empleador' },
  { path: '/e/jobs/job_frontend_react', who: 'reclutador@example.com', ready: 'Candidatos' },
  { path: '/e/vacantes', who: 'reclutador@example.com', ready: 'Mis vacantes' },
  { path: '/e/vacantes/nueva', who: 'reclutador@example.com', ready: 'Nueva vacante' },
  { path: '/e/vacantes/job_backend_node/editar', who: 'reclutador@example.com', ready: 'Editar vacante' },
  { path: '/e/importar', who: 'reclutador@example.com', ready: 'Importar vacantes' },
  { path: '/no-existe', who: 'anon', ready: 'Página no encontrada' },
];

const tokens = new Map<string, string>();
export async function signIn(page: Page, who: Who) {
  if (who === 'anon') return;
  if (!tokens.has(who)) {
    const res = await page.request.post('/v1/auth/demo-login', { data: { email: who } });
    tokens.set(who, (await res.json()).token);
  }
  await page.addInitScript((t) => localStorage.setItem('nexo.token', t), tokens.get(who)!);
}
