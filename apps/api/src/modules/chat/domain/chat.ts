/**
 * Chat candidato ↔ reclutador por vacante (change add-recruiter-chat). Dominio puro: sin I/O.
 */
export const MAX_CHAT_TEXT = 2000;
export const PREVIEW_LENGTH = 80;

export type ChatLang = 'es' | 'en';
export type ChatSender = 'candidate' | 'bot' | 'recruiter' | 'system';
export type ChatMessageKind = 'text' | 'attachment' | 'contact' | 'escalation';
/** `escalated`: atiende una persona; el asistente deja de responder. */
export type ConversationStatus = 'bot' | 'escalated';

export interface ChatContact {
  name: string;
  email: string;
  phone: string | null;
}

export interface ChatAttachmentMeta {
  id: string;
  fileName: string;
  contentType: string;
  kind: 'image' | 'document';
  sizeBytes: number;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  sender: ChatSender;
  /** Usuario que escribió (null para el asistente y los avisos del sistema). */
  senderUserId: string | null;
  kind: ChatMessageKind;
  text: string | null;
  attachment: ChatAttachmentMeta | null;
  contact: ChatContact | null;
  createdAt: Date;
}

export interface Conversation {
  id: string;
  jobId: string;
  organizationId: string;
  candidateId: string;
  candidateUserId: string;
  jobTitle: string;
  organizationName: string;
  candidateName: string;
  status: ConversationStatus;
  /** Última mención de #Reclutador por el candidato. */
  recruiterAlertAt: Date | null;
  candidateReadAt: Date | null;
  recruiterReadAt: Date | null;
  lastMessageAt: Date | null;
  lastMessagePreview: string | null;
  lastSender: ChatSender | null;
  unreadForCandidate: number;
  unreadForRecruiter: number;
  createdAt: Date;
}

/** #Reclutador / #Reclutadora / #Recruiter, sin distinguir mayúsculas y como palabra completa. */
const RECRUITER_TAG = /#(?:reclutador(?:a|es|as)?|recruiter)(?![\p{L}\p{N}_])/iu;

export const mentionsRecruiter = (text: string): boolean => RECRUITER_TAG.test(text);

/** Hay una alerta #Reclutador que ningún reclutador ha leído todavía. */
export function needsRecruiter(c: Pick<Conversation, 'recruiterAlertAt' | 'recruiterReadAt'>): boolean {
  if (!c.recruiterAlertAt) return false;
  return !c.recruiterReadAt || c.recruiterReadAt.getTime() < c.recruiterAlertAt.getTime();
}

/** Texto corto para la lista de conversaciones. */
export function previewOf(m: Pick<ChatMessage, 'kind' | 'text' | 'attachment' | 'contact'>): string | null {
  if (m.kind === 'attachment' && m.attachment) return `📎 ${m.attachment.fileName}`;
  if (m.kind === 'contact' && m.contact) return `👤 ${m.contact.name}`;
  const text = (m.text ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return null;
  return text.length > PREVIEW_LENGTH ? `${text.slice(0, PREVIEW_LENGTH - 1)}…` : text;
}

/**
 * Lado que debe leer un mensaje: lo que escribe el candidato (y el aviso de escalamiento) es para el
 * reclutador; lo que escriben el reclutador, el asistente o el sistema es para el candidato.
 */
export function unreadSidesFor(sender: ChatSender, kind: ChatMessageKind): { candidate: boolean; recruiter: boolean } {
  if (sender === 'candidate') return { candidate: false, recruiter: true };
  if (sender === 'recruiter') return { candidate: true, recruiter: false };
  if (kind === 'escalation') return { candidate: false, recruiter: true };
  return { candidate: true, recruiter: false };
}

/** Lado de la conversación desde el que se consulta. */
export type ChatSide = 'candidate' | 'recruiter';

/** Efectos de un mensaje nuevo sobre la conversación (el repositorio los aplica de forma atómica). */
export interface MessageEffects {
  preview: string | null;
  unreadForCandidate: boolean;
  unreadForRecruiter: boolean;
  /** Pasa la conversación a `escalated` (el asistente deja de responder). */
  escalate: boolean;
  /** Nueva alerta #Reclutador (o null si este mensaje no la genera). */
  recruiterAlertAt: Date | null;
}

/** El mensaje cuenta como «sin leer» para ese lado. */
export const isUnreadFor = (side: ChatSide, m: Pick<ChatMessage, 'sender' | 'kind'>): boolean =>
  unreadSidesFor(m.sender, m.kind)[side];

export function effectsOf(m: ChatMessage): MessageEffects {
  const sides = unreadSidesFor(m.sender, m.kind);
  return {
    preview: previewOf(m),
    unreadForCandidate: sides.candidate,
    unreadForRecruiter: sides.recruiter,
    escalate: m.kind === 'escalation' || m.sender === 'recruiter',
    recruiterAlertAt: m.kind === 'escalation' ? m.createdAt : null,
  };
}

/**
 * Hora del siguiente mensaje: nunca anterior ni igual al último, para que el orden cronológico sea estable
 * aunque la pregunta y la respuesta del asistente se creen en el mismo milisegundo.
 */
export function nextMessageTime(now: Date, lastMessageAt: Date | null): Date {
  if (!lastMessageAt || now.getTime() > lastMessageAt.getTime()) return now;
  return new Date(lastMessageAt.getTime() + 1);
}

export const sideOf = (role: string): ChatSide | null =>
  role === 'candidate' ? 'candidate' : role === 'recruiter' || role === 'employer_admin' ? 'recruiter' : null;
