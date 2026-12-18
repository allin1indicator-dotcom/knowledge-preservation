# Chat per argomento
> Una chat = un gruppo di task collegate, anche di aree diverse (D9, aggiornata 2026-12-15 con dashboard-19). Lo stato sta nel repo, quindi una chat nuova riparte da `ROADMAP.md` senza riassunti da incollare.

## Regole
- **Titolo della chat:** `<cat>-NN…` (le task trattate). Primo messaggio: il prompt «Esegui selezione» della dashboard o la riga del passo 4 di `references/session-close.md`.
- **Una chat = task collegate:** una o più task scelte con le spunte, anche di aree diverse; l'area resta solo categoria (ID, ordine della lista) (skill `run-task`, ordine per dipendenze); un argomento può occupare più chat, ognuna con il suo checkpoint; una PR per chat (D9).
- **Un argomento ha un solo posto dove vive** (repo o cartella) e una sola riga nella tabella «Chat» di `ROADMAP.md`.
- **Fuori tema:** la chat non diverge. L'argomento diventa una task nello spazio personale o una proposta in quello condiviso (`dashboard-database`, «Task nuove dall'AI») con `cat` = l'area delle task aperte a cui appartiene: confronta il tema con le aree delle task aperte; se nessuna calza, la categoria più vicina dell'elenco chiuso. In chat una riga: «Task (o proposta) `<id>` in `<area>`». Si esegue dalla dashboard insieme alle task a cui è collegata. Un'idea da valutare, non eseguibile, resta una scheda in `docs/ideas/`.
- **Cambio chat:** contesto riletto oltre ~100K token sopra la base (una chat nuova ne costa ~100K), chat deragliata (ripartire è meglio che correggere) o argomento non collegato alle task della chat (soglia e offerte in `references/session-close.md`).
- **Argomento in pausa:** voce nella sezione «Standby» di `ROADMAP.md`; non si apre una chat finché non torna prioritario.
- **Approvazioni** («approvo idea NNN», «ok finale NNN»): nella chat dell'argomento «Idee», con il repo collegato.
- **Decisioni:** appena prese vanno in `ROADMAP.md` o `docs/decisions/`, non restano nella chat.

## Tabella degli argomenti
Si tiene nella sezione «Chat» in fondo a `ROADMAP.md`: argomento, dove vive, stato (attivo / standby), chat o Progetto Claude.
