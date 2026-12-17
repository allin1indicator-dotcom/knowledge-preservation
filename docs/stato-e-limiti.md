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
- **Trascrizione locale (whisper.cpp)**: provata su Chromium desktop (110 s in ~28 s); da provare su iPad con le registrazioni reali (memoria, tempo, qualità, dialetto) e con l'isolamento tra origini fornito dal service worker. Decisione `0005`.
- **Safari su iPad/iPhone**: registrazione (`audio/mp4`), wake lock, download/salvataggio in File, aggiunta alla schermata Home, service worker. Da provare prima dell'uso reale con una sessione di prova di 2 minuti.
- **Chiamate reali** ad Anthropic (estrazione/domande) e OpenAI (trascrizione): codice scritto secondo le API documentate, nessuna chiamata eseguita (nessuna chiave usata).
- Pubblicazione su GitHub Pages (workflow presente, non eseguito).

## Limiti noti
- Il foglio «Condividi» non permette all'app di scegliere o creare cartelle nel cloud, né di rileggerle: si sceglie la cartella a mano (iOS ricorda l'ultima). Per rimportare si usa il selettore file.
- Su iPad la registrazione nell'app si interrompe se lo schermo si spegne o si cambia app: per le sessioni vere usare **anche** Memo Vocali.
- Dati solo nel browser del dispositivo; niente sincronizzazione né multiutente; backup manuale.
- Nessuna identificazione automatica dei parlanti (si importa se il file di trascrizione la contiene, si corregge a mano).
- Trascrizione OpenAI limitata a 25 MB per file (~25 minuti in m4a a 128 kbps): dividere i file lunghi.
- Approfondimenti automatici euristici (italiano); quelli di qualità vengono da Claude.
- Eventi storici predefiniti solo per l'Italia (+ alcuni mondiali).
- Video: si conserva come file originale, senza riproduzione dedicata.

## Lavoro successivo (fasi della decisione 0002)
1. **Fase 1, preservazione reale:** prova su iPad reale, pubblicazione dell'app, interviste al nonno.
2. **Fase 2, prodotto personale:** backup verso il cloud dell'utente (E1), trascrizione locale nel browser, «versione diversa» nell'interfaccia (`relateKnowledge` già nel servizio), servizio assistito a pagamento per 10 famiglie o enti (E5).
3. **Fase 3, patrimonio condiviso:** licenze e revocabilità (E2), terze persone (E3), DPIA (E4), backend con account e ruoli, contributi volontari.
4. **Fase 4–5:** servizi premium, B2B, grafo delle conoscenze tra testimonianze, ricerca semantica e risposte con citazione obbligatoria.

## Prossimo passo
0000. Provare con ChatGPT vero il nuovo prompt gentile: se la risposta esce dal formato (un solo blocco, tre titoli), rialzare un po' il tono. Provare «No, si dice…» su telefono. Il PDF del kit va rigenerato.
0000. Provare su telefono vero «Risposta salvata» (Aggiungi, Rifai, Elimina, Avanti) e la scheda persona snella. Poi fase 2: profilo come passo guidato prima del consenso; colonna laterale su computer anche per la risposta salvata.
0000. Provato in e2e (telefono e iPad): schermata Consenso, menu «Altro», salto tra domande. Da provare a mano su telefono vero. Poi fase 2: profilo come passo guidato prima del consenso.
0000. Percorso guidato (modalità Intervista, «Dopo l'intervista», «Cosa fare ora») fatto e provato in e2e a 390×844 e 1194×834: da provare a mano con una persona vera su telefono. Poi fase 2: stesso schema per l'inizio persona (profilo, nomi, consenso).
000. «Trascrivi tutto» provato su iPad con small (2 file da 1:14 e 1:26, 0,9-1,1 MB: 248 s in tutto, circa 1,6 volte la durata): leggibile, errori su nomi e dialetto (bozza da correggere). Il microfono dell'iPad è risultato ovattato (con cuffie meglio). Fatto: «Copia tutto per l'AI» (testo unico). Fatto: incolla testo corretto con dubbi e nomi da rivedere (decisione 0006). Da provare su iPad: incollo, revisione dubbi, «Seconda versione», eliminazione audio e misurare tempo e memoria su registrazioni lunghe.
00. Fase 4: riassunto biografico automatico dalle frasi confermate; formato da definire con riferimenti biografici (chat a parte).
0. Provare su iPad «Libro» (scheda della persona): lettura, «Ascolta», «Salva il libro (HTML)», «Stampa / PDF».
1. Prova su iPad (checklist in `docs/decisioni/0003-registrazione-per-domanda-e-cloud.md`): «Rispondi», «Salva nel cloud», importazione da Memo Vocali. Se un import fallisce, il messaggio in rosso sotto il campo dice perché: annotarlo.
2. Prima intervista vera.
3. Fase 2: collegamento diretto a un cloud (OAuth) solo dopo la prova su iPad e un backend.
