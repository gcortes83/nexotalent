/**
 * Alertas sonoras del chat (change add-recruiter-chat). Dos sonidos distintos, generados con Web Audio API
 * (sin archivos de audio):
 * - `notification`: alerta #Reclutador nueva (dos tonos ascendentes 660 → 990 Hz).
 * - `message`: mensaje nuevo sin leer (un tono corto de 520 Hz).
 */
export interface ChatSnapshot {
  unreadCount: number;
  /** Conversaciones con alerta #Reclutador sin atender. */
  alerts: string[];
}
export type ChatSound = 'notification' | 'message';

/** Qué sonido corresponde al pasar de `prev` a `next`. La primera carga (`prev` null) nunca suena. */
export function soundFor(prev: ChatSnapshot | null, next: ChatSnapshot): ChatSound | null {
  if (!prev) return null;
  const before = new Set(prev.alerts);
  if (next.alerts.some((id) => !before.has(id))) return 'notification';
  if (next.unreadCount > prev.unreadCount) return 'message';
  return null;
}

const TONES: Record<ChatSound, { freq: number; start: number; dur: number }[]> = {
  notification: [{ freq: 660, start: 0, dur: 0.16 }, { freq: 990, start: 0.18, dur: 0.24 }],
  message: [{ freq: 520, start: 0, dur: 0.12 }],
};

let ctx: AudioContext | null = null;

/** Reproduce el sonido; si el navegador no tiene Web Audio o bloquea el audio, no hace nada. */
export function playChatSound(kind: ChatSound): void {
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    ctx ??= new Ctor();
    void ctx.resume?.();
    const t0 = ctx.currentTime;
    for (const tone of TONES[kind]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === 'notification' ? 'triangle' : 'sine';
      osc.frequency.value = tone.freq;
      gain.gain.setValueAtTime(0.0001, t0 + tone.start);
      gain.gain.exponentialRampToValueAtTime(0.18, t0 + tone.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + tone.start + tone.dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t0 + tone.start);
      osc.stop(t0 + tone.start + tone.dur + 0.02);
    }
  } catch {
    // Audio no disponible: el contador visual sigue avisando.
  }
}

const MUTE_KEY = 'nexo.chatMuted';
export const isChatMuted = () => localStorage.getItem(MUTE_KEY) === '1';
export const setChatMuted = (muted: boolean) =>
  muted ? localStorage.setItem(MUTE_KEY, '1') : localStorage.removeItem(MUTE_KEY);
