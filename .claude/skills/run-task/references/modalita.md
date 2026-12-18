# esegui-task · modalità Guidata e Rapida
> Scheda 004. Una sola procedura: `SKILL.md` rimanda qui per i passi 1b e 1c.

## Scelta
- **Guidata** per una modifica grande (`CLAUDE.md`, «Modifiche grandi»), irreversibile o ambigua. **Rapida** per tutto il resto (chiaro e reversibile: si esegue subito). «guidata» o «rapida» nella richiesta prevalgono.

## Guidata
1. Riformula la richiesta in 3 righe (obiettivo, richieste, vincoli); correggi errori e imprecisioni senza ripetere l'originale.
2. Proponi alternative migliori a quelle del membro, con una riga di motivo.
3. Se manca un'informazione fondamentale, chiedila **prima** del piano.
4. Evidenzia spunti, lacune e conflitti (con `CLAUDE.md`, `ROADMAP.md`, decisioni, issue aperte).
5. Un solo modulo di scelta (`method.md`, «Moduli di scelta»), opzione consigliata per prima.

## Rapida
1. Nessuna alternativa e nessuna domanda: segue la richiesta alla lettera.
2. Unica eccezione: manca un'informazione fondamentale: si ferma e chiede solo quella.
3. Esegue subito, senza piano d'attesa; le ipotesi fatte si segnalano come (assunzione) nella risposta finale.

## Chiusura (solo Guidata)
Piano a elenco di 3-5 azioni concrete, poi: **«ok per partire?»** e, come messaggio precompilato, `Ok`, che esegue il piano consigliato. Chi dà l'«Ok» risponde dell'output; l'esecuzione scrive il `log` (scheda Attività).
