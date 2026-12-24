import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { api, problemMessage } from '../api/client';
import type { ChatConversation, ChatMessage } from '../api/types';
import { useSession } from '../auth/session';
import { useI18n } from '../i18n';
import { isChatMuted, playChatSound, setChatMuted, soundFor, type ChatSnapshot } from './chat-sounds';

const MAX_FILE = 5 * 1024 * 1024;
const TEASER_KEY = 'nexo.chatTeaserDismissed';
const ACCEPT = 'image/png,image/jpeg,image/webp,application/pdf,text/plain,.txt';

/** Evento global para abrir el chat de una vacante (lo dispara «Preguntar sobre esta vacante»). */
export const OPEN_CHAT_EVENT = 'nexo:open-chat';
export const openChatFor = (jobId: string) => window.dispatchEvent(new CustomEvent(OPEN_CHAT_EVENT, { detail: { jobId } }));

const ChatIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" strokeLinejoin="round" />
  </svg>
);

/**
 * Chat candidato ↔ reclutador (change add-recruiter-chat; mock en docs/chat/). Botón flotante abajo a la
 * derecha con contador de no leídos, burbuja de bienvenida, lista de conversaciones y conversación con la
 * marca de agua «#Reclutador». Polling cada `intervalMs` (WebSocket en v2) y sonidos distintos para la
 * alerta #Reclutador y para los mensajes nuevos.
 */
export function ChatWidget({ intervalMs = 4000 }: { intervalMs?: number }) {
  const { user } = useSession();
  if (!user || user.role === 'platform_admin') return null;
  // `key` reinicia el estado (panel, conversación activa, último sonido) al cambiar de sesión.
  return <ChatWidgetSession key={user.id} intervalMs={intervalMs} />;
}

function ChatWidgetSession({ intervalMs }: { intervalMs: number }) {
  const { user } = useSession();
  const { t, lang } = useI18n();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [muted, setMuted] = useState(isChatMuted);
  const [teaser, setTeaser] = useState(() => localStorage.getItem(TEASER_KEY) !== '1');
  const [openError, setOpenError] = useState<string | null>(null);
  const prev = useRef<ChatSnapshot | null>(null);

  const list = useQuery({
    queryKey: ['chat', 'list', user?.id],
    queryFn: api.chatConversations,
    enabled: !!user,
    refetchInterval: intervalMs,
    refetchIntervalInBackground: false,
  });

  // Sonido según el cambio entre dos consultas: alerta #Reclutador nueva o mensajes nuevos sin leer.
  useEffect(() => {
    if (!list.data) return;
    const next: ChatSnapshot = {
      unreadCount: list.data.unreadCount,
      alerts: list.data.items.filter((c) => c.needsRecruiter).map((c) => c.id),
    };
    const sound = soundFor(prev.current, next);
    prev.current = next;
    if (sound && !muted) playChatSound(sound);
  }, [list.data, muted]);

  // «Preguntar sobre esta vacante»: abre (o reutiliza) la conversación y la muestra.
  useEffect(() => {
    const onOpen = (e: Event) => {
      const jobId = (e as CustomEvent<{ jobId?: string }>).detail?.jobId;
      setOpen(true);
      setTeaser(false);
      setOpenError(null);
      if (!jobId) return;
      api.openChat(jobId, lang)
        .then(({ conversation }) => {
          setActiveId(conversation.id);
          void qc.invalidateQueries({ queryKey: ['chat', 'list'] });
        })
        .catch((err: unknown) => setOpenError(problemMessage(err)));
    };
    window.addEventListener(OPEN_CHAT_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_CHAT_EVENT, onOpen);
  }, [lang, qc]);

  if (!user || user.role === 'platform_admin') return null;

  const isCandidate = user.role === 'candidate';
  const unread = list.data?.unreadCount ?? 0;
  const alerts = list.data?.needsRecruiterCount ?? 0;
  const badge = isCandidate ? unread : Math.max(unread, alerts);

  const dismissTeaser = () => {
    localStorage.setItem(TEASER_KEY, '1');
    setTeaser(false);
  };
  const toggleMute = () => {
    setChatMuted(!muted);
    setMuted(!muted);
  };

  return (
    <>
      {isCandidate && teaser && !open && (
        <div className="chat-teaser" role="note">
          <ChatIcon className="chat-teaser__icon" />
          <p>{t.chat.teaser}</p>
          <button type="button" className="chat-icon-btn" aria-label={t.chat.closeTeaser} onClick={dismissTeaser}>×</button>
        </div>
      )}

      {open && (
        <section className="chat-panel" role="dialog" aria-label={t.chat.title}>
          <header className="chat-panel__header">
            {activeId ? (
              <button type="button" className="chat-icon-btn" aria-label={t.chat.back} onClick={() => setActiveId(null)}>←</button>
            ) : <ChatIcon className="chat-launcher__icon" />}
            <h2>{t.chat.title}</h2>
            <span className="row" style={{ gap: '.15rem' }}>
              <button type="button" className="chat-icon-btn" aria-label={muted ? t.chat.unmute : t.chat.mute} onClick={toggleMute}>
                {muted ? '🔕' : '🔔'}
              </button>
              <button type="button" className="chat-icon-btn" aria-label={t.chat.close} onClick={() => setOpen(false)}>×</button>
            </span>
          </header>
          {openError && !activeId && <p className="chat-error" role="alert">{openError}</p>}
          {activeId ? (
            <ConversationView id={activeId} intervalMs={intervalMs} />
          ) : (
            <ConversationList items={list.data?.items ?? []} isCandidate={isCandidate} onPick={setActiveId} />
          )}
        </section>
      )}

      <button
        type="button"
        className="chat-launcher"
        aria-label={`${open ? t.chat.close : t.chat.open}${badge > 0 ? ` · ${t.chat.unread(badge)}` : ''}`}
        aria-expanded={open}
        onClick={() => {
          setOpen((o) => !o);
          setTeaser(false);
        }}
      >
        <ChatIcon className="chat-launcher__icon" />
        {badge > 0 && (
          <span className={`chat-badge${alerts > 0 && !isCandidate ? ' chat-badge--alert' : ''}`} aria-hidden="true">
            {badge > 99 ? '99+' : badge}
          </span>
        )}
      </button>
    </>
  );
}

function ConversationList({ items, isCandidate, onPick }: { items: ChatConversation[]; isCandidate: boolean; onPick: (id: string) => void }) {
  const { t } = useI18n();
  if (!items.length) return <p className="chat-empty">{isCandidate ? t.chat.emptyCandidate : t.chat.emptyRecruiter}</p>;
  return (
    <ul className="chat-list" aria-label={t.chat.conversations}>
      {items.map((c) => (
        <li key={c.id}>
          <button type="button" className={c.needsRecruiter && !isCandidate ? 'chat-list__alert' : undefined} onClick={() => onPick(c.id)}>
            <span className="chat-list__title">
              <span>{isCandidate ? `${c.jobTitle} · ${c.organizationName}` : `${c.candidateName} · ${c.jobTitle}`}</span>
              {c.unreadCount > 0 && <span className="chat-list__count">{c.unreadCount}</span>}
            </span>
            {!isCandidate && c.needsRecruiter && <span className="chat-list__preview">{t.chat.needsRecruiter}</span>}
            {c.lastMessagePreview && <span className="chat-list__preview">{c.lastMessagePreview}</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}

function ConversationView({ id, intervalMs }: { id: string; intervalMs: number }) {
  const { user } = useSession();
  const { t, lang } = useI18n();
  const qc = useQueryClient();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [contactOpen, setContactOpen] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);
  const mySide = user?.role === 'candidate' ? 'candidate' : 'recruiter';

  const messages = useQuery({
    queryKey: ['chat', 'messages', id],
    queryFn: () => api.chatMessages(id),
    refetchInterval: intervalMs,
    refetchIntervalInBackground: false,
  });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['chat', 'messages', id] });
    void qc.invalidateQueries({ queryKey: ['chat', 'list'] });
  };
  const onError = (e: unknown) => setError(problemMessage(e) || t.chat.sendError);

  const sendText = useMutation({
    mutationFn: (body: string) => api.sendChatText(id, body, lang),
    onSuccess: () => { setText(''); setError(null); refresh(); },
    onError,
  });
  const sendFile = useMutation({
    mutationFn: (file: File) => api.sendChatAttachment(id, file),
    onSuccess: () => { setError(null); refresh(); },
    onError,
  });

  const items = messages.data?.items ?? [];
  useEffect(() => {
    const el = logRef.current;
    if (el && typeof el.scrollTo === 'function') el.scrollTo({ top: el.scrollHeight });
  }, [items.length]);

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    const body = text.trim();
    if (body && !sendText.isPending) sendText.mutate(body);
  };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };

  const conv = messages.data?.conversation;
  return (
    <>
      {conv && (
        <p className="chat-hint">
          <strong>{mySide === 'candidate' ? `${conv.jobTitle} · ${conv.organizationName}` : `${conv.candidateName} · ${conv.jobTitle}`}</strong>
          {conv.status === 'escalated' && <> · {t.chat.escalated}</>}
        </p>
      )}
      <div className="chat-body">
        {/* Marca de agua fija detrás del log: recuerda que #Reclutador escala a una persona. */}
        <span className="chat-watermark" aria-hidden="true">{t.chat.watermark}</span>
        <div className="chat-log" role="log" aria-label={t.chat.messages} aria-live="polite" ref={logRef}>
          {messages.isLoading && <p className="chat-empty">{t.chat.loading}</p>}
          {messages.isError && <p className="chat-error" role="alert">{problemMessage(messages.error)}</p>}
          {items.map((m) => <MessageBubble key={m.id} m={m} mine={m.sender === mySide} candidateName={conv?.candidateName} />)}
        </div>
      </div>
      {error && <p className="chat-error" role="alert">{error}</p>}
      {contactOpen && (
        <ContactForm
          id={id}
          onDone={() => { setContactOpen(false); refresh(); }}
          onCancel={() => setContactOpen(false)}
        />
      )}
      <p className="chat-hint">{mySide === 'candidate' ? t.chat.hint : t.chat.hintRecruiter}</p>
      <form className="chat-composer" onSubmit={submit}>
        <label className="chat-icon-btn chat-file-label" title={t.chat.attach}>
          📎
          <input
            className="chat-file"
            type="file"
            accept={ACCEPT}
            aria-label={t.chat.attach}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file) return;
              if (file.size > MAX_FILE) return setError(t.chat.fileTooBig);
              sendFile.mutate(file);
            }}
          />
        </label>
        <button type="button" className="chat-icon-btn" aria-label={t.chat.shareContact} title={t.chat.shareContact} onClick={() => setContactOpen((o) => !o)}>
          👤
        </button>
        <textarea
          aria-label={t.chat.inputLabel}
          placeholder={mySide === 'candidate' ? t.chat.placeholder : t.chat.placeholderRecruiter}
          rows={1}
          maxLength={2000}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKey}
        />
        <button type="submit" className="btn btn--primary chat-send" aria-label={t.chat.send} title={t.chat.send} disabled={!text.trim() || sendText.isPending}>➤</button>
      </form>
    </>
  );
}

function ContactForm({ id, onDone, onCancel }: { id: string; onDone: () => void; onCancel: () => void }) {
  const { user } = useSession();
  const { t } = useI18n();
  const [name, setName] = useState(user?.fullName ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const send = useMutation({
    mutationFn: () => api.sendChatContact(id, { name: name.trim(), email: email.trim(), phone: phone.trim() || null }),
    onSuccess: onDone,
    onError: (e) => setError(problemMessage(e)),
  });
  return (
    <form className="chat-contact-form" onSubmit={(e) => { e.preventDefault(); send.mutate(); }}>
      <label>{t.chat.contactName}<input required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label>{t.chat.contactEmail}<input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label>{t.chat.contactPhone}<input type="tel" maxLength={30} value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
      {error && <p className="chat-error" role="alert">{error}</p>}
      <span className="row">
        <button type="submit" className="btn btn--primary" disabled={send.isPending}>{t.chat.contactSend}</button>
        <button type="button" className="btn" onClick={onCancel}>{t.chat.contactCancel}</button>
      </span>
    </form>
  );
}

function MessageBubble({ m, mine, candidateName }: { m: ChatMessage; mine: boolean; candidateName?: string }) {
  const { t } = useI18n();
  const who = mine ? t.chat.sender.me : m.sender === 'candidate' && candidateName ? candidateName : t.chat.sender[m.sender];
  const cls = mine ? 'chat-msg chat-msg--mine' : m.sender === 'bot' ? 'chat-msg chat-msg--bot' : m.sender === 'system' ? 'chat-msg chat-msg--system' : 'chat-msg';
  const time = new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return (
    <div className={cls}>
      <span className="chat-msg__meta">{who} · {time}</span>
      {m.text && <p>{m.text}</p>}
      {m.contact && (
        <div className="chat-contact">
          <strong>👤 {t.chat.contactCard}</strong>
          <span>{m.contact.name}</span>
          <a href={`mailto:${m.contact.email}`}>{m.contact.email}</a>
          {m.contact.phone && <a href={`tel:${m.contact.phone.replace(/[^\d+]/g, '')}`}>{m.contact.phone}</a>}
        </div>
      )}
      {m.attachment && <AttachmentView att={m.attachment} />}
    </div>
  );
}

/** Los adjuntos se descargan con el token (las etiquetas <img> no envían Authorization). */
function AttachmentView({ att }: { att: NonNullable<ChatMessage['attachment']> }) {
  const { t } = useI18n();
  const blob = useQuery({
    queryKey: ['chat', 'attachment', att.id],
    queryFn: () => api.chatAttachmentBlob(att.id),
    enabled: att.kind === 'image',
    staleTime: Infinity,
  });
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob.data || typeof URL.createObjectURL !== 'function') return;
    const u = URL.createObjectURL(blob.data);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob.data]);

  const download = async () => {
    const data = await api.chatAttachmentBlob(att.id);
    const u = URL.createObjectURL(data);
    const a = document.createElement('a');
    a.href = u;
    a.download = att.fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(u), 1000);
  };
  const size = att.sizeBytes >= 1024 * 1024 ? `${(att.sizeBytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(att.sizeBytes / 1024))} KB`;
  return (
    <div>
      {att.kind === 'image' && url && <img src={url} alt={att.fileName} />}
      <button type="button" className="btn btn--ghost" onClick={() => void download().catch(() => undefined)}>
        📎 {att.fileName} ({size}) · {t.chat.download}
      </button>
    </div>
  );
}
