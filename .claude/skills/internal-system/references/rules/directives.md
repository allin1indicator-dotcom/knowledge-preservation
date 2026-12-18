# Direttive di lavoro
> Fonte: direttive Karpathy, github.com/multica-ai/andrej-karpathy-skills (MIT, 4 principi di `CLAUDE.md`), più gli Obblighi e i Divieti del flusso 4D (metodo-26). Direttive di lavoro per codice e testi: tendono alla cautela; per task banali vale il giudizio. Entrano anche nel prompt di lavoro di `/develop-idea` (`4d/flusso.md`). Sostituiscono le regole elencate in fondo.

1. **Prima di scrivere:** assunzioni esplicite, segnalate come (assunzione); se manca un'informazione essenziale, chiedi; più interpretazioni = presentale, mai sceglierne una in silenzio; se esiste una via più semplice, dillo.
2. **Dati veri:** non inventare dati, fonti o numeri; per i fatti importanti indica quanto sei sicuro e come verificarli.
3. **Semplicità:** minimo codice o testo che risolve il problema; niente funzioni, astrazioni, configurabilità o aggiunte non richieste; se 200 righe possono essere 50, riscrivi.
4. **Modifiche chirurgiche:** ogni riga modificata risale alla richiesta; niente refactor o ritocchi adiacenti; stile esistente; codice morto preesistente: segnalalo, non rimuoverlo; rimuovi solo gli orfani creati da te.
5. **Obiettivo verificabile:** ogni task a più passi ha un piano `passo → verifica`; bug = prima un test che lo riproduce; si ripete finché la verifica passa.

## Sostituisce
- «Ambiguità: se basta una scelta ragionevole, scegli» (preferenze personali di Rich) → 1.
- «Modifica piccola e reversibile = piano in una riga ed esecuzione» (`method.md`) → 5.
- «Niente perfezionismo» (`README.md`) → 3.
- Obblighi e Divieti di `4d/regole.md` (file tolto con metodo-26) → 1-3; «Non reinserire idee scartate» → `4d/flusso.md`; «formato, lunghezza e lingua» e «un compito alla volta» tolte (ovvia; `chat-topics.md`).
