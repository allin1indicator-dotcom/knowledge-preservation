// Interview preparation: personalized question plans and rule-based follow-ups.
// Pure functions: no DOM, no storage. Works offline, no AI required.
import { AREAS, FOLLOW_UPS, HISTORICAL_EVENTS, allQuestions } from './data/question-bank.js';

// Recommended order of sessions (kit/03-sequenza-sessioni.md mirrors this).
export const SESSION_SEQUENCE = [
  { n: 1, title: 'Conoscersi e radici', areas: ['origins', 'childhood'] },
  { n: 2, title: 'Infanzia e scuola', areas: ['childhood', 'school'] },
  { n: 3, title: 'Giovinezza e luoghi', areas: ['youth', 'places'] },
  { n: 4, title: 'Il lavoro', areas: ['work'] },
  { n: 5, title: 'Saperi pratici', areas: ['skills'] },
  { n: 6, title: 'Amore e famiglia', areas: ['love'] },
  { n: 7, title: 'La storia vissuta', areas: ['history', 'community'] },
  { n: 8, title: 'Scelte e momenti difficili', areas: ['decisions', 'hardship'] },
  { n: 9, title: 'Valori e realizzazioni', areas: ['beliefs', 'achievements'] },
  { n: 10, title: 'Eredità', areas: ['legacy'] },
];

const list = (v) => (Array.isArray(v) ? v : String(v || '').split(/[,;\n]/)).map((s) => s.trim()).filter(Boolean);

export function profileFlags(p = {}) {
  const flags = new Set();
  if (p.spouse_name || p.has_partner) flags.add('partner');
  if (p.has_children) flags.add('children');
  if (p.has_grandchildren) flags.add('grandchildren');
  if (p.military) flags.add('military');
  if (p.emigrated) flags.add('emigrated');
  if (p.business) flags.add('business');
  return flags;
}

export function eventsLived(p = {}) {
  const by = Number(p.birth_year);
  if (!by) return [];
  const country = (p.country || 'IT').toUpperCase();
  return HISTORICAL_EVENTS.filter((e) => (e.country === '*' || e.country === country) && e.to >= by + 6);
}

// Expand one question template into 0..n concrete questions.
export function expand(question, p = {}) {
  const values = {
    birthplace: list(p.birthplace).slice(0, 1),
    profession: list(p.professions),
    skill: list(p.skills),
    place: list(p.places),
    event: eventsLived(p).map((e) => e.label),
    spouse: p.spouse_name ? [p.spouse_name] : ['la persona con cui ha condiviso la vita'],
  };
  const keys = [...question.text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
  if (!keys.length) return [{ ...question, template_id: question.id }];
  const key = keys[0];
  const vals = values[key] || [];
  return vals.map((v, i) => ({
    ...question,
    id: vals.length > 1 ? `${question.id}#${i + 1}` : question.id,
    template_id: question.id,
    text: question.text.replaceAll(`{${key}}`, v),
  }));
}

// Build a personalized plan: sessions -> areas -> concrete questions.
// opts.avoidAreas: area ids the person asked not to discuss.
// opts.perArea: max questions per area per session (default 8).
export function buildPlan(p = {}, opts = {}) {
  const flags = profileFlags(p);
  const avoid = new Set([...(opts.avoidAreas || []), ...list(p.avoid_areas)]);
  const perArea = opts.perArea || 8;
  const used = new Set();
  const areaById = Object.fromEntries(AREAS.map((a) => [a.id, a]));
  const sessions = SESSION_SEQUENCE.map((s) => {
    const areas = s.areas.filter((id) => !avoid.has(id)).map((id) => {
      const area = areaById[id];
      const qs = area.questions
        .filter((x) => !x.if || x.if.every((f) => flags.has(f)))
        .flatMap((x) => expand({ ...x, area: id, sensitive: x.sensitive || area.sensitive || false }, p))
        .filter((x) => !used.has(x.id))
        .slice(0, perArea);
      qs.forEach((x) => used.add(x.id));
      return { id, title: area.title, goal: area.goal, sensitive: !!area.sensitive, questions: qs };
    }).filter((a) => a.questions.length);
    return { ...s, areas };
  }).filter((s) => s.areas.length);
  const closing = areaById.closing.questions.map((x) => ({ ...x, area: 'closing' }));
  return { generated_at: new Date().toISOString(), sessions, closing };
}

// ---------- Follow-up suggestions (heuristic, Italian) ----------

const STOP_CAPS = new Set(['Io', 'Lui', 'Lei', 'Noi', 'Voi', 'Loro', 'Poi', 'Allora', 'Quando', 'Ma', 'E', 'Si', 'Sì', 'No', 'Il', 'La', 'Lo', 'Le', 'Gli', 'I', 'Un', 'Una', 'Mio', 'Mia', 'Dio', 'Natale', 'Pasqua', 'Che', 'Non', 'Era', 'Ero', 'Eravamo', 'Dopo', 'Prima', 'Però', 'Perché', 'Quindi', 'Comunque', 'Insomma', 'Ecco', 'Beh', 'Mah', 'Ah', 'Oh', 'Sa', 'Guardi', 'Senta', 'Signor', 'Signora', 'Don', 'Zio', 'Zia', 'Nonno', 'Nonna']);
const PLACE_PREP = /\b(?:a|in|da|di|verso|per)\s+([A-ZÀ-Ý][\wà-ÿ']+(?:\s+[A-ZÀ-Ý][\wà-ÿ']+)?)/g;
const KIN = /\b([Mm]io|[Mm]ia|[Ss]uo|[Ss]ua)\s+(padre|madre|nonno|nonna|zio|zia|fratello|sorella|cugino|cugina|moglie|marito|figlio|figlia|suocero|suocera|padrino|madrina|maestro|maestra|capo|padrone)\b(?:\s+([A-ZÀ-Ý][a-zà-ÿ']+))?/g;
const YEAR = /\b(1[89]\d\d|20[0-4]\d)\b|\b(?:negli\s+)?anni\s+(venti|trenta|quaranta|cinquanta|sessanta|settanta|ottanta|novanta)\b/gi;
const PROCEDURE = /\b(si faceva|si prendeva|si metteva|bisognava|dovevi|si usava|si lasciava|si mescolava|si tagliava|si cuoceva|prima si|poi si|il trucco|il segreto)\b/i;
const DECISION = /\b(decisi|ho deciso|abbiamo deciso|scelsi|ho scelto|preferii|rinunciai|accettai|partii|lasciai)\b/i;
const EMOTION = /\b(paura|felice|felicità|triste|tristezza|piansi|piangere|rabbia|vergogna|orgoglio|fiero|contento|dolore|nostalgia|spavento|commosso)\b/i;
const VAGUE = /\b(una volta|a quei tempi|allora era|era diverso|così così|si faceva così|eccetera|cose del genere|e così via|non so)\b/i;
const LESSON = /\b(ho imparato|ho capito|la vita ti insegna|mi ha insegnato|bisogna sempre|mai fidarsi|il segreto è)\b/i;

const fill = (arr, x) => arr.map((t) => t.replaceAll('{x}', x));

export function detectCues(text = '') {
  const cues = { people: new Set(), places: new Set(), times: new Set(), procedure: false, decision: false, emotion: false, vague: false, lesson: false };
  const placeWords = new Set();
  const POSS = { mio: 'suo', mia: 'sua', suo: 'suo', sua: 'sua' };
  for (const m of text.matchAll(KIN)) {
    cues.people.add(`${POSS[m[1].toLowerCase()]} ${m[2].toLowerCase()}${m[3] ? ' ' + m[3] : ''}`);
    if (m[3]) placeWords.add(m[3]);
  }
  for (const m of text.matchAll(PLACE_PREP)) {
    const w = m[1].trim();
    if (!STOP_CAPS.has(w.split(' ')[0])) { cues.places.add(w); placeWords.add(w.split(' ')[0]); }
  }
  // Capitalized words not at sentence start and not places -> likely names.
  for (const sentence of text.split(/[.!?\n]+/)) {
    for (const raw of sentence.trim().split(/\s+/).slice(1)) {
      const w = raw.replace(/[^\wà-ÿÀ-Ý']/g, '');
      if (/^[A-ZÀ-Ý][a-zà-ÿ']{2,}$/.test(w) && !STOP_CAPS.has(w) && !placeWords.has(w)) cues.people.add(w);
    }
  }
  for (const m of text.matchAll(YEAR)) cues.times.add(m[0]);
  cues.procedure = PROCEDURE.test(text);
  cues.decision = DECISION.test(text);
  cues.emotion = EMOTION.test(text);
  cues.vague = VAGUE.test(text);
  cues.lesson = LESSON.test(text);
  return cues;
}

// Returns [{text, why}] ordered by usefulness, max `limit`.
export function suggestFollowUps(text = '', limit = 8) {
  const c = detectCues(text);
  const out = [];
  const add = (texts, why) => texts.forEach((t) => out.push({ text: t, why }));
  if (c.procedure) add(FOLLOW_UPS.procedure.slice(0, 2), 'descrive un procedimento: chiedi i passi');
  [...c.people].slice(0, 2).forEach((x) => add(fill(FOLLOW_UPS.person, x).slice(0, 2), `nomina una persona: ${x}`));
  [...c.places].slice(0, 2).forEach((x) => add(fill(FOLLOW_UPS.place, x).slice(0, 1), `nomina un luogo: ${x}`));
  [...c.times].slice(0, 1).forEach((x) => add(fill(FOLLOW_UPS.time, x).slice(0, 1), `riferimento di tempo: ${x}`));
  if (c.decision) add(FOLLOW_UPS.decision, 'racconta una scelta');
  if (c.emotion) add(FOLLOW_UPS.emotion.slice(0, 1), 'esprime un\'emozione');
  if (c.lesson) add(FOLLOW_UPS.lesson.slice(1), 'enuncia una lezione');
  if (c.vague) add(FOLLOW_UPS.vague, 'risposta generica: chiedi un esempio');
  if (c.procedure) add(FOLLOW_UPS.procedure.slice(2), 'procedimento: segnali di riuscita e maestro');
  if (!out.length) add(FOLLOW_UPS.generic, 'nessun appiglio specifico');
  const seen = new Set();
  return out.filter((x) => !seen.has(x.text) && seen.add(x.text)).slice(0, limit);
}

export { AREAS, allQuestions };
