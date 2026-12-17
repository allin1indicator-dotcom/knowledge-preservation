// Near-duplicate detection for interview questions. Local safety net only: it catches questions that share almost all their content words.
// Semantic overlaps («rapporto con il nonno» vs «giornata con il nonno») are the job of the prompt.
import { fold } from './util.js';

const STOP = new Set(('mi lei le la il lo gli un una uno di a da in con su per che e era erano come suo sua suoi sue ha aveva avevano si ci del della dei delle al alla ai nel nella ' +
  'quale quali cosa molto poi anche piu non c ce ricorda racconta puo potrebbe vorrebbe parlare me ne ci era com sono stato stata').split(' '));

export const tokens = (text) => new Set(fold(text).split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !STOP.has(w)));

export function similarity(a, b) {
  const x = tokens(a); const y = tokens(b);
  if (!x.size || !y.size) return 0;
  let both = 0; for (const w of x) if (y.has(w)) both++;
  return both / (x.size + y.size - both);
}

// Splits new questions into keep / dup. A question is a duplicate of an existing text or of an earlier question of the same batch.
export function splitDuplicates(newQuestions, existingTexts, threshold = 0.6) {
  const keep = []; const dup = [];
  const seen = [...existingTexts];
  for (const q of newQuestions) {
    const of = seen.find((t) => similarity(q.text, t) >= threshold);
    if (of) dup.push({ q, of }); else { keep.push(q); seen.push(q.text); }
  }
  return { keep, dup };
}
