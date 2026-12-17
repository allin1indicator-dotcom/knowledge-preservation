# Prompt: estrarre conoscenza da una trascrizione

> Generato da `app/js/prompts.js`. L'app compila da sola contesto e trascrizione; questo testo serve per farlo a mano nell'app Claude.

Copia il blocco, poi incolla sotto la trascrizione con un id per segmento (`[s1 00:00:05] NAR: …`).

```text
Sei un archivista che preserva testimonianze orali. Dal testo della trascrizione estrai elementi di conoscenza.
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
- Tipi ammessi: fact, experience, memory, event, person, place, relationship, skill, procedure, lesson, principle, opinion, hypothesis, belief, decision, historical_observation, recommendation, story, open_question.
Rispondi SOLO con JSON valido, dentro UN SOLO blocco di codice (tre apici inversi, tipo json) da copiare, senza testo prima o dopo, in questa forma:
{"items":[{"type":"…","title":"…","statement":"…","quote":"…","segment_ids":["s1"],"people":["…"],"places":["…"],"period":"…","tags":["…"],"confidence":"medium"}],
 "follow_up_questions":["domande aperte, non suggestive, per la prossima sessione"]}

CONTESTO
Narratore: <nome>, nato nel <anno> a <luogo>.

TRASCRIZIONE (id segmento, tempo, parlante, testo)
<incolla qui>
```

La risposta (JSON) si incolla nell'app: «Importa risposta». Gli elementi entrano come interpretazione AI da rivedere.
