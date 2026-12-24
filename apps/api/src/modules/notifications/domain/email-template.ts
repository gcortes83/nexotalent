import { DEFAULT_APP_URL } from '../../../shared/app-url.js';
import type { NotificationKind } from './notification.js';

/**
 * Plantilla de los avisos por correo (dominio puro: sin I/O). Genera la versión HTML y la de texto plano.
 * Reglas: todo dato dinámico se escapa; solo CSS en línea y tablas (compatibles con clientes de correo);
 * sin imágenes remotas, scripts, hojas externas ni píxeles de rastreo.
 */

export interface EmailTemplateInput {
  recipientName: string;
  kind: NotificationKind;
  title: string;
  body: string;
  status?: string;
  jobTitle?: string;
  organizationName?: string;
  /** URL pública de la web (APP_URL); los enlaces del correo son absolutos. */
  appUrl: string;
}

export interface RenderedEmail {
  subject: string;
  text: string;
  html: string;
}

type Tone = 'celebrate' | 'neutral' | 'closed';

const TONES: Record<Tone, { accent: string; soft: string; badge: string }> = {
  celebrate: { accent: '#16a34a', soft: '#ecfdf5', badge: '🎉 ¡Buenas noticias!' },
  neutral: { accent: '#6d5efc', soft: '#f3f1ff', badge: 'Actualización de tu proceso' },
  closed: { accent: '#64748b', soft: '#f1f5f9', badge: 'Aviso de vacante' },
};

const FOOTER = 'La IA orienta; las decisiones de contratación siempre son humanas.';

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

const toneOf = (kind: NotificationKind): Tone => (kind === 'selected' ? 'celebrate' : kind === 'job_closed' ? 'closed' : 'neutral');

/** Solo URLs http(s): cualquier otro esquema (javascript:, data:, …) o una URL inválida cae en DEFAULT_APP_URL. */
function safeBaseUrl(appUrl: string): string {
  try {
    const { protocol } = new URL(appUrl);
    if (protocol === 'http:' || protocol === 'https:') return appUrl.replace(/\/+$/, '');
  } catch {
    /* URL inválida */
  }
  return DEFAULT_APP_URL;
}

function actionOf(kind: NotificationKind, appUrl: string) {
  const base = safeBaseUrl(appUrl);
  return kind === 'job_closed'
    ? { label: 'Explorar vacantes', url: `${base}/jobs` }
    : { label: 'Ver mi postulación', url: `${base}/c/dashboard` };
}

export function renderNotificationEmail(i: EmailTemplateInput): RenderedEmail {
  const tone = toneOf(i.kind);
  const t = TONES[tone];
  const action = actionOf(i.kind, i.appUrl);
  const context = [i.jobTitle, i.organizationName].filter(Boolean).join(' · ');
  const e = escapeHtml;

  const text = [
    `Hola ${i.recipientName}:`,
    '',
    i.title,
    i.body,
    ...(context ? ['', `Vacante: ${context}`] : []),
    '',
    `${action.label}: ${action.url}`,
    '',
    '— NexoTalent AI',
    FOOTER,
    'Recibes este correo porque tienes una postulación en NexoTalent AI.',
  ].join('\n');

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${e(i.title)}</title>
</head>
<body style="margin:0;padding:0;background:#f4f5fb;font-family:Segoe UI,Helvetica,Arial,sans-serif;color:#1f2433;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${e(i.body)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f5fb;padding:32px 12px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" data-tone="${tone}" style="max-width:600px;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e4e6f0;">
<tr><td style="background:#161a26;padding:20px 28px;">
<span style="font-size:22px;font-weight:700;color:#ffffff;">Nexo<span style="color:#22d3ee;">Talent</span> AI</span>
<span style="display:block;font-size:12px;color:#a5adc6;margin-top:2px;">Reclutamiento con match explicable</span>
</td></tr>
<tr><td style="height:4px;background:${t.accent};font-size:0;line-height:0;">&nbsp;</td></tr>
<tr><td style="padding:28px 28px 8px;">
<span style="display:inline-block;background:${t.soft};color:${t.accent};font-size:12px;font-weight:600;padding:4px 10px;border-radius:999px;">${t.badge}</span>
<p style="margin:18px 0 6px;font-size:15px;">Hola ${e(i.recipientName)}:</p>
<h1 style="margin:0 0 12px;font-size:24px;line-height:1.3;color:${t.accent};">${e(i.title)}</h1>
<p style="margin:0 0 16px;font-size:15px;line-height:1.6;">${e(i.body)}</p>
${context ? `<p style="margin:0 0 20px;padding:12px 14px;background:#f8f9fc;border-left:3px solid ${t.accent};font-size:14px;color:#4a5068;">💼 ${e(context)}</p>` : ''}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 24px;"><tr>
<td style="border-radius:10px;background:${t.accent};">
<a href="${e(action.url)}" style="display:inline-block;padding:12px 22px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;">${action.label}</a>
</td></tr></table>
<p style="margin:0 0 4px;font-size:12px;color:#6b7190;">Si el botón no funciona, copia este enlace: <a href="${e(action.url)}" style="color:#6d5efc;">${e(action.url)}</a></p>
</td></tr>
<tr><td style="padding:18px 28px 24px;border-top:1px solid #eef0f6;font-size:12px;line-height:1.6;color:#6b7190;">
<strong style="color:#4a5068;">${FOOTER}</strong><br>
Recibes este correo porque tienes una postulación en NexoTalent AI.<br>
© NexoTalent AI
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

  return { subject: `NexoTalent · ${i.title}`, text, html };
}
