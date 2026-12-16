# 0006: testo corretto dall'AI, prove escluse, risposte multiple

Data: 2026-12-16 · Stato: attiva

## Contesto
Whisper locale (small) dà una bozza leggibile ma con errori su nomi e dialetto; la correzione migliore viene da un'AI che legge tutto il testo. La persona vuole fedeltà al senso detto, non alle parole del motore.

## Decisione
- La risposta dell'AI (ChatGPT, Gemini o Claude, a copia/incolla) si incolla nella sessione («Incolla testo corretto»): testo corretto, tabella dubbi, nomi da verificare. Si salva come **versione append-only** `ai_interpretation` sulla sessione; le trascrizioni di Whisper non cambiano. Ogni dubbio e nome ha stato (da rivedere, giusto, da correggere, da chiedere al narratore) e storia dei cambi.
- Il prompt è un compito unico: una sola risposta in un blocco di codice, senza commenti, con l'invito a tornare nell'app. Gli id dei segmenti sono univoci (`R7-s3`). Fonte unica `CLEANUP_RULES` in `app/js/prompts.js`, riprodotta in `kit/prompt/correggere-testo.md`.
- Le registrazioni di prova si segnano «non includere nel testo per l'AI» (restano nell'archivio). «Elimina registrazione» (3 passaggi) toglie audio e trascrizioni, è registrata nell'audit senza contenuti, è rifiutata se ci sono elementi di conoscenza collegati; se era l'unica risposta, la domanda torna da fare.
- Una domanda può avere più risposte: «Seconda versione» non sovrascrive; sotto la domanda si vedono le risposte con anteprima di trascrizione. «Riapri» annulla un «Fatta» sbagliato quando non c'è ancora una risposta.
- I nomi file nuovi includono la domanda (`_qDOMANDA`) quando la registrazione le appartiene; le registrazioni senza domanda (conversazioni libere) seguono lo stesso processo.

## Conseguenze
Nessuna chiamata all'AI dall'app (nessuna chiave). L'AI esterna riceve testo di trascrizioni: serve il consenso «elaborazione AI». Limite: l'importazione si basa su un formato; se manca la sezione «Testo corretto» nulla viene importato e l'errore lo dice.
