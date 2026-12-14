# Stato, test e limiti (2026-12-14)

## Testato automaticamente
| Funzione | Test |
|---|---|
| Consenso che blocca registrazione, trascrizione, AI, condivisione; storia append-only; ritiro → retrocessione | unit + e2e |
| Registrazione da microfono (Chromium, microfono simulato) e importazione file audio | e2e |
| Originali byte per byte, SHA-256, duplicati rifiutati, verifica e rilevamento manomissione | unit + e2e |
| Parsing trascrizioni VTT, SRT, formato a parentesi, testo; correzioni con storia | unit + e2e |
| Estrazione via copia/incolla: provenienza obbligatoria, citazioni verificate, natura AI, domande di seguito | unit + e2e |
| Revisione: conferma, correzione versionata, contestazione con nota, rifiuto, visibilità | unit + e2e |
| Ricerca con accenti e filtri, segmenti di trascrizione, raggruppamento per persona | unit + e2e |
| Persistenza dopo ricaricamento (IndexedDB) | e2e |
| Esportazione completa, cifrata, per la famiglia (filtri); importazione in un altro profilo con verifica integrità; rifiuto di archivi alterati | unit + e2e |
| Piano personalizzato (eventi storici per anno, mestieri, saperi, aree escluse), approfondimenti | unit + e2e |
| Cancellazione di una persona con audit senza contenuti | unit |

## Implementato ma non testato qui
- **Safari su iPad/iPhone**: registrazione (`audio/mp4`), wake lock, download/salvataggio in File, aggiunta alla schermata Home, service worker. Da provare prima dell'uso reale con una sessione di prova di 2 minuti.
- **Chiamate reali** ad Anthropic (estrazione/domande) e OpenAI (trascrizione): codice scritto secondo le API documentate, nessuna chiamata eseguita (nessuna chiave usata).
- Pubblicazione su GitHub Pages (workflow presente, non eseguito).

## Limiti noti
- Su iPad la registrazione nell'app si interrompe se lo schermo si spegne o si cambia app: per le sessioni vere usare **anche** Memo Vocali.
- Dati solo nel browser del dispositivo; niente sincronizzazione né multiutente; backup manuale.
- Nessuna identificazione automatica dei parlanti (si importa se il file di trascrizione la contiene, si corregge a mano).
- Trascrizione OpenAI limitata a 25 MB per file (~25 minuti in m4a a 128 kbps): dividere i file lunghi.
- Approfondimenti automatici euristici (italiano); quelli di qualità vengono da Claude.
- Eventi storici predefiniti solo per l'Italia (+ alcuni mondiali).
- Video: si conserva come file originale, senza riproduzione dedicata.

## Lavoro successivo (in ordine)
1. Prova su iPad reale (registrazione, esportazione su File/iCloud) e correzioni.
2. Pubblicazione dell'app (Pages o altro hosting statico).
3. Trascrizione locale nel browser (Whisper WebGPU) per non inviare audio a terzi.
4. Collegamento «versione diversa» dall'interfaccia (già nel servizio: `relateKnowledge`).
5. Backend multiutente con ruoli e sincronizzazione (archivi di famiglia/organizzazione).
6. Ricerca semantica e risposte AI con citazione obbligatoria delle fonti.
