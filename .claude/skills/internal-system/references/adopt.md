# Adotta: internal_system come linea guida, non dittatore
> Le direttive si applicano a un progetto esistente solo se la persona conferma ogni cambio. Il progetto resta nel suo repo; le sue regole personali vincono finché non decide lei.
> Due percorsi distinti: **A · Portare il metodo** nel progetto (questo file, passi 0-5: scrive nel progetto, con ok) e **B · Importare dal progetto** (sezione in fondo: cerca ciò che il progetto fa meglio, mai scrive nel progetto).

## Regole ferme
- **Mai** modificare gli output del progetto (codice, dati, documenti di contenuto) né le sue regole personali senza ok esplicito, un cambio alla volta.
- Una direttiva rifiutata o in conflitto non si ripropone se non cambia qualcosa.
- Solo aggiunte e accorciamenti con il dettaglio spostato (mai cancellato); rinominare file in uso solo se chiesto.
- Una PR piccola in bozza per cambio (o lotto approvato), descrizione secondo `.github/pull_request_template.md`. Progetto senza git o GitHub: copia di sicurezza e modifica diretta (sezione «Progetto locale»).
- Niente da terminale.
- Il file di stato del progetto si può chiamare `STATO.md` o `ROADMAP.md`: si usa il suo nome. Idem per standby (`docs/standby.md` o `docs/parcheggiati.md`).
- **Nomi standard GitHub** (`README.md`, `.github/pull_request_template.md`, `docs/`, `CHANGELOG.md`…) solo quando contenuto e scopo coincidono davvero; altrimenti il file tiene il suo nome (es. `STATO.md`, `archive/registro.md`).

## Come si porta la persona a decidere
Ogni proposta ha: **cosa cambia** (una riga), **perché** (una riga: tempo, token o chiarezza), **quanto si risparmia** (numero misurato, es. parole lette a inizio sessione; se non misurato, si dice «stima»), **opzione consigliata per prima**.
- Domande: un solo modulo di scelta (`method.md`, «Moduli di scelta»).
- Conflitti: le due parti in una riga ciascuna, la lettura consigliata, e il progetto vince finché non risponde.
- Alleggerimenti: ordinati per risparmio misurato; si propone prima quello con più guadagno e meno rischio.

## Passo 0: confronto iniziale (sola lettura, nessuna scrittura nel progetto)
1. **Leggi** il repo del progetto: `CLAUDE.md`/`AGENTS.md`, file di stato, standby, diario, elenco di `docs/`, `.claude/`, `.github/`. Conta le parole lette a inizio sessione (`wc -w`). Controlli misurati: `references/dashboard/build_data.py` con una config temporanea del progetto (8 controlli). Per confrontare due progetti conta `words_start_session` (stesso paniere per tutti: regole + riassunto, o tutto lo stato se manca, + indice memoria se dato; il paniere è in `words_start_basket`); `nota_script` elenca i limiti e va nel report. `render_report.py` avvisa (senza bloccare) se il testo contraddice i numeri. Numeri senza giudizio: `python3 -I references/measure/measure.py <repo> --out metrics.json` (parole e token stimati a inizio sessione come li conta Claude Code: `CLAUDE.md` e i file che richiama con `@`, quindi `AGENTS.md` solo se importato; voci oltre 80 parole, in tabelle con ID ed elenchi puntati o numerati; ID doppi; diario, anche con titoli datati senza numero; con `--memory <MEMORY.md>` l'indice della memoria, contato a parte; con `--prs prs.json` anche le PR conformi al template); vanno in `adozione.json` come `metrics`.
2. **Valuta le 12 funzioni** del catalogo `references/features.md`: voto 0-100 del progetto (dai file letti, non dall'uso). Il voto del metodo è **fisso**: viene da `features.md` («Maturità»), non si assegna caso per caso. Una funzione che non ha senso per il progetto (es. nessun git) è `applicabile: false`, non un voto basso; una variante di `features.md` («Varianti ammesse») non è un conflitto; Adopt (11) è fuori confronto. Per ogni riga: **cosa è** (la spiegazione del catalogo nella lingua della persona), l'**equivalente nel progetto** (colonna «Confronta»), **guadagno**, **perdita** e **conflitto** con come risolverlo (il progetto vince finché non decide).
3. **Offerta:** prima il **Core** (profili in `features.md`), poi le funzioni «a richiesta» solo se «Quando conviene» è vero nei `metrics`. Cosa dà internal_system a questo progetto, concreto e in ordine di risparmio (parole lette a inizio sessione, passaggi; «stima» se non misurato).
4. **Verdetto:** calcolato da `render_report.py`, mai scritto a mano: **Convenienza** (divario medio a favore del metodo sulle funzioni applicabili, le tre Core contano doppio, meno 5 per ogni conflitto vero; da 25 `conviene`, da 10 `conviene in parte`, soglie provvisorie) e **Vicinanza** (quanto il progetto è già al livello del metodo). Marcato «stima» finché manca la prova prima/dopo (`ab`). Tu scrivi motivo, costo (n. PR, passaggi) e cosa si perderebbe.
5. **Report:** scrivi `adozione.json` (schema sotto), genera la pagina con `references/adopt/render_report.py adozione.json index.html` e pubblicala come artefatto privato «Adozione · <progetto>». Alla persona: una riga e un solo modulo (adotta il consigliato / scegli per righe / non adottare). Fermati.
6. **Importare (B):** dopo il report, anche se la persona non adotta, passa alla sezione «B · Importare dal progetto». Non si scrive nel progetto.

Elenco e nomi: solo in `references/features.md` (una fonte). Nel report il titolo di ogni funzione è il **nome del catalogo** (Brief, Voci, Change Rules…), mai un nome inventato. Ogni funzione ha `nome` (= nickname), `metafora` (una riga che descrive fedelmente cosa fa la funzione in parole comuni, dalla colonna «Cosa fa» di `features.md`; mai immagini inventate o prese da altri ambiti) e, se c'è una lacuna, `lacuna` (una frase specifica); `cosa_e` e `equivalente` in parole comuni, a un pubblico non tecnico, senza termini GitHub; il report è un confronto tra due prodotti (parola grande: forte, buono, a metà, debole, assente, al posto del voto). I nomi dei file restano nel repo e in `features.md`.

### Schema di `adozione.json`
> Formale in `references/schema/adozione.schema.json`; `render_report.py` lo controlla e si ferma con l'elenco degli errori.
`project`, `repo`, `date`, `owner`; `verdict` {`reason`, `cost`; `label` (conviene, conviene in parte, già allineato, non conviene), `convenienza`, `vicinanza`, `stabile` sono calcolati}; `rows[]` {`n`, `funzione` (nickname, non mostrato), `nome`, `metafora`, `cosa_e` (spiegazione nella lingua della persona), `equivalente` (cosa ha il progetto), `sistema` (messo dal renderer da `features.md`), `progetto` 0-100, `guadagno`, `perdita` **obbligatoria** (se non c'è, scrivi perché: «Nessuna: …»), `conflitto` con `conflitto_tipo` (`nome` = differenza di nome o forma, `vero` = le due regole si contraddicono; solo i veri contano nel verdetto), `risoluzione`, `applicabile` (false se la funzione non si applica), `rinviata` (true se l'offerta la rimanda: non conta tra vantaggi e costi in cima, resta in riga)}; `sintesi` (una frase, max 300 caratteri, in cima al report: i fatti, non lo slogan; i vantaggi e le perdite sotto «In 10 secondi» sono calcolati dalle righe); `offers[]` (stringhe); `plan[]` (passi, con n. PR stimato); `measured` (i controlli di `build_data.py`); `words_start` (parole lette a inizio sessione, prima); `metrics` (output di `measure.py`); `ab` (opzionale: `task`, `tokens_before`, `tokens_after` dalla «Prova A/B» qui sotto).

## B · Importare dal progetto
> Sola lettura. Non cambia il progetto: cerca ciò che fa meglio di internal_system e lo porta come idea, con l'ok di chi la propone (`CLAUDE.md`). Distinto da A: si può fare senza adottare nulla.
1. **Cosa cercare:** una funzione dove il voto del progetto supera quello del metodo, o una pratica che il catalogo non ha. Si escludono le «Varianti ammesse» di `features.md` e ciò che è già in `docs/ideas/INDEX.md`.
2. **Formato, una proposta per miglioria:** **Cosa fa** (una riga) · **Prova** (`file:riga` nel progetto; senza prova va in «Non verificato») · **Dove andrebbe** (funzione del catalogo o file di `references/`).
3. **Dove va:** ogni proposta passa da `/tidy`, una per volta; dopo l'ok è una scheda in `docs/ideas/` (`rules/ideas.md`). Se è solo il dettaglio di una funzione esistente è un commento (voce di checklist), non una scheda. In «Varianti ammesse» entra solo dopo l'ok.
4. **Mai** modificare il progetto, `features.md` o un'altra regola prima dell'ok.

## Passi successivi
Uno per sessione, nell'ordine scelto dalla persona dal modulo. Hook: copia `.claude/settings.json` di internal_system (SessionStart `startup|compact`: Brief e `git status`; Stop: `references/hooks/stop-check.sh`, lavoro non salvato e PR aperte). Opzionale: `hooks/pending.py` a SessionStart, timeout 90.

## Prova A/B (token)
Misura, non stima, quanto internal_system fa risparmiare (ex `rules/measure.md`). `measure.py` dà i fatti sul repo; qui si misura l'uso reale. Una prova per progetto, quando il verdetto dice «conviene».
1. **Compito fisso:** un compito reale e ripetibile (es. «aggiorna lo stato dopo una PR»), scritto una volta.
2. **A (prima):** sessione nuova sul repo senza adozione (branch o stato precedente); esegui il compito, poi skill `explain-usage`: annota i token.
3. **B (dopo):** stesso compito, sessione nuova, con internal_system adottato; stessa misura.
4. **Registra:** una riga nella voce del CHANGELOG `Token: prima X / dopo Y (compito: …)` e `ab` in `adozione.json`.
5. **Regole:** stesso modello, stessa richiesta, una sessione per prova; compiti diversi = prova non valida. I token di `measure.py` sono stime (parole × 1,5) e non si confrontano con quelli di `explain-usage`.
6. **Tetti:** il tetto di sessione in token lo dichiara il progetto; `measure.py --state-kb-cap <KB>` riporta `state_kb`, `state_kb_cap` e `state_over_cap` per il file di stato.

## Progetto locale (senza git o GitHub)
Stesse regole, con tre differenze:
- **Passo 0:** si legge la cartella; `measure.py <cartella>` senza `--prs`; per `build_data.py` una config temporanea con `"repo": "locale/<nome della cartella>"` e come cartella dei cloni quella che contiene il progetto.
- **Al posto della PR:** dopo l'ok, prima una copia di sicurezza dei file che cambiano nella cartella di backup del progetto (quella che usa già; se non c'è, `docs/backup/`), in `prima-di-<cambio>-<AAAA-MM-DD>/`; poi la modifica direttamente sui file. Un cambio alla volta.
- **Traccia:** la riga in `docs/adozione.md` dice anche quali file sono cambiati e dov'è la copia per tornare indietro; chi, cosa, perché e verificato vanno nel diario del progetto, nel suo formato.

## Usare `/apply-method` da un altro progetto
`/apply-method` è una skill: si carica solo dove c'è `.claude/skills/apply-method/`, cioè dentro internal_system. Per averla in ogni progetto: chiedere a Claude Code di copiare `.claude/skills/apply-method/` e `.claude/skills/internal-system/` in `~/.claude/skills/` (livello utente: valgono in tutti i progetti).
Dopo ogni aggiornamento di internal_system si ricopiano, altrimenti resta la versione vecchia.

## Stato dell'adozione
Nel repo del progetto: `docs/adozione.md`, una riga per direttiva: **allineata / in conflitto / rinviata / rifiutata**, data e motivo. Se `/apply-method` non si carica nella sessione del progetto: riga nel suo `CLAUDE.md` «Direttive: repo Internal-method/internal_system, skill `.claude/skills/internal-system/`».
