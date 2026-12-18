# Metodo di lavoro
> Repo = unica fonte del progetto. Inizio sessione: leggi il blocco «Brief» di `ROADMAP.md` (tetto nel template); le voci complete solo per l'ID su cui si lavora. Decisioni stabili: `docs/decisions/`.

## Regole
- **Inizio:** (Brief e `git status` li stampa l'hook SessionStart di `.claude/settings.json`) prima le richieste della persona; se non ce ne sono, proponi le prossime 1-3 voci di `ROADMAP.md`. Due file in contrasto, o una proposta contro una procedura del metodo: è un conflitto, si segnala e si tratta con «confronta» (`rules/confronta.md`). Azioni solo umane (pubblicare, incollare in una console, spegnere alert): Claude non le esegue, le scrive in `ROADMAP.md` con il nome della persona in «Chi».
- Esplora → Piano → Codice → Commit, con le direttive di `references/rules/directives.md`; modifica importante (soglia in `CLAUDE.md`; anche dati, logica) = piano, ok, poi commit di sicurezza prima del passo successivo.
- **Cambio di decisione:** chi cambia una decisione già scritta aggiunge una riga in `docs/decisions/cambi-di-decisione.md` con valore precedente, nuovo, prova e motivo. Mai una cifra non verificata.
- **Moduli di scelta:** una sola richiesta a scelta multipla (AskUserQuestion; senza: elenco A/B/C), max 4 domande, opzione consigliata per prima. Le altre regole e i comandi rimandano qui.
- **ID per categoria:** `<cat>-NN`, con `cat` una parola minuscola da un elenco chiuso scelto dal progetto (es. `dashboard`, `metodo`, `ricerca-clienti`); sigle vietate, numero successivo libero, mai riusato. Un progetto che migra da altri ID li mappa in `docs/id-map.md`; i vecchi ID restano finché la voce è aperta.
- **Voci brevi:** una voce di `ROADMAP.md` ha obiettivo circa 60 parole e tetto 80, fonte unica di questi numeri (cosa, stato, prossimo passo, chi blocca); il testo completo va in `docs/details/<ID>.md`, senza modifiche. ⚠ in una voce = specifica solo nel dettaglio: leggerlo prima di lavorare. Se la decisione cambia: riga datata in coda al dettaglio, poi la voce e «Brief».
- **Fatto quando:** ogni voce di `ROADMAP.md` e ogni task della dashboard ha una riga «Fatto quando» (criterio verificabile); la voce non si chiude finché non è soddisfatto.
- **Secondo parere:** solo per le modifiche importanti (soglia in `CLAUDE.md`): prima del merge un agente separato, che non ha visto il lavoro, lo rivede e l'esito va in «Verificato / Non verificato».
- **Una PR = un argomento** e una modifica specifica; altri punti solo se necessari a quella modifica e agli ID collegati. Squash merge; massimo 2 PR aperte; branch `<id>-slug`, titolo PR `<ID>: cosa`, PR in bozza al primo commit; ROADMAP, CHANGELOG e ogni decisione approvata (`docs/decisions/`) nello stesso commit del lavoro: niente decisioni lasciate nella chat. Prima di riprendere un branch: aggiornalo da `main`. PR vecchia e in conflitto: chiudila, scrivi l'intento nel suo ID in `ROADMAP.md`, rifalla da `main`. Il corpo della PR ha «Verificato / Non verificato».

## Flusso 4D (prima di realizzare un'idea)
- Delegation → Description → Discernment → Diligence, in serie. Regole e flusso in `references/4d/`; in Claude Code web: `/develop-idea <slug>`.
- Output per idea: `projects/<slug>/brief.md`. Passi 1-2 prima di lavorare, passo 3 dopo ogni output importante, passo 4 prima di condividere.

## Mappa (adattare)
| Percorso | Contenuto |
|---|---|
| `ROADMAP.md` | In testa «Brief»; poi obiettivo, cose aperte D##, cambi di decisione |
| `CHANGELOG.md` | Diario (voce nuova in alto) |
| `docs/decisions/NNNN-titolo.md` | Decisioni stabili, una per file |
| `docs/ideas/` | Una scheda per idea + `INDEX.md` |
| `AGENTS.md` o `CLAUDE.md` | Istruzioni per Claude, brevi: rimandano a questa skill |
