# Privacy, integrità e fiducia

| Requisito | Come è realizzato | Limite attuale |
|---|---|---|
| Consenso informato | Modulo del kit con livelli separati; nell'app consenso per ambito, con metodo, prova e storia append-only | Il sistema registra il consenso, non può verificarne la consapevolezza |
| Permesso di registrare | `addRecording` rifiuta senza `record_audio`; trascrizione senza `transcribe`; AI senza `ai_processing` (anche importando risposte incollate) | — |
| Condivisione ≠ registrazione | Visibilità per elemento e per sessione; `family/organization/public` richiedono il consenso corrispondente **e** la revisione umana; ritiro del consenso → retrocessione automatica a privato | — |
| Nessuna esposizione predefinita | Tutto nasce `private`; nessun server; esportazioni di condivisione filtrate | — |
| Controllo degli accessi | Dati solo nel browser del dispositivo; esportazioni cifrabili | Nessun login nell'app: chi usa il dispositivo vede tutto. Proteggere l'iPad con codice. Multiutente con ruoli = lavoro futuro (server) |
| Archiviazione sicura | IndexedDB del browser, richiesta di archiviazione persistente | Non cifrato a riposo nel browser (si affida alla cifratura del dispositivo iOS) |
| Esportazione e portabilità | ZIP standard + JSON documentato + VTT + Markdown + audio originali | — |
| Cancellazione | Persona (con conferma del nome), registrazione, elemento; audit senza contenuti | Le copie già esportate non sono raggiungibili |
| Backup e ripristino | Esportazione completa, promemoria dopo 7 giorni, importazione idempotente che non sovrascrive | Il backup è manuale |
| Originali preservati | Audio salvato byte per byte, SHA-256, rifiuto dei duplicati, verifica integrità, file derivati mai sostitutivi | — |
| Verificabilità | Registro di tutte le operazioni; manifest con impronte; import che rifiuta file alterati | — |
| Attribuzione | Ogni elemento ha un solo narratore; ricerca raggruppata per persona | — |
| Correzioni e contestazioni | Versioni con stato precedente; «contestato» richiede chi e perché; collegamenti tra versioni diverse | — |
| AI tracciabile | `nature: ai_interpretation` permanente, modello e data in `origin`, citazioni verificate sul testo, stato «da rivedere» | — |

## Servizi esterni (solo se attivati)
- **Anthropic** (estrazione/domande): invia la trascrizione o il profilo. Chiave salvata solo nel browser (`localStorage`). Via copia/incolla il testo passa dall'app Claude dell'utente, con le sue impostazioni.
- **OpenAI** (trascrizione): invia l'audio (max 25 MB).
- **Trascrizione locale (whisper.cpp)**: l'audio resta sul dispositivo; la libreria è nel repository; si scarica solo il modello (Hugging Face) al primo uso.
- **jsDelivr**: scarica la libreria Anthropic solo al primo uso dell'estrazione via API.
Verificare le condizioni d'uso e conservazione dei fornitori prima dell'uso; serve il consenso «strumenti AI».

## Raccomandazioni operative
Codice di blocco sull'iPad; esportazione dopo ogni sessione in due luoghi; file `.kpa` cifrati per copie fuori casa; passphrase conservata su carta in un luogo sicuro; decidere nel modulo di consenso chi gestisce l'archivio dopo la morte del narratore.
