/**
 * Casos de uso del chat candidato ↔ reclutador (change add-recruiter-chat).
 *
 * Aislamiento: una conversación solo la ven el candidato dueño y los reclutadores de la organización de la
 * vacante; para cualquier otra persona no existe (404, sin revelar que existe).
 */
import type { User } from '../../identity/domain/user.js';
import type { ChatAttachmentFile, Deps } from '../../../ports.js';
import { ForbiddenError, NotFoundError, ValidationError } from '../../../shared/errors.js';
import { newId } from '../../../shared/ids.js';
import { attachmentFileName, classifyAttachment, MAX_ATTACHMENTS_PER_CONVERSATION } from '../domain/attachment.js';
import { botReply, escalationMessage, welcomeMessage } from '../domain/chat-bot.js';
import {
  effectsOf,
  mentionsRecruiter,
  needsRecruiter,
  nextMessageTime,
  sideOf,
  type ChatContact,
  type ChatLang,
  type ChatMessage,
  type ChatSide,
  type Conversation,
} from '../domain/chat.js';

export type SendInput = { kind: 'text'; text: string; lang?: ChatLang } | { kind: 'contact'; contact: ChatContact };

export const toConversationView = (c: Conversation, side: ChatSide) => ({
  id: c.id,
  jobId: c.jobId,
  jobTitle: c.jobTitle,
  organizationName: c.organizationName,
  candidateName: c.candidateName,
  status: c.status,
  needsRecruiter: needsRecruiter(c),
  unreadCount: side === 'candidate' ? c.unreadForCandidate : c.unreadForRecruiter,
  lastMessageAt: c.lastMessageAt?.toISOString() ?? null,
  lastMessagePreview: c.lastMessagePreview,
  lastSender: c.lastSender,
});

export const toMessageView = (m: ChatMessage) => ({
  id: m.id,
  conversationId: m.conversationId,
  sender: m.sender,
  kind: m.kind,
  text: m.text,
  attachment: m.attachment,
  contact: m.contact,
  createdAt: m.createdAt.toISOString(),
});

function sideFor(user: User): ChatSide {
  const side = sideOf(user.role);
  if (!side) throw new ForbiddenError();
  return side;
}

const canAccess = (user: User, c: Conversation) =>
  user.role === 'candidate' ? c.candidateUserId === user.id : !!user.organizationId && c.organizationId === user.organizationId;

async function accessibleConversation(deps: Deps, user: User, id: string): Promise<Conversation> {
  const c = await deps.chat.getConversation(id);
  if (!c || !canAccess(user, c)) throw new NotFoundError('Conversación');
  return c;
}

/** Agrega mensajes en orden, cada uno con una hora estrictamente posterior al anterior. */
async function append(deps: Deps, c: Conversation, drafts: Omit<ChatMessage, 'id' | 'createdAt' | 'conversationId'>[], file?: Omit<ChatAttachmentFile, 'createdAt'>) {
  const out: ChatMessage[] = [];
  let last = c.lastMessageAt;
  for (const [i, d] of drafts.entries()) {
    const createdAt = nextMessageTime(deps.clock.now(), last);
    last = createdAt;
    const m: ChatMessage = { ...d, id: newId('msg', createdAt.getTime()), conversationId: c.id, createdAt };
    await deps.chat.appendMessage(m, effectsOf(m), i === 0 && file ? { ...file, createdAt } : undefined);
    out.push(m);
  }
  return out;
}

export async function openConversation(deps: Deps, user: User, jobId: string, lang: ChatLang = 'es') {
  if (user.role !== 'candidate') throw new ForbiddenError('Solo los candidatos abren conversaciones');
  const [job, candidate] = await Promise.all([deps.jobs.get(jobId), deps.candidates.getByUserId(user.id)]);
  if (!job || !candidate) throw new NotFoundError('Vacante');
  const application = await deps.applications.findByJobAndCandidate(job.id, candidate.id);
  // Solo vacantes publicadas, o aquellas a las que el candidato ya se postuló (p. ej. cerradas después).
  if (job.status !== 'published' && !application) throw new NotFoundError('Vacante');

  const existing = await deps.chat.findConversation(job.id, candidate.id);
  if (existing) return { created: false, conversation: toConversationView(existing, 'candidate') };

  const now = deps.clock.now();
  const conv: Conversation = {
    id: newId('cnv', now.getTime()),
    jobId: job.id,
    organizationId: job.organizationId,
    candidateId: candidate.id,
    candidateUserId: user.id,
    jobTitle: job.title.slice(0, 200),
    organizationName: job.organizationName.slice(0, 200),
    candidateName: candidate.fullName.slice(0, 200),
    status: 'bot',
    recruiterAlertAt: null,
    candidateReadAt: null,
    recruiterReadAt: null,
    lastMessageAt: null,
    lastMessagePreview: null,
    lastSender: null,
    unreadForCandidate: 0,
    unreadForRecruiter: 0,
    createdAt: now,
  };
  if (!(await deps.chat.createConversation(conv))) {
    // Otra petición la creó al mismo tiempo: se reutiliza.
    const raced = await deps.chat.findConversation(job.id, candidate.id);
    if (!raced) throw new NotFoundError('Conversación');
    return { created: false, conversation: toConversationView(raced, 'candidate') };
  }
  await append(deps, conv, [{
    sender: 'bot', senderUserId: null, kind: 'text', attachment: null, contact: null,
    text: welcomeMessage({ lang, job, application: application ? { status: application.status } : null }),
  }]);
  const saved = (await deps.chat.getConversation(conv.id))!;
  return { created: true, conversation: toConversationView(saved, 'candidate') };
}

export async function listConversations(deps: Deps, user: User) {
  const side = sideFor(user);
  const list = side === 'candidate'
    ? await deps.chat.listByCandidateUser(user.id)
    : user.organizationId ? await deps.chat.listByOrganization(user.organizationId) : [];
  const items = list.map((c) => toConversationView(c, side));
  return {
    items,
    unreadCount: items.reduce((n, c) => n + c.unreadCount, 0),
    needsRecruiterCount: side === 'recruiter' ? items.filter((c) => c.needsRecruiter).length : 0,
  };
}

/** Devuelve los mensajes y marca como leído el lado de quien consulta (hasta el último mensaje). */
export async function listMessages(deps: Deps, user: User, conversationId: string) {
  const side = sideFor(user);
  const c = await accessibleConversation(deps, user, conversationId);
  const items = await deps.chat.listMessages(c.id);
  // Leído solo hasta el último mensaje devuelto: lo que llegue mientras tanto sigue sin leer (y su alerta, viva).
  await deps.chat.markRead(c.id, side, items.at(-1)?.createdAt ?? c.createdAt);
  const fresh = (await deps.chat.getConversation(c.id))!;
  return { conversation: toConversationView(fresh, side), items: items.map(toMessageView) };
}

export async function sendMessage(deps: Deps, user: User, conversationId: string, input: SendInput) {
  const side = sideFor(user);
  const c = await accessibleConversation(deps, user, conversationId);
  const base = { sender: side, senderUserId: user.id, attachment: null } as const;

  if (input.kind === 'contact') {
    const msgs = await append(deps, c, [{ ...base, kind: 'contact', text: null, contact: input.contact }]);
    return { items: msgs.map(toMessageView) };
  }

  const lang = input.lang ?? 'es';
  const drafts: Omit<ChatMessage, 'id' | 'createdAt' | 'conversationId'>[] = [{ ...base, kind: 'text', text: input.text, contact: null }];
  if (side === 'candidate' && mentionsRecruiter(input.text)) {
    // Escalamiento: alerta a los reclutadores; desde aquí atiende una persona. Repetir #Reclutador con una alerta
    // aún sin atender no genera otra (evita inundar a la organización de alertas y sonidos).
    if (!needsRecruiter(c)) drafts.push({ sender: 'system', senderUserId: null, kind: 'escalation', attachment: null, contact: null,
      text: escalationMessage(lang, c.organizationName) });
  } else if (side === 'candidate' && c.status === 'bot') {
    const job = await deps.jobs.get(c.jobId);
    if (job) {
      const application = await deps.applications.findByJobAndCandidate(c.jobId, c.candidateId);
      const reply = botReply(input.text, { lang, job, application: application ? { status: application.status } : null });
      drafts.push({ sender: 'bot', senderUserId: null, kind: 'text', attachment: null, contact: null, text: reply.text });
    }
  }
  const msgs = await append(deps, c, drafts);
  return { items: msgs.map(toMessageView) };
}

export async function sendAttachment(deps: Deps, user: User, conversationId: string, data: Buffer, contentType: string, fileName: string) {
  const side = sideFor(user);
  const c = await accessibleConversation(deps, user, conversationId);
  const { contentType: type, kind } = classifyAttachment(data, contentType);
  if ((await deps.chat.countAttachments(c.id)) >= MAX_ATTACHMENTS_PER_CONVERSATION) {
    throw new ValidationError(`La conversación alcanzó el máximo de ${MAX_ATTACHMENTS_PER_CONVERSATION} adjuntos`);
  }
  const id = newId('att', deps.clock.now().getTime());
  const meta = { id, fileName: attachmentFileName(fileName, type), contentType: type, kind, sizeBytes: data.length };
  const msgs = await append(
    deps, c,
    [{ sender: side, senderUserId: user.id, kind: 'attachment', text: null, contact: null, attachment: meta }],
    { ...meta, conversationId: c.id, data },
  );
  return { items: msgs.map(toMessageView) };
}

export async function getAttachment(deps: Deps, user: User, attachmentId: string) {
  sideFor(user);
  const file = await deps.chat.getAttachment(attachmentId);
  if (!file) throw new NotFoundError('Adjunto');
  const c = await deps.chat.getConversation(file.conversationId);
  if (!c || !canAccess(user, c)) throw new NotFoundError('Adjunto');
  return file;
}
