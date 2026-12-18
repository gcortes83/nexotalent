/**
 * Asistente determinista del chat (sin LLM ni RAG): detecta la intención por palabras clave y responde con
 * los datos reales de la vacante, la postulación del candidato y un FAQ del proceso.
 *
 * Reglas éticas (AGENTS.md §5): nunca promete ni anticipa decisiones de contratación y nunca usa atributos
 * protegidos. El texto del candidato es dato no confiable: solo se usa para elegir la intención y jamás se
 * repite en la respuesta.
 */
import type { ApplicationStatus } from '../../applications/domain/status.js';
import type { Job } from '../../jobs/domain/job.js';
import { MAX_CHAT_TEXT, type ChatLang } from './chat.js';

export type BotIntent =
  | 'decision' | 'status' | 'salary' | 'modality' | 'skills' | 'positions'
  | 'interview' | 'process' | 'apply' | 'greeting' | 'thanks' | 'fallback';

export interface BotContext {
  lang: ChatLang;
  job: Job;
  application: { status: ApplicationStatus } | null;
}

/** Minúsculas, sin acentos ni signos: «¿Cuál es el SUELDO?» → «cual es el sueldo». */
const normalize = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}\s#]/gu, ' ').replace(/\s+/g, ' ').trim();

/** Prioridad fija: la primera intención que coincide gana. */
const INTENTS: [BotIntent, RegExp][] = [
  ['decision', /\b(contratar|contrataran|contratan|rechaz\w*|seleccionad\w*|me (van a )?(elegir|seleccionar|escoger)|quedare|hire me|be hired|get hired|get the job|will i get|reject\w*)\b/],
  ['status', /\b(mi (proceso|postulacion|solicitud|aplicacion|candidatura)|como va|en que va|estatus|status|my application)\b/],
  ['salary', /\b(sueldo|salario|salarial|pagan|paga|pago|compensacion|cuanto gan\w*|salary|pay|paid|compensation|wage)\b/],
  ['modality', /\b(remoto|remota|presencial|hibrido|hibrida|home office|oficina|modalidad|ubicacion|donde|ciudad|remote|onsite|on site|hybrid|location|where)\b/],
  ['skills', /\b(requisito\w*|skills?|habilidad\w*|conocimiento\w*|piden|stack|tecnologia\w*|experiencia|requirements?|experience)\b/],
  ['positions', /\b(cuantas (vacantes|plazas|posiciones)|posiciones|plazas|lugares disponibles|how many (positions|openings)|positions|openings)\b/],
  ['interview', /\b(entrevista\w*|interview\w*)\b/],
  ['process', /\b(etapa\w*|proceso|pasos|como funciona|seleccion|stages?|process|steps)\b/],
  ['apply', /\b(postulo|postular\w*|aplicar|aplico|apply|applying)\b/],
  ['greeting', /\b(hola|buenas|buenos dias|buenas tardes|hello|hi|hey)\b/],
  ['thanks', /\b(gracias|thank\w*|thx)\b/],
];

export function detectIntent(text: string): BotIntent {
  const t = normalize(text);
  for (const [intent, re] of INTENTS) if (re.test(t)) return intent;
  return 'fallback';
}

const money = (n: number) => `US$${n.toLocaleString('en-US')}`;

const STATUS_LABEL: Record<ChatLang, Record<ApplicationStatus, string>> = {
  es: {
    submitted: 'Postulado', in_review: 'En revisión', shortlisted: 'Preseleccionado', interview_scheduled: 'Entrevista agendada',
    interview_done: 'Entrevista realizada', offer: 'Oferta', hired: 'Contratado', rejected: 'No seleccionado', withdrawn: 'Retirado',
  },
  en: {
    submitted: 'Applied', in_review: 'In review', shortlisted: 'Shortlisted', interview_scheduled: 'Interview scheduled',
    interview_done: 'Interview done', offer: 'Offer', hired: 'Hired', rejected: 'Not selected', withdrawn: 'Withdrawn',
  },
};

const MODALITY: Record<ChatLang, Record<Job['modality'], string>> = {
  es: { remote: 'Remoto', hybrid: 'Híbrido', onsite: 'Presencial' },
  en: { remote: 'Remote', hybrid: 'Hybrid', onsite: 'On-site' },
};

const TAG: Record<ChatLang, string> = { es: '#Reclutador', en: '#Recruiter' };

function salary(job: Job, lang: ChatLang): string {
  const { salaryMin: min, salaryMax: max } = job;
  if (min == null && max == null) {
    return lang === 'es'
      ? `La vacante no publica salario. Escribe ${TAG.es} y una persona del equipo te dará el rango.`
      : `This job does not list a salary. Type ${TAG.en} and someone from the team will share the range.`;
  }
  const range = min != null && max != null ? `${money(min)} – ${money(max)}` : money((min ?? max)!);
  return lang === 'es'
    ? `El salario de «${job.title}» es de ${range} al mes (bruto mensual).`
    : `The salary for “${job.title}” is ${range} per month (gross).`;
}

function skills(job: Job, lang: ChatLang): string {
  const tech = job.skills.filter((s) => s.category !== 'Soft skills');
  if (!tech.length) return lang === 'es' ? 'La vacante no detalla skills técnicas.' : 'The job does not list technical skills.';
  const list = tech
    .map((s) => (lang === 'es'
      ? `${s.name} (nivel ${s.level}/5${s.mustHave ? ', obligatoria' : ''})`
      : `${s.name} (level ${s.level}/5${s.mustHave ? ', required' : ''})`))
    .join(', ');
  return lang === 'es'
    ? `Para «${job.title}» se piden: ${list}. Solo cuentan para tu match las skills que confirmes en tu perfil.`
    : `“${job.title}” asks for: ${list}. Only the skills you confirm in your profile count toward your match.`;
}

/** Respuesta del asistente, nunca más larga que un mensaje del chat. */
export function botReply(text: string, ctx: BotContext): { intent: BotIntent; text: string } {
  const r = reply(text, ctx);
  return r.text.length > MAX_CHAT_TEXT ? { ...r, text: `${r.text.slice(0, MAX_CHAT_TEXT - 1)}…` } : r;
}

function reply(text: string, ctx: BotContext): { intent: BotIntent; text: string } {
  const { lang, job, application } = ctx;
  const intent = detectIntent(text);
  const es = lang === 'es';
  const org = job.organizationName;
  switch (intent) {
    case 'decision':
      return { intent, text: es
        ? 'La decisión la toma siempre una persona del equipo de reclutamiento; el asistente no decide ni puede adelantar resultados. Tu match es orientativo. Si quieres hablar con alguien, escribe #Reclutador.'
        : 'The decision is always made by a person on the recruiting team; the assistant does not decide or predict outcomes. Your match is only a guide. To talk to someone, type #Recruiter.' };
    case 'status':
      if (!application) {
        return { intent, text: es
          ? `Aún no te has postulado a «${job.title}». Pulsa «Postular» en el detalle de la vacante para iniciar tu proceso.`
          : `You haven't applied to “${job.title}” yet. Click “Apply” on the job page to start your process.` };
      }
      return { intent, text: es
        ? `Tu postulación a «${job.title}» está en «${STATUS_LABEL.es[application.status]}». Puedes seguir cada paso en «Mis postulaciones».`
        : `Your application to “${job.title}” is “${STATUS_LABEL.en[application.status]}”. You can follow each step in “My applications”.` };
    case 'salary':
      return { intent, text: salary(job, lang) };
    case 'modality': {
      const place = [job.city, job.country].filter(Boolean).join(', ');
      return { intent, text: es
        ? `La modalidad es ${MODALITY.es[job.modality]} (${place}).`
        : `The work mode is ${MODALITY.en[job.modality]} (${place}).` };
    }
    case 'skills':
      return { intent, text: skills(job, lang) };
    case 'positions': {
      const available = Math.max(0, job.positionsTotal - job.positionsFilled);
      return { intent, text: es
        ? `Hay ${available} de ${job.positionsTotal} posiciones disponibles en «${job.title}».`
        : `There are ${available} of ${job.positionsTotal} positions available for “${job.title}”.` };
    }
    case 'interview':
      return { intent, text: es
        ? `Si avanzas a «Preseleccionado», el equipo de ${org} te contactará para agendar la entrevista y verás el paso en tu stepper. Para dudas puntuales, escribe #Reclutador.`
        : `If you move to “Shortlisted”, the ${org} team will contact you to schedule the interview and you'll see the step in your tracker. For specific questions, type #Recruiter.` };
    case 'process':
      return { intent, text: es
        ? 'Las etapas son: Postulado → En revisión → Preseleccionado → Entrevista → Oferta → Contratado. Cada cambio lo hace una persona y te avisamos en la app y por correo.'
        : 'The stages are: Applied → In review → Shortlisted → Interview → Offer → Hired. A person makes each change and we notify you in the app and by email.' };
    case 'apply':
      return { intent, text: es
        ? 'Confirma tus skills en «Mi perfil» y pulsa «Postular» en el detalle de la vacante. Verás tu avance en «Mis postulaciones».'
        : 'Confirm your skills in “My profile” and click “Apply” on the job page. You will see your progress in “My applications”.' };
    case 'greeting':
      return { intent, text: es
        ? `¡Hola! Puedo contarte del salario, la modalidad, los requisitos y tu proceso en «${job.title}». Escribe #Reclutador para hablar con una persona.`
        : `Hi! I can tell you about the salary, work mode, requirements and your process for “${job.title}”. Type #Recruiter to talk to a person.` };
    case 'thanks':
      return { intent, text: es ? '¡Con gusto! Si necesitas algo más, aquí estoy.' : "You're welcome! I'm here if you need anything else." };
    default:
      return { intent: 'fallback', text: es
        ? `No tengo esa información. Escribe #Reclutador y una persona del equipo de ${org} se pondrá en contacto contigo.`
        : `I don't have that information. Type #Recruiter and someone from the ${org} team will get in touch with you.` };
  }
}

export function welcomeMessage(ctx: BotContext): string {
  const { job, lang } = ctx;
  return lang === 'es'
    ? `¡Hola! Soy el asistente de NexoTalent para «${job.title}» en ${job.organizationName}. Pregúntame por el salario, la modalidad, los requisitos o tu proceso. Escribe #Reclutador si quieres hablar con una persona.`
    : `Hi! I'm the NexoTalent assistant for “${job.title}” at ${job.organizationName}. Ask me about the salary, work mode, requirements or your process. Type #Recruiter if you want to talk to a person.`;
}

export function escalationMessage(lang: ChatLang, organizationName: string): string {
  return lang === 'es'
    ? `Avisamos al equipo de reclutamiento (${organizationName}). Una persona continuará la conversación aquí; el asistente deja de responder.`
    : `We notified the recruiting team (${organizationName}). A person will continue the conversation here; the assistant stops replying.`;
}
