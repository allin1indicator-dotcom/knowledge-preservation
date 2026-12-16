# 0005: Trascrizione locale (whisper.cpp in WebAssembly)

**Stato:** adottata come sperimentale (2026-12-16); diventa predefinita dopo la prova su iPad

## Contesto
Trascrivere richiedeva di salvare l'audio, usare un'altra app, incollare il testo e scegliere la registrazione. I servizi a pagamento (OpenAI) costano a chi possiede la chiave e mandano l'audio a terzi; una chiave da installare non è accettabile per utenti non tecnici. Vincolo: gratis, nessuna chiave, un solo tocco.

## Storia e misure
1. **Whisper con ONNX Runtime (transformers.js):** funzionava su Chromium desktop (110 s in ~74 s, ma ~2,1 GB di memoria totale) e **chiudeva la pagina su iPad**, anche con il modello tiny. Scartato.
2. **whisper.cpp in WebAssembly** (`@timur00kh/whisper.wasm` 0.1.1, MIT, copiato in `app/vendor/whisper-wasm/`): modello compresso q5_1 di 32 MB (tiny), buffer ~190 MB; su Chromium desktop 110 s di audio in ~28 s, testo pulito, interfaccia non bloccata. Non provato su iPad: da fare.

## Decisione
Pulsante «Trascrivi tutto (N)»: trascrive ogni registrazione senza trascrizione e la collega da sola. Modelli: tiny (~32 MB), base (~60 MB, predefinito), small (~190 MB), scaricati una volta da Hugging Face e conservati nel browser. Il motore richiede `SharedArrayBuffer`, quindi isolamento tra origini: GitHub Pages non permette le intestazioni, le aggiunge `sw.js` (COOP/COEP) per le pagine sotto `/app/`. Al primo avvio dopo l'aggiornamento serve chiudere e riaprire l'app (c'è il pulsante «Riavvia l'app»). Consenso richiesto: solo «trascrivere». Fonte del testo: `local:whisper.cpp-<modello>`. Il motore OpenAI resta facoltativo.

## Sicurezza
La libreria è nel repository (nessun codice da CDN a ogni uso). Si scaricano solo pesi pubblici da Hugging Face (violazione di luglio 2026 al suo codice di caricamento dataset; qui nessun account né chiave, i pesi sono dati). Possibile passo successivo: copiare i modelli nel repository.

## Rischi
Velocità e memoria su iPad non misurate; qualità su italiano e dialetto da valutare con le registrazioni vere; l'isolamento tra origini può in teoria interferire con risorse di terzi (l'app non ne usa; l'SDK Anthropic opzionale usa import CORS).
