# 0005: Trascrizione locale con Whisper nel browser

**Stato:** adottata come sperimentale (2026-12-16); diventa predefinita solo dopo la prova su iPad

## Contesto
Trascrivere richiedeva: salvare l'audio, usare un'altra app, incollare il testo, scegliere la registrazione. Troppo lavoro per file. I servizi a pagamento (OpenAI) costano a chi possiede la chiave (centesimi al minuto) e mandano l'audio a terzi.

## Decisione
Pulsante «Trascrivi tutto (N)» nella sessione: trascrive in locale (Whisper, transformers.js in un Web Worker) ogni registrazione senza trascrizione e la collega da sola. Nessun costo, l'audio non esce dal dispositivo. Modelli: small (migliore) e base (veloce). GPU (WebGPU) se disponibile, altrimenti processore. Finestre di ~3 minuti tagliate nel punto più silenzioso. Fonte del testo: `local:<modello>`; serve solo il consenso «trascrivere» (non «strumenti AI»). Il motore OpenAI resta facoltativo, con chiave dell'utente.

## Rischi (da misurare)
Velocità su iPad, qualità su italiano e dialetto (modelli piccoli), download iniziale 80–250 MB, la trascrizione si ferma se lo schermo si spegne. Se la qualità è insufficiente: OpenAI per chi accetta il costo, o revisione manuale più accurata.
