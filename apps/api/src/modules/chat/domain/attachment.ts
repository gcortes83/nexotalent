/**
 * Adjuntos del chat: imágenes (PNG, JPG, WEBP) y documentos (PDF, TXT) de hasta 5 MB. El tipo se valida por
 * magic bytes y debe coincidir con el Content-Type declarado; un archivo disfrazado se rechaza.
 */
import { ValidationError } from '../../../shared/errors.js';

export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;
export const ATTACHMENT_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf', 'text/plain'] as const;
export type AttachmentType = (typeof ATTACHMENT_TYPES)[number];

const startsWith = (buf: Buffer, bytes: number[], offset = 0) => bytes.every((b, i) => buf[offset + i] === b);
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

/** Tipo binario detectado por firma, o null si no es ninguno de los conocidos. */
function sniff(buf: Buffer): AttachmentType | null {
  if (startsWith(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (startsWith(buf, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(buf, ascii('RIFF')) && startsWith(buf, ascii('WEBP'), 8)) return 'image/webp';
  if (startsWith(buf, ascii('%PDF-'))) return 'application/pdf';
  return null;
}

const isUtf8Text = (buf: Buffer) => {
  if (buf.includes(0x00)) return false;
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(buf);
    return true;
  } catch {
    return false;
  }
};

export function classifyAttachment(buf: Buffer, declaredType: string): { contentType: AttachmentType; kind: 'image' | 'document' } {
  const declared = declaredType.split(';')[0]!.trim().toLowerCase();
  if (!(ATTACHMENT_TYPES as readonly string[]).includes(declared)) {
    throw new ValidationError('Tipo de archivo no permitido: usa PNG, JPG, WEBP, PDF o TXT');
  }
  if (buf.length === 0) throw new ValidationError('El archivo está vacío');
  if (buf.length > MAX_ATTACHMENT_BYTES) throw new ValidationError('El archivo supera 5 MB');
  const detected = sniff(buf);
  if (declared === 'text/plain') {
    if (detected || !isUtf8Text(buf)) throw new ValidationError('El archivo no es texto plano válido');
    return { contentType: 'text/plain', kind: 'document' };
  }
  if (detected !== declared) throw new ValidationError('El contenido del archivo no coincide con su tipo');
  return { contentType: detected, kind: detected.startsWith('image/') ? 'image' : 'document' };
}

const MAX_NAME = 120;

/** Nombre seguro para mostrar y descargar: sin rutas ni caracteres de control, máx. 120 caracteres. */
export function safeFileName(name: string): string {
  // Sin rutas, caracteres de control (C0/C1) ni de formato (\p{Cf}: bidi como U+202E, que disfrazan la extensión).
  const base = (name.split(/[\\/]/).pop() ?? '').replace(/[\u0000-\u001f\u007f-\u009f]|\p{Cf}/gu, '').trim();
  if (!base || base === '.' || base === '..') return 'archivo';
  if (base.length <= MAX_NAME) return base;
  const dot = base.lastIndexOf('.');
  const ext = dot > 0 && base.length - dot <= 10 ? base.slice(dot) : '';
  return base.slice(0, MAX_NAME - ext.length) + ext;
}

const EXTENSION: Record<AttachmentType, string[]> = {
  'image/png': ['.png'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/webp': ['.webp'],
  'application/pdf': ['.pdf'],
  'text/plain': ['.txt'],
};

/**
 * Nombre final del adjunto: saneado y con la extensión del tipo detectado. Un texto llamado `CV.bat` se guarda
 * como `CV.bat.txt`, para que al descargarlo nunca se abra como ejecutable o HTML.
 */
export function attachmentFileName(name: string, type: AttachmentType): string {
  const safe = safeFileName(name);
  const exts = EXTENSION[type];
  if (exts.some((e) => safe.toLowerCase().endsWith(e))) return safe;
  return safeFileName(`${safe.slice(0, MAX_NAME - exts[0]!.length)}${exts[0]}`);
}

/** Máximo de adjuntos por conversación (cuota contra el abuso de almacenamiento en el MVP). */
export const MAX_ATTACHMENTS_PER_CONVERSATION = 20;
