// Parses the answer of an external AI to the "cleanup" prompt: corrected text, doubts table, names to verify.
// Tolerant on purpose: accepts a code block, markdown headings, a markdown table or «a → b → c» lines.
import { ValidationError } from './schema.js';
import { uid, nowIso } from './util.js';

export const CLEANUP_STATES = { open: 'Da rivedere', confirmed: 'Confermato', to_fix: 'Corretto da te', ask_narrator: 'Da chiedere al narratore' };

const SECTION = [['text', /^testo\s+corretto/i], ['doubts', /^dubbi/i], ['names', /^(nomi|luoghi)/i]];
const headingOf = (line) => {
  const t = line.trim();
  if (!t || t.length > 70 || t.startsWith('[') || t.startsWith('|')) return null;
  const bare = t.replace(/^[#>*=\s-]+/, '').replace(/^\d+[).]\s*/, '').replace(/^[*=\s]+/, '');
  for (const [k, re] of SECTION) if (re.test(bare)) return k;
  return null;
};

// Splits on commas that are not inside round brackets.
const splitOutside = (s) => {
  const out = []; let depth = 0; let cur = '';
  for (const ch of s) {
    if (ch === '(') depth++; if (ch === ')') depth = Math.max(0, depth - 1);
    if ((ch === ',' || ch === ';') && !depth) { out.push(cur); cur = ''; } else cur += ch;
  }
  out.push(cur);
  return out;
};
const clean = (s) => String(s || '').replace(/^[\s*_`«"'-]+|[\s*_`»"'.]+$/g, '').trim();

export function parseCleanupAnswer(raw) {
  let body = String(raw || '').replace(/\r/g, '');
  // If the AI wrapped the answer in a code block, only the block counts (anything before/after is chatter).
  const fenced = [...body.matchAll(/^[ \t]*```[^\n]*\n([\s\S]*?)^[ \t]*```/gm)].map((m) => m[1]).find((b) => /testo\s+corretto/i.test(b));
  if (fenced) body = fenced;
  const lines = body.split('\n').filter((l) => !/^\s*```/.test(l));
  const sec = { text: [], doubts: [], names: [] };
  let cur = null;
  for (const l of lines) {
    const h = headingOf(l);
    if (h) { cur = h; continue; }
    if (cur) sec[cur].push(l);
  }
  const text = sec.text.join('\n').trim();
  if (!text) throw new ValidationError('non trovo la sezione «Testo corretto»: incolla la risposta dell\'AI intera');
  const doubts = [];
  for (const l of sec.doubts) {
    const t = l.trim().replace(/^[-*•]\s+/, '');
    if (!t || /^\|?[\s|:-]+\|?$/.test(t)) continue;
    const cells = (t.includes('|') ? t.replace(/^\||\|$/g, '').split('|') : t.split(/\s*(?:→|->)\s*/)).map(clean);
    if (cells.length < 2 || /^(bozza|parola)$/i.test(cells[0])) continue;
    doubts.push({ id: uid('d_'), draft: cells[0], hypothesis: cells[1], why: cells.slice(2).join(' · '), status: 'open', note: '', history: [] });
  }
  const names = [];
  for (const l of sec.names) {
    const t = l.trim().replace(/^[-*•]\s+/, '');
    if (!t || /^[\s|:-]+$/.test(t)) continue;
    for (const part of splitOutside(t)) { const n = clean(part); if (n) names.push({ id: uid('n_'), name: n, status: 'open', note: '', history: [] }); }
  }
  return { text, doubts, names };
}

// recording_ids: the answers (recordings) this correction covers. Missing = the whole session (versions made before answers were corrected one batch at a time).
export const newCleanupVersion = (parsed, { by = 'utente', supersedes = null, recording_ids = null } = {}) => ({
  id: uid('cl_'), created_at: nowIso(), nature: 'ai_interpretation', origin: { by: 'ai-answer-pasted', pasted_by: by }, supersedes, ...(recording_ids ? { recording_ids } : {}), ...parsed,
});

// The versions that together make the corrected text of a session: for each answer the LATEST version that covers it.
// An older version stays stored (append-only) but is no longer current once every answer it covered has a newer one.
export function currentVersions(cleanups = []) {
  const later = new Set(); const out = []; let whole = false;
  for (const v of [...cleanups].reverse()) {
    if (whole) continue; // a later whole-session version replaces everything before it
    if (!v.recording_ids) { out.push(v); whole = true; continue; }
    if (v.recording_ids.some((id) => !later.has(id))) out.push(v);
    v.recording_ids.forEach((id) => later.add(id));
  }
  return out.reverse();
}
// Recording ids covered by the current versions; 'all' when a whole-session version is current.
export function coveredRecordingIds(cleanups = []) {
  const cur = currentVersions(cleanups);
  if (cur.some((v) => !v.recording_ids)) return 'all';
  return new Set(cur.flatMap((v) => v.recording_ids));
}
// Transcribed answers that still wait for their correction (probes excluded, as in the prompt).
export function uncorrectedRecordings({ recs = [], trs = [], cleanups = [] }) {
  const covered = coveredRecordingIds(cleanups);
  if (covered === 'all') return [];
  return recs.filter((r) => !r.ai_excluded && !r.audio_missing && trs.some((t) => t.recording_id === r.id) && !covered.has(r.id));
}

// Names and spellings the user confirmed or corrected, from the latest AI version of each session. Computed on demand, never stored in the profile.
export function collectKnownNames(sessions) {
  const out = new Map();
  for (const v of sessions.flatMap((s) => currentVersions(s.cleanups || []))) {
    for (const d of v.doubts) if (d.status === 'to_fix' && d.correction) out.set(d.correction.toLowerCase(), { right: d.correction, heard: d.draft });
    for (const n of v.names) {
      if (n.status === 'to_fix' && n.correction) out.set(n.correction.toLowerCase(), { right: n.correction, heard: n.name });
      else if (n.status === 'confirmed' && !out.has(n.name.toLowerCase())) out.set(n.name.toLowerCase(), { right: n.name, heard: '' });
    }
  }
  return [...out.values()];
}

const esc = (t) => String(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// The text sent to the second AI round: the saved AI version with the user's review applied to THIS copy only (the stored ai_interpretation never changes).
// to_fix doubt: «ipotesi [?]» → the user's word; confirmed doubt: drop the [?]; corrected name: replaced in the text. Anything not found goes to a tail list.
export function applyReview(v) {
  let text = v.text; let applied = 0; const tail = [];
  for (const d of v.doubts) {
    const re = new RegExp(`${esc(d.hypothesis)}\\s*\\[\\?\\]`, 'g');
    if (d.status === 'to_fix' && d.correction) { if (re.test(text)) { text = text.replace(re, d.correction); applied++; } else tail.push(`${d.draft} → ${d.correction}`); }
    else if (d.status === 'confirmed') text = text.replace(re, d.hypothesis);
  }
  for (const n of v.names) {
    if (n.status !== 'to_fix' || !n.correction) continue;
    const base = n.name.replace(/\s*\(.*$/, '');
    const re = new RegExp(esc(base), 'g');
    if (re.test(text)) { text = text.replace(re, n.correction); applied++; } else tail.push(`${base} → ${n.correction}`);
  }
  if (tail.length) text += `\n\nCORREZIONI (sentito → giusto)\n${tail.map((x) => `- ${x}`).join('\n')}`;
  return { text, applied, tail };
}

// Paragraph text by segment code: «[R1-s1, R1-s2] testo» → R1-s1 and R1-s2 both map to «testo».
export function paragraphIndex(text) {
  const map = new Map();
  for (const para of String(text).split(/\n\s*\n|\n/)) {
    const m = para.match(/^\s*\[([^\]]+)\]\s*(.*)$/s);
    if (m) for (const code of m[1].split(',').map((c) => c.trim()).filter(Boolean)) map.set(code, m[2].trim());
  }
  return map;
}

// Reviewed text of the whole session: the current versions in order, each with the user's review applied to this copy only.
export function reviewedSessionText(cleanups = []) {
  const parts = currentVersions(cleanups).map((v) => applyReview(v));
  return { text: parts.map((r) => r.text).join('\n\n'), applied: parts.reduce((n, r) => n + r.applied, 0) };
}
