// Family book: reviewed knowledge of one person grouped into thematic chapters. Pure functions (no DOM).
// Nothing is rewritten: the narrator's literal quote is the main text, the reviewed summary sits below it.
export const CHAPTERS = [
  { id: 'life', title: 'Ricordi ed esperienze', types: ['memory', 'experience', 'event', 'story'] },
  { id: 'people', title: 'Persone, luoghi e famiglia', types: ['person', 'place', 'relationship'] },
  { id: 'skills', title: 'Saperi e mestieri', types: ['skill', 'procedure'] },
  { id: 'ideas', title: 'Idee, valori e lezioni', types: ['opinion', 'belief', 'hypothesis', 'principle', 'lesson', 'decision', 'recommendation'] },
  { id: 'facts', title: 'Fatti e osservazioni', types: ['fact', 'historical_observation'] },
];
import { currentStories, storyParagraphText } from './story.js';
const SHARED = ['family', 'organization', 'public'];

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// audience 'private' = every reviewed item; 'family' = only items marked visible to family or wider.
export function buildBook({ person, knowledge, sessions, stories = [], audience = 'private' }) {
  const ses = Object.fromEntries(sessions.map((s) => [s.id, s]));
  const ok = knowledge.filter((k) => k.person_id === person.id && ['confirmed', 'corrected'].includes(k.review.status)
    && (audience === 'private' || SHARED.includes(k.visibility)));
  const order = (a, b) => (ses[a.session_id]?.date || '').localeCompare(ses[b.session_id]?.date || '') || (ses[a.session_id]?.number || 0) - (ses[b.session_id]?.number || 0) || (a.time_start ?? 0) - (b.time_start ?? 0);
  const chapters = CHAPTERS.map((c) => ({ ...c, items: ok.filter((k) => c.types.includes(k.type)).sort(order).map((k) => ({ k, session: ses[k.session_id] })) })).filter((c) => c.items.length);
  const openQuestions = knowledge.filter((k) => k.person_id === person.id && k.type === 'open_question' && ['confirmed', 'corrected'].includes(k.review.status)).map((k) => k.title);
  // Edited chapters (decision 0008): latest version per chapter; the family copy needs a shared story whose paragraphs were all reviewed.
  const narrative = currentStories(stories, person.id)
    .filter((st) => audience === 'private' || (SHARED.includes(st.visibility) && st.paragraphs.every((p) => p.review.status !== 'unreviewed')))
    .map((st) => ({ id: st.id, title: st.title || st.chapter, paragraphs: st.paragraphs.map((p) => ({ text: storyParagraphText(p), reviewed: p.review.status !== 'unreviewed', flagged: p.flags.length > 0 })) }));
  return { person, audience, chapters, narrative, openQuestions, count: ok.length };
}

export function bookBody(book, { play = false } = {}) {
  const p = book.person;
  const sub = [p.birth_year && `nato/a nel ${p.birth_year}`, p.birthplace && `a ${p.birthplace}`].filter(Boolean).join(' ');
  const item = ({ k, session }) => `<section class="bk-item">
    <h3>${esc(k.title)}</h3>
    ${k.quote ? `<blockquote>«${esc(k.quote)}»</blockquote>${k.quote_basis === 'reviewed_text' ? '<p class="bk-basis">Citazione dal testo rivisto (con le correzioni del narratore o della famiglia).</p>' : ''}<p class="bk-sum">${esc(k.statement)}</p>` : `<p>${esc(k.statement)}</p>`}
    <p class="bk-src">Sessione ${session?.number ?? '?'}, ${esc(session?.date || '')}${k.places.length ? ` · ${esc(k.places.join(', '))}` : ''}${k.period ? ` · ${esc(k.period)}` : ''}${play && k.recording_id && k.time_start != null ? ` <button data-act="play" data-rec="${esc(k.recording_id)}" data-t="${k.time_start}">▶ Ascolta</button>` : ''}</p></section>`;
  return `<header class="bk-head"><h1>${esc(p.name)}</h1>${sub ? `<p class="bk-sub">${esc(sub)}</p>` : ''}
    <p class="bk-note">Le parole tra virgolette sono quelle del narratore. I capitoli raccontati sono montati con l'aiuto di un'intelligenza artificiale usando solo le sue frasi, e riletti da una persona. I riassunti sono stati preparati con l'aiuto di un'intelligenza artificiale e riletti da una persona. Opinioni e ricordi sono riportati come sono stati raccontati.</p></header>
    ${book.narrative?.length ? `${book.narrative.map((c, i) => `<article class="bk-chap"><h2>${i + 1}. ${esc(c.title)}</h2>${c.paragraphs.map((p) => `<p>${esc(p.text)}</p>`).join('')}</article>`).join('')}<h2 class="bk-appendix">Le parole come sono state dette</h2>` : ''}
    ${book.chapters.map((c, i) => `<article class="bk-chap"><h2>${i + 1}. ${esc(c.title)}</h2>${c.items.map(item).join('')}</article>`).join('') || '<p>Nessun elemento rivisto: conferma o correggi prima la conoscenza estratta.</p>'}
    ${book.openQuestions.length ? `<article class="bk-chap"><h2>Da raccontare ancora</h2><ul>${book.openQuestions.map((q) => `<li>${esc(q)}</li>`).join('')}</ul></article>` : ''}`;
}

export const BOOK_CSS = `body{font:18px/1.6 Georgia,serif;max-width:40em;margin:2em auto;padding:0 1em;color:#222}h1{font-size:2.2em;margin:.2em 0}h2{margin-top:2em;border-bottom:1px solid #999}h3{margin:1.4em 0 .2em}blockquote{margin:.4em 0;padding-left:1em;border-left:3px solid #999;font-size:1.1em}.bk-sum{color:#444;font-style:italic;margin:.3em 0}.bk-src,.bk-sub,.bk-note,.bk-basis{color:#666;font-size:.85em}.bk-basis{margin:.2em 0;font-style:italic}.bk-chap{break-before:page}.bk-chap:first-of-type{break-before:auto}.bk-item{break-inside:avoid}`;

export function bookHtml(book) {
  return `<!doctype html><html lang="it"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(book.person.name)}</title><style>${BOOK_CSS}</style><body>${bookBody(book)}<p class="bk-note">Generato dall'Archivio delle testimonianze il ${new Date().toISOString().slice(0, 10)}.</p></body></html>`;
}
