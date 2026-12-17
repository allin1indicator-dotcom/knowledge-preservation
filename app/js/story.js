// Faithful editing of reviewed answers into a chapter (decision 0008). Pure functions, no DOM, no storage.
// The AI only orders, joins and trims the narrator's own sentences; checkStory flags everything that looks invented or lost.
import { ValidationError } from './schema.js';
import { uid, nowIso } from './util.js';
import { unmangle } from './prompts.js';
import { currentVersions, applyReview } from './cleanup.js';

const words = (t) => (String(t || '').toLowerCase().match(/\p{L}+/gu) || []);
const count = (arr, f) => arr.filter(f).length;
const NEG = new Set(['non', 'mai', 'nessuno', 'nessuna', 'nessun', 'niente', 'nulla']);

// Source units of one person: one unit per reviewed paragraph «[R1-s1, R1-s2] text» of each current correction.
// code = S<session number><first segment code>, e.g. S2R3-s1. areaOf(question_id) gives the chapter of the answer.
export function buildStoryUnits({ sessions = [], recordings = [], transcripts = [], areaOf = () => 'other' }) {
  const units = [];
  for (const s of [...sessions].sort((a, b) => (a.number || 0) - (b.number || 0))) {
    const recs = recordings.filter((r) => r.session_id === s.id);
    for (const v of currentVersions(s.cleanups || [])) {
      const text = applyReview(v).text.split(/\n\s*\nCORREZIONI /)[0];
      for (const para of text.split(/\n\s*\n|\n/)) {
        const m = para.match(/^\s*\[([^\]]+)\]\s*(.+)$/s);
        if (!m) continue;
        const codes = m[1].split(',').map((c) => c.trim()).filter(Boolean);
        const first = codes[0]?.match(/^R(\d+)-(.+)$/);
        if (!first) continue;
        const rec = recs.find((r) => r.part === Number(first[1]));
        const t = rec && transcripts.find((x) => x.recording_id === rec.id);
        units.push({
          code: `S${s.number}${codes[0]}`, text: m[2].trim(), area: areaOf(rec?.question_id) || 'other',
          session_id: s.id, transcript_id: t?.id || null,
          segment_ids: codes.map((c) => c.replace(/^R\d+-/, '')),
        });
      }
    }
  }
  return units;
}

// Answer format: lines «§ [codes] text», «ESCLUSO [code] reason», last line «FINE». Tolerant of a code block and of chat mangling.
export function parseStoryAnswer(raw) {
  let body = unmangle(String(raw || '').replace(/\r/g, ''));
  const fenced = body.match(/^[ \t]*```[^\n]*\n([\s\S]*?)^[ \t]*```/m);
  if (fenced && /§/.test(fenced[1])) body = fenced[1];
  const paragraphs = []; const omitted = []; let finished = false;
  for (const line of body.split('\n')) {
    const l = line.trim();
    if (/^FINE\b/i.test(l)) { finished = true; break; }
    let m = l.match(/^§\s*\[([^\]]+)\]\s*(.+)$/);
    if (m) { paragraphs.push({ codes: m[1].split(/[,\s]+/).map((c) => c.trim()).filter(Boolean), text: m[2].trim() }); continue; }
    m = l.match(/^ESCLUSO\s*\[([^\]]+)\]\s*(.*)$/i);
    if (m) for (const code of m[1].split(/[,\s]+/).filter(Boolean)) omitted.push({ code, reason: m[2].trim() });
  }
  if (!paragraphs.length) throw new ValidationError('non trovo paragrafi: ogni riga deve iniziare con § [codici]');
  if (!finished) throw new ValidationError('risposta troncata: manca la riga FINE. Chiedi all\'assistente di continuare e incolla tutto');
  return { paragraphs, omitted };
}

// Flags per paragraph + silent omissions. Flags are warnings for the human reviewer, never a silent fix.
export function checkStory(parsed, units, knownNames = []) {
  const byCode = new Map(units.map((u) => [u.code, u]));
  const known = new Set(knownNames.flatMap((n) => words(n)));
  const paragraphs = parsed.paragraphs.map((p) => {
    const flags = [];
    const src = p.codes.map((c) => byCode.get(c)).filter(Boolean);
    if (!src.length) return { ...p, flags: ['no_source'] };
    const srcText = src.map((u) => u.text).join(' ');
    const srcWords = new Set(words(srcText)); const txtWords = words(p.text);
    const srcNums = new Set(srcText.match(/\d+/g) || []);
    if ((p.text.match(/\d+/g) || []).some((n) => !srcNums.has(n))) flags.push('number');
    const tokens = p.text.replace(/\[\?\]/g, ' ').split(/([.!?]\s+|\n)/);
    let sentStart = true; const names = [];
    for (const part of tokens) {
      if (/^[.!?]\s+$|^\n$/.test(part)) { sentStart = true; continue; }
      for (const w of part.match(/[\p{L}']+/gu) || []) {
        if (!sentStart && /^\p{Lu}/u.test(w) && w.length > 1) names.push(w.toLowerCase().replace(/'.*$/, ''));
        sentStart = false;
      }
    }
    if (names.some((n) => n && !srcWords.has(n) && !known.has(n))) flags.push('name');
    const content = txtWords.filter((w) => w.length >= 4);
    if (content.length && count(content, (w) => !srcWords.has(w)) / content.length > 0.15) flags.push('novelty');
    if ((srcText.match(/\[\?\]/g) || []).length > (p.text.match(/\[\?\]/g) || []).length) flags.push('lost_doubt');
    if (count(words(srcText), (w) => NEG.has(w)) !== count(txtWords, (w) => NEG.has(w))) flags.push('negation');
    const sw = words(srcText).length;
    if (sw >= 8 && (txtWords.length / sw < 0.5 || txtWords.length / sw > 1.1)) flags.push('length');
    return { ...p, flags };
  });
  const used = new Set([...paragraphs.flatMap((p) => p.codes), ...parsed.omitted.map((o) => o.code)]);
  const silent = units.filter((u) => !used.has(u.code)).map((u) => u.code);
  return { paragraphs, omitted: parsed.omitted, silent };
}

export const FLAG_LABELS = {
  no_source: 'Nessuna fonte valida', number: 'Numero o anno non presente nelle fonti', name: 'Nome non presente nelle fonti',
  novelty: 'Troppe parole nuove: possibile aggiunta', lost_doubt: 'Un dubbio [?] è sparito', negation: 'Cambiano le negazioni (non, mai, nessuno)',
  length: 'Lunghezza molto diversa dalle fonti',
};

// Stored story version (append-only). nature is always ai_interpretation: the narrator's words stay in the transcripts.
export function newStory({ person_id, chapter, title = '', units, checked, supersedes = null, version = 1, by = 'utente' }) {
  const byCode = new Map(units.map((u) => [u.code, u]));
  return {
    id: uid('st_'), person_id, chapter, title, version, supersedes, created_at: nowIso(), nature: 'ai_interpretation',
    origin: { by: 'ai-answer-pasted', pasted_by: by }, basis: { unit_codes: units.map((u) => u.code) }, visibility: 'private',
    paragraphs: checked.paragraphs.map((p) => ({
      id: uid('p_'), text: p.text, flags: p.flags, review: { status: 'unreviewed' }, correction: '', history: [],
      sources: p.codes.map((c) => byCode.get(c)).filter(Boolean).flatMap((u) => u.segment_ids.map((segment_id) => ({ session_id: u.session_id, transcript_id: u.transcript_id, segment_id }))),
    })),
    omitted: checked.omitted, silent_omissions: checked.silent,
  };
}

// Latest version of each chapter of one person.
export function currentStories(stories = [], person_id) {
  const last = new Map();
  for (const s of stories.filter((x) => x.person_id === person_id).sort((a, b) => a.version - b.version)) last.set(s.chapter, s);
  return [...last.values()];
}
// The text that goes in the book: the narrator's/user's correction wins over the AI text.
export const storyParagraphText = (p) => (p.correction || p.text);
