# 0005: Trascrizione locale con Whisper nel browser

**Stato:** adottata come sperimentale (2026-12-16); diventa predefinita solo dopo la prova su iPad

## Contesto
Trascrivere richiedeva: salvare l'audio, usare un'altra app, incollare il testo, scegliere la registrazione. Troppo lavoro per file. I servizi a pagamento (OpenAI) costano a chi possiede la chiave (centesimi al minuto) e mandano l'audio a terzi.

## Decisione
Pulsante «Trascrivi tutto (N)» nella sessione: trascrive in locale (Whisper, transformers.js in un Web Worker) ogni registrazione senza trascrizione e la collega da sola. Nessun costo, l'audio non esce dal dispositivo. Modelli: small (migliore) e base (veloce). GPU (WebGPU) se disponibile, altrimenti processore. Finestre di ~3 minuti tagliate nel punto più silenzioso. Fonte del testo: `local:<modello>`; serve solo il consenso «trascrivere» (non «strumenti AI»). Il motore OpenAI resta facoltativo, con chiave dell'utente.

## Correzione (2026-12-16)
La prima versione caricava `transformers.web.min.js`, che non è autonomo (importa `onnxruntime-common`) e falliva su iPad; il messaggio d'errore veniva poi cancellato dal ricaricamento della vista. Ora si usa `transformers.min.js` (verificato in Chromium: libreria e worker si caricano), gli errori restano visibili e le interruzioni senza errore (iOS che ricarica la pagina per memoria) vengono segnalate al tentativo successivo. Predefinito: modello base + processore; GPU e small a scelta.

## Misure (2026-12-16, Chromium desktop, non iPad)
110 s di audio, modello tiny e base, processore: completano senza errori in circa 74 s (3–5 s per caricare il modello già scaricato). Memoria totale del browser a picco: circa 2,1 GB con base. Su iPad Safari la pagina viene chiusa anche con tiny: la causa probabile è il limite di memoria di iOS con ONNX Runtime (build per WebGPU). Il percorso del codice funziona; serve un motore più leggero (whisper.cpp in WebAssembly) oppure OpenAI. Hugging Face: violazione di luglio 2026 (vettore: caricamento di dataset con codice); l'app scarica solo pesi pubblici, senza account.

## Rischi (da misurare)
Velocità su iPad, qualità su italiano e dialetto (modelli piccoli), download iniziale 80–250 MB, la trascrizione si ferma se lo schermo si spegne. Se la qualità è insufficiente: OpenAI per chi accetta il costo, o revisione manuale più accurata.
