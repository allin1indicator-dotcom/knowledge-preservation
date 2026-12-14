// Full-text search over knowledge items and transcript segments, with filters.
// Accent- and case-insensitive; every term must match (AND). Results keep provenance and attribution.
import { fold } from './util.js';

const tokens = (q) => fold(q).split(/[^a-z0-9']+/).filter((t) => t.length > 1);

export function search(snap, query = '', f = {}) {
  const terms = tokens(query);
  const persons = Object.fromEntries(snap.persons.map((p) => [p.id, p]));
  const sessions = Object.fromEntries(snap.sessions.map((s) => [s.id, s]));
  const match = (hay) => terms.every((t) => hay.includes(t));
  const score = (hay, title) => terms.reduce((n, t) => n + (title.includes(t) ? 3 : 0) + hay.split(t).length - 1, 0);
  const inFilter = (k) =>
    (!f.person_id || k.person_id === f.person_id) &&
    (!f.type || k.type === f.type) &&
    (!f.review || k.review?.status === f.review) &&
    (!f.nature || k.nature === f.nature) &&
    (!f.place || k.places?.some((p) => fold(p).includes(fold(f.place)))) &&
    (!f.who || k.people?.some((p) => fold(p).includes(fold(f.who)))) &&
    (!f.tag || k.tags?.includes(fold(f.tag))) &&
    (!f.period || fold(k.period).includes(fold(f.period)));
  const results = [];
  if (!f.only || f.only === 'knowledge') {
    for (const k of snap.knowledge) {
      if (!inFilter(k) || (k.review?.status === 'rejected' && !f.review)) continue;
      const title = fold(k.title);
      const hay = fold([k.title, k.statement, k.quote, k.people.join(' '), k.places.join(' '), k.period, k.tags.join(' ')].join(' '));
      if (terms.length && !match(hay)) continue;
      results.push({ kind: 'knowledge', item: k, person: persons[k.person_id], session: sessions[k.session_id], score: terms.length ? score(hay, title) : 0 });
    }
  }
  const segFilters = !f.type && !f.review && !f.nature && !f.place && !f.who && !f.tag && !f.period;
  if (terms.length && segFilters && (!f.only || f.only === 'transcript')) {
    for (const t of snap.transcripts) {
      if (f.person_id && t.person_id !== f.person_id) continue;
      for (const s of t.segments) {
        const hay = fold(s.text);
        if (match(hay)) results.push({ kind: 'segment', item: s, transcript: t, person: persons[t.person_id], session: sessions[t.session_id], score: score(hay, '') });
      }
    }
  }
  results.sort((a, b) => b.score - a.score || String(a.session?.date || '').localeCompare(String(b.session?.date || '')));
  return results;
}

// Group results by person: to compare perspectives without mixing identities.
export const byPerson = (results) => results.reduce((m, r) => ((m[r.person?.id || '?'] ||= { person: r.person, results: [] }).results.push(r), m), {});
