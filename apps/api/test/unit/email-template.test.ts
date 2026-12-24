/**
 * Change add-email-templates: plantilla HTML + texto de los avisos por correo (dominio puro).
 */
import { DEFAULT_APP_URL } from '../../src/shared/app-url.js';
import { describe, expect, it } from 'vitest';
import {
  escapeHtml,
  renderNotificationEmail,
  type EmailTemplateInput,
} from '../../src/modules/notifications/domain/email-template.js';

const FOOTER = 'La IA orienta; las decisiones de contratación siempre son humanas';

const base = (over: Partial<EmailTemplateInput> = {}): EmailTemplateInput => ({
  recipientName: 'Ana Ejemplo',
  kind: 'selected',
  title: '¡Fuiste preseleccionado!',
  body: 'Tu postulación a Backend Engineer Node.js avanzó a preselección.',
  status: 'shortlisted',
  jobTitle: 'Backend Engineer Node.js',
  organizationName: 'Fintech Ejemplo',
  appUrl: 'http://localhost:5173',
  ...over,
});

describe('renderNotificationEmail · estructura', () => {
  it('arma el asunto con la marca', () => {
    expect(renderNotificationEmail(base()).subject).toBe('NexoTalent · ¡Fuiste preseleccionado!');
  });

  it('el HTML es un documento en español con nombre, título, cuerpo, marca y pie ético', () => {
    const { html } = renderNotificationEmail(base());
    expect(html.startsWith('<!DOCTYPE html>')).toBe(true);
    expect(html).toContain('lang="es"');
    expect(html).toContain('Ana Ejemplo');
    expect(html).toContain('¡Fuiste preseleccionado!');
    expect(html).toContain('Tu postulación a Backend Engineer Node.js avanzó a preselección.');
    expect(html).toContain('NexoTalent');
    expect(html).toContain(FOOTER);
  });

  it('incluye la línea de contexto con vacante y organización', () => {
    const { html } = renderNotificationEmail(base());
    expect(html).toContain('Backend Engineer Node.js');
    expect(html).toContain('Fintech Ejemplo');
  });

  it('incluye un preheader oculto con el cuerpo del aviso', () => {
    const body = 'Texto único del preheader para la prueba.';
    const { html } = renderNotificationEmail(base({ body }));
    const hidden = html.match(/<[^>]*display:\s*none[^>]*>([^<]*)</i);
    expect(hidden).not.toBeNull();
    expect(hidden![1]).toContain(body);
  });

  it('exporta la URL por defecto de la app', () => {
    expect(DEFAULT_APP_URL).toBe('http://localhost:5173');
  });
});

describe('renderNotificationEmail · botón de acción', () => {
  it.each(['selected', 'status_changed'] as const)('kind %s → "Ver mi postulación" a /c/dashboard', (kind) => {
    const { html } = renderNotificationEmail(base({ kind, status: kind === 'selected' ? 'shortlisted' : 'offer' }));
    expect(html).toContain('Ver mi postulación');
    expect(html).toContain('href="http://localhost:5173/c/dashboard"');
  });

  it('kind job_closed → "Explorar vacantes" a /jobs', () => {
    const { html } = renderNotificationEmail(base({ kind: 'job_closed', title: 'Vacante cerrada', status: undefined }));
    expect(html).toContain('Explorar vacantes');
    expect(html).toContain('href="http://localhost:5173/jobs"');
    expect(html).not.toContain('Ver mi postulación');
  });

  // Revisión adversarial H2: un esquema distinto de http(s) nunca llega al href.
  it.each(['javascript:alert(1)', 'data:text/html,x', 'no es una url'])('appUrl inseguro (%s) → usa DEFAULT_APP_URL', (appUrl) => {
    const { html, text } = renderNotificationEmail(base({ appUrl }));
    expect(html).toContain('href="http://localhost:5173/c/dashboard"');
    expect(html).not.toMatch(/href="(javascript|data):/i);
    expect(text).toContain('Ver mi postulación: http://localhost:5173/c/dashboard');
  });

  it('normaliza la "/" final de appUrl', () => {
    const { html, text } = renderNotificationEmail(base({ appUrl: 'https://nexo.example.com/' }));
    expect(html).toContain('href="https://nexo.example.com/c/dashboard"');
    expect(html).not.toContain('//c/dashboard');
    expect(text).not.toContain('//c/dashboard');
  });
});

describe('renderNotificationEmail · versión de texto', () => {
  it('saludo, cuerpo, botón con URL absoluta y pie; sin etiquetas', () => {
    const i = base();
    const { text } = renderNotificationEmail(i);
    expect(text).toContain('Hola Ana Ejemplo');
    expect(text).toContain(i.body);
    expect(text).toContain('Ver mi postulación: http://localhost:5173/c/dashboard');
    expect(text).toContain(FOOTER);
    expect(text).not.toContain('<');
  });

  it('job_closed usa "Explorar vacantes" con su URL', () => {
    const { text } = renderNotificationEmail(base({ kind: 'job_closed', title: 'Vacante cerrada' }));
    expect(text).toContain('Explorar vacantes: http://localhost:5173/jobs');
  });
});

describe('renderNotificationEmail · tonos', () => {
  it('selected → celebrate', () => {
    expect(renderNotificationEmail(base()).html).toContain('data-tone="celebrate"');
  });

  it('status_changed a rejected → neutral', () => {
    const { html } = renderNotificationEmail(base({ kind: 'status_changed', status: 'rejected', title: 'Actualización de tu postulación' }));
    expect(html).toContain('data-tone="neutral"');
    expect(html).not.toContain('data-tone="celebrate"');
  });

  it('status_changed con otro estatus → neutral', () => {
    const { html } = renderNotificationEmail(base({ kind: 'status_changed', status: 'in_review', title: 'Tu postulación está en revisión' }));
    expect(html).toContain('data-tone="neutral"');
  });

  it('job_closed → closed', () => {
    const { html } = renderNotificationEmail(base({ kind: 'job_closed', title: 'Vacante cerrada' }));
    expect(html).toContain('data-tone="closed"');
  });
});

describe('seguridad', () => {
  it('escapa datos dinámicos con HTML y no deja etiquetas <script>', () => {
    const { html } = renderNotificationEmail(base({
      recipientName: 'Ana <script>alert(1)</script> & Co',
      jobTitle: 'Dev "Senior" O\'Brien',
      body: 'Cuerpo con "comillas" y \'apóstrofos\' <b>negritas</b>',
    }));
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('&amp;');
    expect(html).toMatch(/&quot;Senior&quot;/);
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toContain('<b>negritas</b>');
  });

  // Revisión adversarial H6: la plantilla de dominio no afirma que los datos sean de demostración.
  it('el pie no menciona datos de demostración (sirve también fuera de la demo)', () => {
    const { html, text } = renderNotificationEmail(base());
    expect(html).not.toMatch(/demostraci[oó]n|sint[eé]tico/i);
    expect(text).not.toMatch(/demostraci[oó]n|sint[eé]tico/i);
  });

  it('no contiene imágenes remotas, scripts, hojas externas ni @import', () => {
    const { html } = renderNotificationEmail(base());
    expect(html).not.toMatch(/<img[^>]*src="http/i);
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/<link/i);
    expect(html).not.toContain('@import');
  });

  it('escapeHtml escapa & < > " \'', () => {
    expect(escapeHtml(`a & b < c > d " e ' f`)).toBe('a &amp; b &lt; c &gt; d &quot; e &#39; f');
  });
});
