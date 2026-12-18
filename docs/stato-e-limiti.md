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
Fix 2026-12-18: contatore del passo 3 e banner «Cosa fare ora» si aggiornano subito (da verificare a mano su iPad). Piano C2 (in corso): fatti copia, registrazione a pezzi con recupero, correzione per risposta a gruppi. Fatto anche il racconto fedele (decisione 0008). Resta la tua prova su 10 risposte vere (tempo attivo mediano ≤ 90 s; Whisper misurato a parte).
Aperto dopo la sessione del 2026-12-17 (percorso guidato, vedi `docs/decisioni/0007-percorso-guidato-e-flusso-con-l-assistente.md`):
1. **Prova su telefono vero** dell'intero percorso: consenso → intervista (modalità concentrata, risposta salvata, Aggiungi/Rifai/Elimina, Avanti) → dopo l'intervista (6 passi) con le strisce guida. Annotare dove ci si perde.
2. **Prova con ChatGPT vero**: prompt gentile di correzione (se esce dal formato, rialzare un po' il tono), estrazione dal testo rivisto (ids `R1-s2` e citazioni), domande nuove senza doppioni (i doppioni semantici dipendono dal prompt).
3. Mostrare nell'interfaccia e nel libro che una citazione viene dal testo rivisto (`quote_basis: reviewed_text`): oggi è salvato ma non evidenziato.
4. Il contatore «N da rivedere» in cima al passo 3 e il banner «Cosa fare ora» si aggiornano solo uscendo e rientrando.
5. Fase 2: profilo come passo guidato prima del consenso (inizio persona); colonna laterale su computer anche nella schermata «Risposta salvata»; applicare la regola «titolo → stato → azione → dettagli» alle altre pagine (Revisione, Archivio, Libro).
6. Ogni volta che un prompt cambia: `npm run kit` e `npm run kit:pdf` (serve `npm i --no-save marked`).
Da prima (ancora valido): provare su iPad «Libro», «Salva nel cloud», importazione da Memo Vocali, misurare tempo e memoria su registrazioni lunghe; prima intervista vera; fase 2 cloud (OAuth) solo dopo la prova e un backend.
