// Pure workflow logic: where a session stands and the ONE next thing to do. No DOM, no storage.
const openItems = (v) => (v ? [...v.doubts, ...v.names].filter((i) => i.status === 'open').length : 0);

// Ordered list of the work done after the interview. state: done | todo | blocked.
export function afterSteps({ consent, recs = [], trs = [], knowledge = [], cleanups = [] }) {
  const pending = recs.filter((r) => !r.audio_missing && !trs.some((t) => t.recording_id === r.id));
  const open = openItems(cleanups.at(-1));
  const unextracted = trs.filter((t) => !knowledge.some((k) => k.transcript_id === t.id));
  return [
    { key: 'transcribe', title: 'Trascrivi',
      state: recs.length && !pending.length ? 'done' : pending.length && !consent.transcribe ? 'blocked' : 'todo',
      note: !recs.length ? 'Registra o importa prima un file audio' : pending.length ? (consent.transcribe ? `${pending.length} registrazioni senza trascrizione` : 'Manca il consenso a trascrivere') : 'Tutte le registrazioni hanno una trascrizione' },
    { key: 'clean', title: 'Correggi con l\'AI',
      state: cleanups.length ? 'done' : !trs.length || !consent.ai_processing ? 'blocked' : 'todo',
      note: cleanups.length ? `${cleanups.length} versioni incollate` : !trs.length ? 'Serve prima una trascrizione' : !consent.ai_processing ? 'Manca il consenso a usare strumenti AI' : 'Copia il testo, fallo correggere, incolla la risposta' },
    { key: 'review', title: 'Rivedi dubbi e nomi',
      state: !cleanups.length ? 'blocked' : open ? 'todo' : 'done',
      note: !cleanups.length ? 'Serve prima il testo corretto' : open ? `${open} da rivedere` : 'Niente da rivedere' },
    { key: 'extract', title: 'Estrai la conoscenza',
      state: trs.length && !unextracted.length ? 'done' : !trs.length ? 'blocked' : 'todo',
      note: !trs.length ? 'Serve prima una trascrizione' : unextracted.length ? `${unextracted.length} trascrizioni senza elementi estratti` : 'Elementi estratti' },
    { key: 'book', title: 'Libro e backup', state: 'todo', note: 'Rileggi il libro e salva un backup' },
  ];
}

// The single next action: { key, text, cta, go } where go is consent | live | after:<step> | book.
export function nextStep(ctx) {
  const { consent, session, recs = [] } = ctx;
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
