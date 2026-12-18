// Pure workflow logic: where a session stands and the ONE next thing to do. No DOM, no storage.
import { currentVersions, uncorrectedRecordings } from './cleanup.js';
const openItems = (vs) => vs.flatMap((v) => [...v.doubts, ...v.names]).filter((i) => i.status === 'open').length;

// Ordered list of the work done after the interview. state: done | todo | blocked.
export function afterSteps({ consent, recs = [], trs = [], knowledge = [], cleanups = [] }) {
  const pending = recs.filter((r) => !r.audio_missing && !trs.some((t) => t.recording_id === r.id));
  const open = openItems(currentVersions(cleanups));
  const waiting = uncorrectedRecordings({ recs, trs, cleanups }).length;
  const unextracted = trs.filter((t) => !knowledge.some((k) => k.transcript_id === t.id));
  const toReview = knowledge.filter((k) => k.review?.status === 'unreviewed').length;
  // who: app = the app does it, ai = you go to the assistant and back, you = you check
  return [
    { key: 'transcribe', who: 'app', title: 'Trascrivi',
      state: recs.length && !pending.length ? 'done' : pending.length && !consent.transcribe ? 'blocked' : 'todo',
      note: !recs.length ? 'Registra o importa prima un file audio' : pending.length ? (consent.transcribe ? `${pending.length} registrazioni senza trascrizione` : 'Manca il consenso a trascrivere') : 'Tutte le registrazioni hanno una trascrizione' },
    { key: 'clean', who: 'ai', title: 'Correggi con l\'assistente',
      state: cleanups.length && !waiting ? 'done' : !trs.length || !consent.ai_processing ? 'blocked' : 'todo',
      note: waiting && cleanups.length ? `${waiting} risposte ancora da correggere` : cleanups.length ? `${cleanups.length} versioni incollate` : !trs.length ? 'Serve prima una trascrizione' : !consent.ai_processing ? 'Manca il consenso a usare strumenti AI' : 'Copia il testo, fallo correggere, incolla la risposta' },
    { key: 'review', who: 'you', title: 'Rivedi dubbi e nomi',
      state: !cleanups.length ? 'blocked' : open ? 'todo' : 'done',
      note: !cleanups.length ? 'Serve prima il testo corretto' : open ? `${open} da rivedere` : 'Niente da rivedere' },
    { key: 'extract', who: 'ai', title: 'Estrai la conoscenza',
      state: trs.length && !unextracted.length ? 'done' : !trs.length ? 'blocked' : 'todo',
      note: !trs.length ? 'Serve prima una trascrizione' : unextracted.length ? (cleanups.length ? 'Parte dal testo rivisto' : `${unextracted.length} trascrizioni senza elementi estratti`) : 'Elementi estratti' },
    { key: 'knowledge', who: 'you', title: 'Rivedi gli elementi estratti',
      state: !knowledge.length ? 'blocked' : toReview ? 'todo' : 'done',
      note: !knowledge.length ? 'Serve prima l\'estrazione' : toReview ? `${toReview} da rivedere` : 'Tutti rivisti' },
    { key: 'book', who: 'app', title: 'Libro e backup', state: 'todo', note: 'Rileggi il libro e salva un backup' },
  ];
}

// Profile as a guided step BEFORE consent. The fields are the ones that drive questions and name correction.
// need: 'core' = asked in the guided step (blocks it), 'extra' = offered but optional. «Nomi da riconoscere» is the one that matters most.
export const PROFILE_FIELDS = [
  { key: 'birth_year', title: 'Anno di nascita', need: 'core', why: 'Serve a proporre gli eventi storici vissuti' },
  { key: 'birthplace', title: 'Luogo di nascita', need: 'core', why: 'Serve per le domande sull\'infanzia' },
  { key: 'known_names', title: 'Nomi da riconoscere', need: 'core', why: 'Familiari, animali, paesi, soprannomi: aiutano a correggere i nomi sbagliati' },
  { key: 'places', title: 'Luoghi di vita', need: 'extra', why: 'Luoghi dove ha vissuto' },
  { key: 'professions', title: 'Mestieri', need: 'extra', why: 'Domande sul mestiere' },
  { key: 'skills', title: 'Competenze', need: 'extra', why: 'Cose che sa fare' },
  { key: 'spouse_name', title: 'Coniuge o partner', need: 'extra', why: 'Domande sulla vita di coppia' },
  { key: 'interests', title: 'Interessi', need: 'extra', why: 'Domande più personali' },
  { key: 'bio_context', title: 'Note di contesto', need: 'extra', why: 'Altro che l\'intervistatore sa già' },
];
const hasValue = (v) => (Array.isArray(v) ? v.some((x) => String(x).trim()) : v != null && String(v).trim() !== '');

// The plan of the profile step: each field filled/missing, plus an overall state.
// done = every core field filled; skipped = user chose to go on (person.profile_skipped). Never forced.
export function profileSteps(person = {}) {
  const fields = PROFILE_FIELDS.map((f) => ({ ...f, filled: hasValue(person[f.key]) }));
  const missingCore = fields.filter((f) => f.need === 'core' && !f.filled);
  const skipped = !!person.profile_skipped;
  const state = !missingCore.length ? 'done' : skipped ? 'skipped' : 'todo';
  return { state, skipped, fields, missingCore: missingCore.map((f) => f.key), filled: fields.filter((f) => f.filled).length, total: fields.length,
    note: !missingCore.length ? 'Profilo essenziale compilato' : `Mancano: ${missingCore.map((f) => f.title.toLowerCase()).join(', ')}` };
}

// The single next action: { key, text, cta, go } where go is profile | consent | live | after:<step> | book.
// ctx.person is optional: without it the profile step is not evaluated (older callers keep working).
export function nextStep(ctx) {
  const { consent, session, recs = [], person } = ctx;
  if (person) {
    const pr = profileSteps(person);
    if (pr.state === 'todo') return { key: 'profile', text: pr.note, cta: 'Compila il profilo', go: 'profile' };
  }
  if (!consent.record_audio) return { key: 'consent', text: 'Manca il consenso a registrare', cta: 'Registra il consenso', go: 'consent' };
  if (session.status !== 'done') {
    return recs.length
      ? { key: 'live', text: 'Intervista iniziata: continua o chiudila', cta: 'Continua l\'intervista', go: 'live' }
      : { key: 'live', text: 'Intervista da fare', cta: 'Inizia l\'intervista', go: 'live' };
  }
  const step = afterSteps(ctx).find((s) => s.state !== 'done' && s.key !== 'book');
  if (!step) return { key: 'book', text: 'Tutto fatto: rileggi il libro e salva un backup', cta: 'Libro e backup', go: 'after:book' };
  return { key: step.key, text: step.note, cta: step.title, go: `after:${step.key}`, blocked: step.state === 'blocked' };
}

// Active time per answer from timestamps that already exist (nothing new is stored). All values in seconds; null = not measurable yet.
// recorded → transcribed (Whisper wait, reported apart) → corrected (the paste) . Median of the "corrected - transcribed" gaps over answers is the number to watch.
export function answerTimings({ recs = [], trs = [], cleanups = [] }) {
  const sec = (a, b) => (a && b ? Math.max(0, Math.round((Date.parse(b) - Date.parse(a)) / 1000)) : null);
  const rows = recs.map((r) => {
    const t = trs.filter((x) => x.recording_id === r.id).at(-1);
    const c = cleanups.find((v) => v.recording_ids?.includes(r.id)) || cleanups.find((v) => !v.recording_ids);
    return { recording_id: r.id, transcribe_wait: sec(r.created_at, t?.created_at), to_correction: sec(t?.created_at, c?.created_at) };
  });
  const med = (k) => { const v = rows.map((x) => x[k]).filter((x) => x != null).sort((a, b) => a - b); return v.length ? v[Math.floor(v.length / 2)] : null; };
  return { rows, median_transcribe_wait: med('transcribe_wait'), median_to_correction: med('to_correction') };
}
