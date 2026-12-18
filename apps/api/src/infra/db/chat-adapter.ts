/** Adaptador PostgreSQL del chat (esquema `chat`, migración 0005). Change add-recruiter-chat. */
import type postgres from 'postgres';
import type { ChatMessage, Conversation } from '../../modules/chat/domain/chat.js';
import type { ChatAttachmentFile, ChatRepo } from '../../ports.js';

type Row = Record<string, any>;

const mapConversation = (r: Row): Conversation => ({
  id: r.id,
  jobId: r.job_id,
  organizationId: r.organization_id,
  candidateId: r.candidate_id,
  candidateUserId: r.candidate_user_id,
  jobTitle: r.job_title,
  organizationName: r.organization_name,
  candidateName: r.candidate_name,
  status: r.status,
  recruiterAlertAt: r.recruiter_alert_at,
  candidateReadAt: r.candidate_read_at,
  recruiterReadAt: r.recruiter_read_at,
  lastMessageAt: r.last_message_at,
  lastMessagePreview: r.last_message_preview,
  lastSender: r.last_sender,
  unreadForCandidate: Number(r.unread_for_candidate),
  unreadForRecruiter: Number(r.unread_for_recruiter),
  createdAt: r.created_at,
});

const mapMessage = (r: Row): ChatMessage => ({
  id: r.id,
  conversationId: r.conversation_id,
  sender: r.sender,
  senderUserId: r.sender_user_id,
  kind: r.kind,
  text: r.text,
  attachment: r.attachment ?? null,
  contact: r.contact ?? null,
  createdAt: r.created_at,
});

const mapAttachment = (r: Row): ChatAttachmentFile => ({
  id: r.id,
  conversationId: r.conversation_id,
  fileName: r.file_name,
  contentType: r.content_type,
  kind: r.kind,
  sizeBytes: Number(r.size_bytes),
  data: Buffer.from(r.data),
  createdAt: r.created_at,
});

export function createChatRepo(sql: postgres.Sql): ChatRepo {
  return {
    getConversation: async (id) => (await sql`SELECT * FROM chat.conversation WHERE id = ${id}`).map(mapConversation)[0] ?? null,
    findConversation: async (jobId, candidateId) =>
      (await sql`SELECT * FROM chat.conversation WHERE job_id = ${jobId} AND candidate_id = ${candidateId}`).map(mapConversation)[0] ?? null,
    createConversation: async (c) => {
      const res = await sql`INSERT INTO chat.conversation (id, job_id, organization_id, candidate_id, candidate_user_id, job_title,
          organization_name, candidate_name, status, created_at)
        VALUES (${c.id}, ${c.jobId}, ${c.organizationId}, ${c.candidateId}, ${c.candidateUserId}, ${c.jobTitle},
          ${c.organizationName}, ${c.candidateName}, ${c.status}, ${c.createdAt})
        ON CONFLICT (job_id, candidate_id) DO NOTHING`;
      return res.count > 0;
    },
    listByCandidateUser: async (userId) =>
      (await sql`SELECT * FROM chat.conversation WHERE candidate_user_id = ${userId}
        ORDER BY last_message_at DESC NULLS LAST LIMIT 100`).map(mapConversation),
    listByOrganization: async (orgId) =>
      (await sql`SELECT * FROM chat.conversation WHERE organization_id = ${orgId}
        ORDER BY last_message_at DESC NULLS LAST LIMIT 100`).map(mapConversation),
    appendMessage: async (m, fx, file) => {
      await sql.begin(async (tx) => {
        if (file) {
          await tx`INSERT INTO chat.attachment (id, conversation_id, file_name, content_type, kind, size_bytes, data, created_at)
            VALUES (${file.id}, ${file.conversationId}, ${file.fileName}, ${file.contentType}, ${file.kind}, ${file.sizeBytes},
              ${file.data}, ${file.createdAt})`;
        }
        await tx`INSERT INTO chat.message (id, conversation_id, sender, sender_user_id, kind, text, attachment, contact, created_at)
          VALUES (${m.id}, ${m.conversationId}, ${m.sender}, ${m.senderUserId}, ${m.kind}, ${m.text},
            ${m.attachment ? tx.json(m.attachment as never) : null}, ${m.contact ? tx.json(m.contact as never) : null}, ${m.createdAt})`;
        // Contadores con incremento atómico: candidato y reclutador pueden escribir a la vez.
        await tx`UPDATE chat.conversation SET
            last_message_at = GREATEST(COALESCE(last_message_at, ${m.createdAt}), ${m.createdAt}),
            last_message_preview = CASE WHEN last_message_at IS NULL OR last_message_at <= ${m.createdAt} THEN ${fx.preview} ELSE last_message_preview END,
            last_sender = CASE WHEN last_message_at IS NULL OR last_message_at <= ${m.createdAt} THEN ${m.sender} ELSE last_sender END,
            unread_for_candidate = unread_for_candidate + ${fx.unreadForCandidate ? 1 : 0},
            unread_for_recruiter = unread_for_recruiter + ${fx.unreadForRecruiter ? 1 : 0},
            status = CASE WHEN ${fx.escalate} THEN 'escalated' ELSE status END,
            recruiter_alert_at = COALESCE(${fx.recruiterAlertAt}, recruiter_alert_at)
          WHERE id = ${m.conversationId}`;
      });
    },
    listMessages: async (conversationId, limit = 200) =>
      (await sql`SELECT * FROM (
          SELECT * FROM chat.message WHERE conversation_id = ${conversationId} ORDER BY created_at DESC, id DESC LIMIT ${limit}
        ) last ORDER BY created_at, id`).map(mapMessage),
    markRead: async (conversationId, side, at) => {
      // El contador se recalcula con los mensajes posteriores a `at` (misma regla que unreadSidesFor en el dominio).
      if (side === 'candidate') {
        await sql`UPDATE chat.conversation SET
            candidate_read_at = GREATEST(COALESCE(candidate_read_at, ${at}), ${at}),
            unread_for_candidate = (SELECT count(*) FROM chat.message m WHERE m.conversation_id = ${conversationId}
              AND m.created_at > ${at} AND (m.sender IN ('recruiter', 'bot') OR (m.sender = 'system' AND m.kind <> 'escalation')))
          WHERE id = ${conversationId}`;
      } else {
        await sql`UPDATE chat.conversation SET
            recruiter_read_at = GREATEST(COALESCE(recruiter_read_at, ${at}), ${at}),
            unread_for_recruiter = (SELECT count(*) FROM chat.message m WHERE m.conversation_id = ${conversationId}
              AND m.created_at > ${at} AND (m.sender = 'candidate' OR m.kind = 'escalation'))
          WHERE id = ${conversationId}`;
      }
    },
    countAttachments: async (conversationId) =>
      Number((await sql`SELECT count(*)::int AS n FROM chat.attachment WHERE conversation_id = ${conversationId}`)[0]?.n ?? 0),
    getAttachment: async (id) => (await sql`SELECT * FROM chat.attachment WHERE id = ${id}`).map(mapAttachment)[0] ?? null,
  };
}
