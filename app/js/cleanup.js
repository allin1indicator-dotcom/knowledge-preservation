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

export const newCleanupVersion = (parsed, { by = 'utente', supersedes = null } = {}) => ({
  id: uid('cl_'), created_at: nowIso(), nature: 'ai_interpretation', origin: { by: 'ai-answer-pasted', pasted_by: by }, supersedes, ...parsed,
});

// Names and spellings the user confirmed or corrected, from the latest AI version of each session. Computed on demand, never stored in the profile.
export function collectKnownNames(sessions) {
  const out = new Map();
  for (const s of sessions) {
    const v = (s.cleanups || []).at(-1);
    if (!v) continue;
    for (const d of v.doubts) if (d.status === 'to_fix' && d.correction) out.set(d.correction.toLowerCase(), { right: d.correction, heard: d.draft });
    for (const n of v.names) {
      if (n.status === 'to_fix' && n.correction) out.set(n.correction.toLowerCase(), { right: n.correction, heard: n.name });
      else if (n.status === 'confirmed' && !out.has(n.name.toLowerCase())) out.set(n.name.toLowerCase(), { right: n.name, heard: '' });
    }
  }
  return [...out.values()];
}
