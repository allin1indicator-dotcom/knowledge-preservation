# CHANGELOG
> Voci nuove in alto, una riga ciascuna.

- 2026-12-16: percorso guidato per la sessione: «Cosa fare ora» (un solo passo successivo, calcolato dallo stato: `app/js/nextstep.js`) in Persone, scheda persona e sessione; modalità «Intervista» (una domanda grande per volta, pulsanti fissi in basso, una colonna su telefono) e «Dopo l'intervista» (5 passi con stato fatto/da fare/bloccato); «Vista completa» invariata a `#session/<id>/all`.
- 2026-12-16: campo «Nomi da riconoscere» nel profilo; il blocco per l'AI li elenca (con luogo di nascita, coniuge, luoghi) per correggere «all'Omagna» → «Lomagna». Whisper non accetta un suggerimento iniziale (binding WASM fisso).
- 2026-12-16: aggiornamenti visibili: banner «Nuova versione disponibile · Aggiorna ora» quando l'app si aggiorna mentre è aperta, e numero di versione in fondo alla pagina (per confrontare cosa vedono due persone).
- 2026-12-16: Guida riorganizzata: «Come si usa l'app» (9 passi, ognuno con dove si trova e i pulsanti da cercare, con link) in alto, «Come condurre l'intervista» (le 8 regole) sotto; due pulsanti per saltare all'una o all'altra.
- 2026-12-16: guida rapida: «Il percorso nell'app» riscritto in 9 passi (profilo e nomi, consenso, risposte multiple, prove, trascrizione, correzione con l'AI, dubbi, estrazione, libro e backup).
- 2026-12-16: prompt di correzione generale e più chiaro (qualità audio, esempio «a Remini» → «a Rimini», codici segmento spiegati con esempio `[R1-s1, R1-s2]`), niente riferimenti all'archivio reale in prompt, kit e test.
- 2026-12-16: una domanda può avere più risposte («Seconda versione», mai sovrascrive), sotto ogni domanda le risposte con anteprima della trascrizione, «Riapri» per un «Fatta» sbagliato; nomi file con la domanda (`_qDOMANDA`); decisione 0006.
- 2026-12-16: registrazioni: «Prova: non includere nel testo per l'AI», «Elimina registrazione…» (3 passaggi; toglie anche le trascrizioni; se era l'unica risposta la domanda torna da fare), numeri di parte senza collisioni dopo un'eliminazione; id segmento univoci `R7-s3`; prompt per ChatGPT/Gemini/Claude a risposta unica in un blocco di codice (anche in `kit/prompt/correggere-testo.md`).
- 2026-12-16: «Testo corretto dall'AI» nella sessione: si incolla la risposta di ChatGPT/Gemini/Claude (testo, dubbi, nomi), versioni append-only `ai_interpretation`, dubbi e nomi da rivedere (Giusto / Correggi / Chiedi, «Conferma tutti»), storia di ogni cambio.
- 2026-12-16: «Copia tutto per l'AI»: testo unico di tutte le trascrizioni della sessione con le regole di correzione (secondo il senso, dubbi con [?]).
- 2026-12-16: modello predefinito small (provato su iPad: leggibile, errori su nomi e dialetto; base troppo debole).
- 2026-12-16: Whisper: aggiunto il modello tiny (~40 MB) per capire se il blocco dipende dalla memoria.
- 2026-12-16: la trascrizione locale alza il volume della copia inviata al motore (registrazioni «lontane»); l'originale non cambia.
- 2026-12-16: trascrizione locale con whisper.cpp (modelli q5, ~5 volte meno memoria; Chromium: 110 s in ~28 s) al posto di ONNX Runtime che chiudeva la pagina su iPad; libreria nel repository; il service worker aggiunge COOP/COEP; scelta tiny/base/small. Da provare su iPad.
- 2026-12-16: Whisper provato in Chromium (tiny e base completano 110 s in ~74 s); il blocco su iPad è memoria di iOS; esposto `wasmPaths` per i test.
- 2026-12-16: elimina trascrizione (3 passaggi: pannello, spunta, scrivere ELIMINA; l'audio non si tocca; bloccata se ci sono elementi di conoscenza collegati; registrata nell'audit).
- 2026-12-16: Whisper: le registrazioni vuote o sotto mezzo secondo vengono saltate (segnalate) invece di bloccare il modello; le altre proseguono.
- 2026-12-16: Whisper: worker riavviato tra un file e l'altro e ogni 4 parti (memoria di Safari), diagnosi con file e parte, «Interrompi» nascosto a riposo.
- 2026-12-16: Whisper: corretto il caricamento della libreria (indirizzo sbagliato, errore «onnxruntime-common»), errori non più cancellati dal ricaricamento della pagina, scelta Processore/GPU (predefinito: base + processore), diagnosi di interruzioni senza errore.
- 2026-12-16: «Trascrivi tutto (N)»: trascrizione locale con Whisper nel browser (gratis, offline dopo il primo uso, collegamento automatico alla registrazione), decisione 0005; da provare su iPad.
- 2026-12-16: barra in basso sempre visibile nella sessione («Chiusura (sempre)» con le 4 domande + appunti + Salva), a tendina; la chiusura si fa una volta a fine sessione.
- 2026-12-16: grafica iPad: sessione a 2 colonne (domande | registrazione, trascrizione, conoscenza), domanda attiva evidenziata, «Fatta/Salta» compatti, banner di backup onesto (aggiornato / modifiche dopo il backup / nessun backup), palette #1E3A2F/#F7F6F2.
- 2026-12-16: vista «Libro» per persona (capitoli per tema dagli elementi rivisti, copia per me/famiglia, HTML e PDF), decisione 0004.
- 2026-12-16: revisione «fedele a ciò che ha detto» (etichette, citazione in evidenza, punto di vista del narratore, «Fedele a tutti»), regola anti-giudizio nel prompt di estrazione.
- 2026-12-16: tasto «● Rispondi» per domanda (un originale per risposta, `question_id`), «Salva nel cloud» (foglio Condividi), importazione con errori visibili, consenso mancante spiegato, controlli di registrazione ripristinati dopo «Fatta/Salta»; decisione 0003.
- 2026-12-16: principi di metodo (confronta, direttive, chiusura) aggiunti a `CLAUDE.md`; aggiunto questo file.
- 2026-12-14: v0.1.0, kit per interviste e app MVP (PR #1).
