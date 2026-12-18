---
name: learn
description: Estrae da una trascrizione (video o corso) le regole per internal_system, come scheda proposta
argument-hint: <titolo o link del video>
---

Inserisci il video/corso: $ARGUMENTS

1. Se manca la trascrizione, chiedila (incollata in chat). Se mancano titolo, fonte o categoria (`corso-ai`, `tips`, `efficienza`, `github`), chiedili in un unico modulo di scelta (`method.md`, «Moduli di scelta»).
2. Leggi `.claude/skills/internal-system/references/videos/INDEX.md`: prendi l'ID successivo e controlla che le regole non siano già presenti in altre schede o nel metodo; se lo sono, segnalalo.
3. Crea `references/videos/NNN-slug.md` dal modello `_template.md`: concetti con parole tue (non copiare la trascrizione), regole derivate come **proposte**, ognuna con il file in cui si applicherebbe. Stato `proposta`.
4. **Non modificare altri file del metodo.** Il giudizio è di Rich, Luca e Luigi; una regola entra nel metodo solo con l'ok di chi la propone (`docs/decisions/0003`).
5. Aggiorna la riga in `references/videos/INDEX.md`. Commit e push, nello stesso branch del lavoro.
6. Alla persona: l'elenco delle regole proposte, una riga ciascuna con il consiglio tieni/scarta e il motivo.

Italiano.
