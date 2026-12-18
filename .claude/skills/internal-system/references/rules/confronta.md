# Principio «confronta» (metodo ABCDE)
> Sempre attivo, non si chiama. Vale per ogni A: file, regola, skill, contenuto, pagina o pulsante della dashboard, obiettivo del progetto e la sua logica.

**Termini**
- **A** = com'è ora. **B** = direzione: dove A deve andare per migliorare; la dà la persona, è facoltativa, e se manca la deduce uno script. **C** = soluzione che migliora A. **D** = sintesi delle parti migliori delle C. **E** = A che ha passato il cancello, stato «locked».
- **Punteggio** = media di `voto`, `fit`, `formato` ed `efficienza` (criteri e calcolo in `voto.md`), arrotondata per difetto; con efficienza «—» è la media dei tre. **Minimo** = la dimensione più bassa. Si scrivono sempre tutti e due.
- **Convenienza** e **priorità** (`voto.md`) servono solo a ordinare le unità e a scegliere la via: non entrano nel punteggio e non cambiano mai lo stato.
- I punteggi di C e D prima dell'applicazione sono stime («~»). Lo stato dipende solo dai voti dati alla cosa applicata.

**Direzione (B)**
- **Della persona:** campo «Direzione» della pagina «Mappa» (`nota` di `giudizi/<id>`) o ciò che chiede in chat.
- **Automatica:** senza AI, `direction.py` nella build (`voto.md`, «Direzione automatica»). La pagina la precompila; se la persona invia l'unità senza toccarla, vale come sua (`auto: true`).
- **Non è un voto:** inviarla o confermarla non tocca lo stato né il cancello E; è solo l'ingresso del ciclo.

**Ciclo (per ogni A)**
1. Descrivi A: file o posizione e cosa fa in pratica. Voto, fit e formato con un motivo che porti la prova della fascia; efficienza da `direction.py`; punteggio e minimo.
2. Smista A: punteggio ≥ 95 e minimo ≥ 90 → cancello E · altrimenti punteggio ≥ 85 → resta A: proponi in una riga la C migliore (ciclo solo su richiesta; un'unità scelta nel one-shot è una richiesta) · < 85 → passi 3-8.
3. **Direzione:** confrontala con A: quale dimensione deve salire e cosa rischia di scendere. Se è già una modifica concreta, votala come una C.
4. **Obiettivo di C:** risposta densa, senza preamboli, con la lista concreta e completa di ciò che la miglioria deve ottenere, a partire dalla direzione.
5. **C:** al massimo 4, ognuna con i quattro voti (efficienza stimata «~») e il punteggio; entrano solo quelle che superano A di almeno 5 punti, le scartate prendono una riga. Una C che alza l'efficienza abbassando un'altra dimensione entra solo se supera A di 5 punti anche senza efficienza. Fonti, in ordine: video e corsi (`references/videos/INDEX.md`), default GitHub, LiquiRaid solo se scelto (`docs/decisions/0003`).
6. **D:** unisci le parti migliori delle C. D vale almeno la C migliore, altrimenti D = la C migliore. D corregge altre A a punteggio basso solo se stanno negli stessi file (al massimo 2 in tutto); le altre diventano task.
7. **Revisore a freddo** (sotto).
8. **Applicazione:** reversibile, fino a 2 file e circa 30 righe → subito · oltre, irreversibile o costosa → piano `passo → verifica` in 3-5 punti e ok. Non contano i file di registrazione di `session-close.md` (voti in `docs/schede.json` e `docs/mappa.json`, `CHANGELOG.md`, `ROADMAP.md`). Poi rivota la cosa applicata: punteggio < 95 o minimo < 90 → è la nuova A; altrimenti è «candidata E» e va al cancello.

**Stop**
- Al massimo 2 giri per la stessa A in una sessione.
- **Plateau:** se D guadagna meno di 5 punti su A, non si applica (salvo errore da correggere): A resta con il motivo «plateau» e si riapre solo con una direzione nuova o un fatto nuovo.
- **Nessuna C migliore:** se la direzione è una modifica concreta, applicala senza chiedere; altrimenti A resta con il motivo «nessuna C»; sotto 85, dillo in una riga.
- **Non conviene** (convenienza < 30): niente ciclo completo; via economica (verifica in uso, correzione da script) o attesa di altre unità degli stessi file.
- **Unità mai votata:** il passo 1 scrive voti e motivo; la direzione si ricava da lì.

**Revisore a freddo** (criterio di convenienza)
- **Non necessario:** aggiunte isolate, additive e reversibili che non modificano dati o invarianti esistenti, prompt, regole né il comportamento di componenti condivisi. Che una modifica sia nuova o complessa non basta. Si scrive «revisione non necessaria: <motivo>» (campo `revisore` della traccia).
- **Necessario:** solo con un rischio concreto di impatto significativo su dati, invarianti, sicurezza, comportamento condiviso o correttezza del metodo, **e** una revisione indipendente può ragionevolmente cambiare la D o evitare correzioni costose.
- **Costo:** subagente senza contesto ereditato, con il modello e il livello di ragionamento meno costosi sufficienti; Opus alto non è il predefinito.
- **Perimetro:** prompt autocontenuto e limitato alle decisioni da verificare: obiettivo in una riga · A, direzione e C con i punteggi · percorsi dei file · decisione da prendere · vincolo di output «solo la D finale, senza intro né spiegazioni». Il revisore cerca errori, rischi e alternative migliori; non riprogetta ciò che non è in discussione. Lo stesso prompt serve per ChatGPT (blocco «Per ChatGPT», `ChatGPT/README.md`).
- **Esito:** se non trova un miglioramento concreto resta la D dell'autore; si applica la D del revisore solo se è migliore. La revisione non genera lavoro aggiuntivo senza un beneficio giustificato. Il revisore che ha scelto la D non dà la conferma a freddo.

**E (locked)**
- **Cancello:** punteggio ≥ 95 e minimo ≥ 90, nella valutazione dell'autore e in una a freddo data senza vedere l'altra (subagente che non ha scelto la D, ChatGPT con `voto_gpt`/`fit_gpt`/`formato_gpt`); vale la più bassa. Non bastano: il voto dell'autore nella stessa sessione, il voto suggerito dalla pagina, la direzione inviata. Un ciclo, anche one-shot, arriva al massimo a «candidata E».
- **Tetto d'uso:** lo applica lo script e cade con la prova d'uso (`voto.md`, «Tetto d'uso»); il cancello resta: serve anche il punteggio dell'autore ≥ 95 con minimo ≥ 90 senza tetto.
- **Raffinamento:** una E non richiede nuove migliorie; si può raffinare (aggiungere regole interne, riformulare) senza nuovo voto, perché si valuta il contenuto.
- **Ritorno ad A:** quando la E non passa più il cancello, controllato al ricalcolo del fit (`/close-session`) o dopo un difetto trovato in uso: cambia l'«Obiettivo ora», diventa doppione o superata.
- Una direzione su una E apre il ciclo solo se la persona lo chiede; la direzione automatica non esiste per le E.

**MVP v1:** E / (E + A) > 80%.
- **Unità:** una riga delle schede Repo, Skill o Regole · una pagina della dashboard (i suoi pulsanti si votano come A ma contano dentro la pagina, E solo se tutti i suoi elementi votati sono E) · l'obiettivo del progetto · il prompt one-shot e il suo rapporto (`one-shot.md`).
- Le unità mai votate, o senza `formato`, contano come A; escono dal conto solo se tolte (minimo < 35). Elenco delle unità: `docs/mappa.json` (aree e unità fuori dalle schede) più le righe di Repo, Skill e Regole; contatore nella pagina «Mappa».

**Risposta**
- Tabella `| | Cosa | Voto | Fit | Formato | Eff | Punti |` con A, direzione, C, D; poi una riga di raccomandazione e, se serve, il prompt per il revisore. Nessuna domanda senza raccomandazione.
- Nel one-shot: solo il «Rapporto» di `one-shot.md`.
- Per ChatGPT: se nessuna opzione arriva a 90, o la decisione è costosa o irreversibile, la risposta finisce con un blocco «Per ChatGPT» da copiare: repo (`Internal-method/internal_system`, branch `main`), area, A, direzione e C con i voti, file da leggere (`ChatGPT/README.md`, «Revisione»).
- Decisione cambiata → riga in `docs/decisions/cambi-di-decisione.md` (prima, ora, punteggi, motivo).

**Database**
- Task e proposte usano `voto_*`/`fit_*` per A, direzione (`_b`) e C (skill `dashboard-database`); la D va nei campi `_c`.
- `giudizi/<id>`: `nota` = direzione della persona; `auto: true` se è stata inviata quella automatica non toccata; a ciclo chiuso `gestita_at` ed `esito`, più una riga di `log`.
- Efficienza, direzione automatica, peso, priorità e convenienza non si salvano a mano: li calcola `direction.py` nella build.
- Finché mancano i campi `formato_*` e lo stato «locked» (`metodo-37`), formato, efficienza delle opzioni e lock si scrivono nel motivo («F 88», «Ef 90», «locked»).
