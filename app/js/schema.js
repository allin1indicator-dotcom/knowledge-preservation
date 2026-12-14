// Data model constants and validators. Archive format version: bump on breaking change
// and add a migration in archive.js (migrate()).
export const SCHEMA_VERSION = 1;

export const KNOWLEDGE_TYPES = {
  fact: 'Fatto', experience: 'Esperienza', memory: 'Ricordo', event: 'Evento', person: 'Persona',
  place: 'Luogo', relationship: 'Relazione', skill: 'Competenza', procedure: 'Procedimento',
  lesson: 'Lezione', principle: 'Principio', opinion: 'Opinione', hypothesis: 'Ipotesi',
  belief: 'Convinzione', decision: 'Decisione', historical_observation: 'Osservazione storica',
  recommendation: 'Consiglio pratico', story: 'Racconto', open_question: 'Domanda aperta',
};

export const NATURES = {
  direct_statement: 'Detto dal narratore',
  ai_interpretation: 'Interpretazione AI',
  interviewer_note: 'Nota dell\'intervistatore',
};

export const REVIEW_STATES = {
  unreviewed: 'Da rivedere', confirmed: 'Confermato', corrected: 'Corretto',
  contested: 'Contestato', rejected: 'Rifiutato',
};

// Ordered from most to least restrictive.
export const VISIBILITY = ['private', 'family', 'organization', 'public'];
export const VISIBILITY_LABELS = { private: 'Privato', family: 'Famiglia', organization: 'Organizzazione', public: 'Pubblico' };

export const CONSENT_SCOPES = {
  record_audio: 'Registrare audio', record_video: 'Registrare video', transcribe: 'Trascrivere',
  ai_processing: 'Usare strumenti AI / fornitori esterni', share_family: 'Condividere con la famiglia',
  share_organization: 'Condividere con un\'organizzazione', share_public: 'Rendere pubblico',
};

// Which consent scope allows which visibility.
export const VISIBILITY_CONSENT = { private: null, family: 'share_family', organization: 'share_organization', public: 'share_public' };

export const CONFIDENCE = ['high', 'medium', 'low'];

export class ValidationError extends Error {}

const isStr = (v) => typeof v === 'string';

// Validate and normalize one knowledge item proposed by AI or user input.
// Returns a clean object or throws ValidationError.
export function normalizeKnowledgeInput(x, { segmentIds = null } = {}) {
  if (!x || typeof x !== 'object') throw new ValidationError('elemento non valido');
  const type = String(x.type || '').trim();
  if (!KNOWLEDGE_TYPES[type]) throw new ValidationError(`tipo sconosciuto: ${type}`);
  const statement = String(x.statement || '').trim();
  if (!statement) throw new ValidationError('statement vuoto');
  const arr = (v) => (Array.isArray(v) ? v : v ? [v] : []).map((s) => String(s).trim()).filter(Boolean);
  let segs = arr(x.segment_ids);
  if (segmentIds) segs = segs.filter((s) => segmentIds.has(s));
  const confidence = CONFIDENCE.includes(x.confidence) ? x.confidence : 'medium';
  return {
    type,
    title: String(x.title || statement.slice(0, 80)).trim(),
    statement,
    quote: isStr(x.quote) ? x.quote.trim() : '',
    people: arr(x.people),
    places: arr(x.places),
    period: isStr(x.period) ? x.period.trim() : '',
    tags: arr(x.tags).map((t) => t.toLowerCase()),
    confidence,
    segment_ids: segs,
  };
}
