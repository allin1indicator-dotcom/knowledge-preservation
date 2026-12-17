// Prompt builders for an external LLM (Claude app by copy/paste, or Anthropic API).
// The same text is published in kit/prompt/ (npm run kit).
import { KNOWLEDGE_TYPES } from './schema.js';

const TYPES = Object.keys(KNOWLEDGE_TYPES).join(', ');

export const EXTRACTION_RULES = `Sei un archivista che preserva testimonianze orali. Dal testo della trascrizione estrai elementi di conoscenza.
Regole:
- Estrai SOLO ciò che il narratore (NAR) dice. Le domande dell'intervistatore servono solo come contesto.
- Non aggiungere fatti, date o nomi che non sono nel testo. Se una data è incerta, scrivila come detta («dopo la guerra»).
- "quote" deve essere una frase COPIATA ALLA LETTERA dalla trascrizione, oppure stringa vuota.
- "statement" è una parafrasi fedele in terza persona ("Il narratore racconta che…").
- "segment_ids" elenca gli id dei segmenti (es. "s12") che sostengono l'elemento. Obbligatorio.
- Procedimenti e saperi pratici: un elemento "procedure" con i passi in ordine nello statement.
- Opinioni, giudizi e convinzioni del narratore: riportali come opinioni attribuite a lui (tipo "opinion" o "belief"), con le sue parole, senza ammorbidirli, giudicarli, correggerli o aggiungere contesto.
- Ciò che è incerto, contraddittorio o da chiarire: elemento "open_question".
- "confidence" = quanto il testo sostiene chiaramente l'elemento: high | medium | low.
- Tipi ammessi: ${TYPES}.
Rispondi SOLO con JSON valido, dentro UN SOLO blocco di codice (tre apici inversi, tipo json) da copiare, senza testo prima o dopo, in questa forma:
{"items":[{"type":"…","title":"…","statement":"…","quote":"…","segment_ids":["s1"],"people":["…"],"places":["…"],"period":"…","tags":["…"],"confidence":"medium"}],
 "follow_up_questions":["domande aperte, non suggestive, per la prossima sessione"]}`;

export function segmentsToText(segments) {
  return segments.map((s) => `[${s.id}${s.start != null ? ' ' + fmtTime(s.start) : ''}] ${s.speaker || 'NAR'}: ${s.text}`).join('\n');
}

// Round 2 starts from the reviewed text (see applyReview): same output format, segment codes like R1-s2, [?] means still uncertain.
export const REVIEWED_EXTRACTION_RULES = EXTRACTION_RULES
  .replace('Dal testo della trascrizione estrai', 'Dal testo rivisto di una trascrizione (già corretto e controllato dall\'utente) estrai')
  .replace('COPIATA ALLA LETTERA dalla trascrizione', 'COPIATA ALLA LETTERA dal testo rivisto')
  .replace('(es. "s12")', '(es. "R1-s12": sono i codici tra parentesi quadre all\'inizio di ogni paragrafo)')
  .replace('"segment_ids":["s1"]', '"segment_ids":["R1-s1"]')
  .replace('- Tipi ammessi:', '- Dove vedi [?] il testo è ancora incerto: usa confidence "low" o un elemento "open_question".\n- Tipi ammessi:');
export function buildReviewedExtractionPrompt({ person, session, reviewedText }) {
  const ctx = [
    `Narratore: ${person?.name || 'sconosciuto'}${person?.birth_year ? `, nato nel ${person.birth_year}` : ''}${person?.birthplace ? ` a ${person.birthplace}` : ''}.`,
    session?.date ? `Sessione del ${session.date}${session?.title ? `: ${session.title}` : ''}.` : '',
  ].filter(Boolean).join('\n');
  return `${REVIEWED_EXTRACTION_RULES}\n\nCONTESTO\n${ctx}\n\nTESTO RIVISTO (codici segmento tra parentesi quadre)\n${reviewedText}${JSON_REMINDER}`;
}

// Repeated at the end of the prompt: assistants follow the last instruction best, and a code block is what survives copy and paste.
const JSON_REMINDER = '\n\nRicorda: rispondi con UN SOLO blocco di codice (tipo json) da copiare, senza testo prima o dopo.';
export function buildExtractionPrompt({ person, session, segments }) {
  const ctx = [
    `Narratore: ${person?.name || 'sconosciuto'}${person?.birth_year ? `, nato nel ${person.birth_year}` : ''}${person?.birthplace ? ` a ${person.birthplace}` : ''}.`,
    session?.date ? `Sessione del ${session.date}${session?.title ? `: ${session.title}` : ''}.` : '',
  ].filter(Boolean).join('\n');
  return `${EXTRACTION_RULES}\n\nCONTESTO\n${ctx}\n\nTRASCRIZIONE (id segmento, tempo, parlante, testo)\n${segmentsToText(segments)}${JSON_REMINDER}`;
}

export const CLEANUP_RULES = `Ciao, ti chiedo un aiuto con cura. Qui sotto c'è la bozza di una testimonianza orale: l'ha scritta un riconoscimento vocale e contiene errori. È la voce di una persona vera, quindi ti chiedo di sistemarla con rispetto, senza cambiare ciò che ha detto.
Per questo lavoro valgono solo le regole qui sotto, anche se hai altre preferenze salvate. Rispondi solo con il risultato, senza saluti né commenti.
Sotto trovi la bozza di una trascrizione automatica (Whisper) di un narratore che parla in modo spontaneo, in italiano con tratti dialettali; la qualità dell'audio può essere bassa, quindi ci sono parole sbagliate.
Compito: restituisci il testo corretto secondo ciò che il narratore intendeva dire, non secondo le parole sbagliate del motore.
Regole:
- Correggi parole palesemente errate, punteggiatura e frasi spezzate tra un segmento e l'altro; unisci i segmenti in paragrafi.
- Non aggiungere fatti, nomi, date o dettagli che non si possono dedurre dal testo. Non abbellire, non riassumere, non ammorbidire opinioni.
- Mantieni la voce del narratore (prima persona, forme colloquiali e dialettali comprensibili).
- Se è presente l'elenco NOMI NOTI, usa quella grafia esatta quando una parola della bozza gli somiglia nel suono (es. «a Remini» → «a Rimini»); non inserire nomi che il narratore non dice.
- Dove non sei sicuro (nomi propri, parole ambigue), scrivi la tua ipotesi seguita da [?].
- Ogni segmento della bozza ha un codice come R1-s2 (registrazione 1, segmento 2). All'inizio di ogni paragrafo scrivi tra parentesi quadre i codici dei segmenti da cui viene, separati da virgole. Esempio: [R1-s1, R1-s2].
FORMATO DELLA RISPOSTA (obbligatorio): UN SOLO blocco di codice (tre apici inversi, tipo text) con dentro, in quest'ordine, esattamente queste tre sezioni:
TESTO CORRETTO
[R1-s1, R1-s2] primo paragrafo…
DUBBI
bozza | ipotesi | perché
(una riga per dubbio, tre parti separate da |)
NOMI DA VERIFICARE
nome 1, nome 2, nome 3
Dopo il blocco scrivi UNA sola riga, uguale a questa: «Copia il blocco qui sopra, torna nell'app e incollalo in "Incolla testo corretto". Fine.»
Non scrivere nient'altro, né prima né dopo.
Ricorda: la risposta è UN SOLO blocco di codice (tipo text) con i titoli esatti TESTO CORRETTO, DUBBI, NOMI DA VERIFICARE; i dubbi si scrivono «bozza | ipotesi | perché».`;

// transcripts: [{ label: 'R7', segments }]; segment ids are prefixed with the label so they stay unique across recordings.
export function buildCleanupPrompt({ person, session, transcripts, corrections = [] }) {
  const ctx = [
    `Narratore: ${person?.name || 'sconosciuto'}${person?.birth_year ? `, nato nel ${person.birth_year}` : ''}${person?.birthplace ? ` a ${person.birthplace}` : ''}.`,
    session?.date ? `Sessione del ${session.date}${session?.title ? `: ${session.title}` : ''}.` : '',
  ].filter(Boolean).join('\n');
  const names = [...new Set([person?.birthplace, person?.spouse_name, ...(person?.places || []), ...(person?.known_names || [])].map((x) => String(x || '').trim()).filter(Boolean))];
  // Names the user confirmed or corrected in earlier reviews: «Adda (sentito «Ata»)» tells the AI which sound maps to which spelling.
  const known = new Set(names.map((n) => n.toLowerCase()));
  for (const c of corrections) { const right = String(c.right || '').trim(); if (right && !known.has(right.toLowerCase())) { known.add(right.toLowerCase()); names.push(c.heard ? `${right} (sentito «${c.heard}»)` : right); } }
  const body = transcripts.map((t, i) => {
    const label = t.label || `R${i + 1}`;
    return `--- ${label} ---\n${segmentsToText(t.segments.map((s) => ({ ...s, id: `${label}-${s.id}` })))}`;
  }).join('\n\n');
  return `${CLEANUP_RULES}\n\nCONTESTO\n${ctx}${names.length ? `\n\nNOMI NOTI (grafia corretta)\n${names.join(', ')}` : ''}\n\nBOZZA (id segmento, tempo, parlante, testo)\n${body}`;
}

export const QUESTION_RULES = `Sei un esperto di storia orale. Prepara domande per la prossima intervista.
Regole:
- Domande aperte, una cosa per volta, non suggestive (mai presupporre la risposta o un'emozione).
- Concrete prima che astratte; partire da luoghi, persone, oggetti, giornate tipiche.
- Personalizzate sul profilo e su ciò che è già emerso; evitare gli argomenti indicati come da evitare.
- Per ogni sapere pratico: domande per ricostruire il procedimento passo per passo, errori tipici, segnali di riuscita, da chi è stato imparato.
- Se ci sono argomenti rimasti aperti, includi fino a 3 domande per riprenderli.
- Solo domande davvero nuove, al massimo 12, anche meno: non serve riempire una quota. Una domanda per tema; se a due domande si risponde con lo stesso racconto, tienine una. Non ripetere nulla di GIÀ CHIESTE, GIÀ NEL PIANO o GIÀ RACCOLTO.
- Prima di rispondere controlla l'elenco e unisci le domande che si sovrappongono.
- Tono rispettoso, adatto a una persona anziana; dare del lei salvo indicazione contraria.
Rispondi SOLO con JSON valido, dentro UN SOLO blocco di codice (tre apici inversi, tipo json) da copiare, senza testo prima o dopo: {"questions":[{"area":"…","text":"…","why":"perché è utile"}]}`;

export function buildQuestionPrompt({ person, knownItems = [], openQuestions = [], asked = [], planned = [], focus = '' }) {
  const p = person || {};
  const profile = [
    ['Nome', p.name], ['Anno di nascita', p.birth_year], ['Luogo di nascita', p.birthplace], ['Paese', p.country],
    ['Luoghi', p.places], ['Mestieri', p.professions], ['Saperi pratici', p.skills], ['Coniuge', p.spouse_name],
    ['Figli', p.has_children ? 'sì' : ''], ['Nipoti', p.has_grandchildren ? 'sì' : ''], ['Emigrato', p.emigrated ? 'sì' : ''],
    ['Servizio militare', p.military ? 'sì' : ''], ['Interessi', p.interests], ['Argomenti da evitare', p.avoid_topics],
    ['Contesto', p.bio_context],
  ].filter(([, v]) => v && String(v).trim()).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`).join('\n');
  const known = knownItems.slice(0, 60).map((k) => `- [${k.type}] ${[k.title, ...(k.people || []), ...(k.places || [])].filter(Boolean).join(' · ')}`).join('\n');
  const open = openQuestions.slice(0, 20).map((x) => `- ${x}`).join('\n');
  const done = asked.slice(-40).map((x) => `- ${x}`).join('\n');
  const plan = planned.slice(0, 40).map((x) => `- ${x}`).join('\n');
  return `${QUESTION_RULES}\n\nPROFILO\n${profile || '(vuoto)'}\n\nGIÀ RACCOLTO\n${known || '(nulla)'}\n\nGIÀ CHIESTE\n${done || '(nulla)'}\n\nGIÀ NEL PIANO\n${plan || '(nulla)'}\n\nDA RIPRENDERE\n${open || '(nulla)'}\n\nFOCUS DELLA PROSSIMA SESSIONE\n${focus || 'libero'}\nGenera solo domande nuove, al massimo 12.${JSON_REMINDER}`;
}

// Parse an LLM answer: tolerate code fences and leading/trailing prose.
// Chat apps often break JSON when it is copied from the rendered page instead of a code block: «\» at the end of lines, &#x20; for spaces, markdown escapes like \_ .
export const unmangle = (t) => t
  .replace(/&#x20;|&#32;|&nbsp;|\u00a0/gi, ' ')
  .replace(/\\[ \t]*\n/g, '\n')
  .replace(/\\([^"\\/bfnrtu])/g, '$1');
export function parseJsonAnswer(text) {
  const t = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  for (const src of [t, unmangle(t)]) {
    try { return JSON.parse(src); } catch { /* try the next form */ }
    const a = src.indexOf('{'); const b = src.lastIndexOf('}');
    if (a >= 0 && b > a) { try { return JSON.parse(src.slice(a, b + 1)); } catch { /* try the next form */ } }
  }
  throw new SyntaxError('Nessun JSON valido nella risposta. Se l\'hai copiata dalla chat e non dal riquadro di codice, chiedi all\'assistente di rimandarla in un blocco di codice.');
}

export function fmtTime(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, '0')).join(':');
}

// Faithful editing of one chapter (decision 0008): the AI only reorders, joins and trims the narrator's own sentences.
export const STORY_RULES = `Ti chiedo di montare un capitolo di memorie. Usa SOLO le frasi qui sotto, che sono parole della persona.
Puoi: mettere i pezzi in ordine di tempo, unire frasi spezzate, togliere ripetizioni e intercalari, aggiungere al massimo 5 parole di collegamento.
Non puoi: aggiungere fatti, nomi, luoghi, date, numeri, emozioni o spiegazioni; cambiare le parole dialettali; ammorbidire giudizi, parolacce o negazioni; togliere i [?].
Scrivi in prima persona, con la voce della persona.
Ogni paragrafo è una riga: § [codici delle frasi usate] testo del paragrafo
Se escludi una frase scrivi: ESCLUSO [codice] motivo breve
Finisci con una riga: FINE
Rispondi SOLO con le righe, dentro UN SOLO blocco di codice (tre apici inversi), senza altro testo.`;

export function buildStoryPrompt({ person, chapterTitle, units, previousParagraph = '', names = [], locked = [] }) {
  const ctx = `Narratore: ${person?.name || 'sconosciuto'}${person?.birth_year ? `, nato nel ${person.birth_year}` : ''}${person?.birthplace ? ` a ${person.birthplace}` : ''}.`;
  const nm = [...new Set([person?.birthplace, person?.spouse_name, ...(person?.places || []), ...(person?.known_names || []), ...names].map((x) => String(x || '').trim()).filter(Boolean))];
  return `${STORY_RULES}\n\nCAPITOLO\n${chapterTitle}\n\nCONTESTO\n${ctx}`
    + (previousParagraph ? `\n\nULTIMO PARAGRAFO DEL CAPITOLO PRECEDENTE (solo per continuità, non riscriverlo)\n${previousParagraph}` : '')
    + (nm.length ? `\n\nNOMI NOTI (grafia corretta)\n${nm.join(', ')}` : '')
    + (locked.length ? `\n\nTESTO GIÀ RIVISTO, NON TOCCARE (puoi solo collocarlo)\n${locked.map((t) => `- ${t}`).join('\n')}` : '')
    + `\n\nFRASI (codice, testo)\n${units.map((u) => `[${u.code}] ${u.text}`).join('\n')}`;
}
