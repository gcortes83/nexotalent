-- Change add-recruiter-chat · expand-only: esquema nuevo, no toca tablas existentes.
-- Chat candidato ↔ reclutador por vacante, con asistente determinista y escalamiento con #Reclutador.
CREATE SCHEMA IF NOT EXISTS chat;

CREATE TABLE chat.conversation (
  id                    text PRIMARY KEY,
  job_id                text NOT NULL REFERENCES jobs.job(id),
  organization_id       text NOT NULL REFERENCES identity.organization(id),
  candidate_id          text NOT NULL REFERENCES candidates.candidate(id),
  candidate_user_id     text NOT NULL REFERENCES identity."user"(id),
  job_title             text NOT NULL CHECK (length(job_title) <= 200),
  organization_name     text NOT NULL CHECK (length(organization_name) <= 200),
  candidate_name        text NOT NULL CHECK (length(candidate_name) <= 200),
  status                text NOT NULL DEFAULT 'bot' CHECK (status IN ('bot','escalated')),
  recruiter_alert_at    timestamptz,
  candidate_read_at     timestamptz,
  recruiter_read_at     timestamptz,
  last_message_at       timestamptz,
  last_message_preview  text CHECK (length(last_message_preview) <= 200),
  last_sender           text CHECK (last_sender IN ('candidate','bot','recruiter','system')),
  unread_for_candidate  integer NOT NULL DEFAULT 0 CHECK (unread_for_candidate >= 0),
  unread_for_recruiter  integer NOT NULL DEFAULT 0 CHECK (unread_for_recruiter >= 0),
  created_at            timestamptz NOT NULL DEFAULT now(),
  UNIQUE (job_id, candidate_id)
);
CREATE INDEX conversation_org_idx ON chat.conversation (organization_id, last_message_at DESC);
CREATE INDEX conversation_candidate_idx ON chat.conversation (candidate_user_id, last_message_at DESC);
-- Alertas #Reclutador pendientes por organización.
CREATE INDEX conversation_alert_idx ON chat.conversation (organization_id)
  WHERE recruiter_alert_at IS NOT NULL;

CREATE TABLE chat.attachment (
  id               text PRIMARY KEY,
  conversation_id  text NOT NULL REFERENCES chat.conversation(id),
  file_name        text NOT NULL CHECK (length(file_name) BETWEEN 1 AND 120),
  content_type     text NOT NULL CHECK (content_type IN ('image/png','image/jpeg','image/webp','application/pdf','text/plain')),
  kind             text NOT NULL CHECK (kind IN ('image','document')),
  size_bytes       integer NOT NULL CHECK (size_bytes BETWEEN 1 AND 5242880),
  data             bytea NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX attachment_conversation_idx ON chat.attachment (conversation_id);

CREATE TABLE chat.message (
  id               text PRIMARY KEY,
  conversation_id  text NOT NULL REFERENCES chat.conversation(id),
  sender           text NOT NULL CHECK (sender IN ('candidate','bot','recruiter','system')),
  sender_user_id   text REFERENCES identity."user"(id),
  kind             text NOT NULL CHECK (kind IN ('text','attachment','contact','escalation')),
  text             text CHECK (length(text) <= 2000),
  attachment       jsonb,
  contact          jsonb,
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX message_conversation_idx ON chat.message (conversation_id, created_at, id);
