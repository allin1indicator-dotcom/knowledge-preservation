# Pendenze del repo
> Si usa quando la persona vuole le pendenze, o quando la persona scrive «pendenze» / «cosa è rimasto in sospeso». Le pendenze si **calcolano** da GitHub e da `ROADMAP.md`: nessun file le elenca, nessuna chat si rilegge.

## Passi
1. **Calcolo (zero token):** `python3 .claude/skills/internal-system/references/hooks/pending.py .` (lo stesso script dell'Action `close-check`). Fa i passi di GitHub (REST, GraphQL non c'è): PR aperte con età, `mergeable_state`, avanti/indietro rispetto a `main`; branch senza PR mai aperta (quelli già passati da una PR si ignorano); riga «PR aperta» di `ROADMAP.md` confrontata con le PR davvero aperte; una proposta per riga:
   - **Merge:** completa e senza conflitti (squash).
   - **Aggiorna da main:** valida ma indietro.
   - **Chiudi e annota:** oltre 3 giorni o in conflitto; l'intento va nel suo ID, poi si rifà da `main`.
   - **Apri PR (bozza):** branch con commit e nessuna PR.
2. **Giudizio (Claude, solo qui):** le righe «Da valutare» e le segnalazioni su `ROADMAP.md`; se la PR citata è unita applica il passo 3 di `session-close.md` e annota nel `CHANGELOG.md`.
3. **Esegui solo con l'ok della persona.** Unica eccezione: aprire in bozza una PR per un branch che non ne ha. Non cancellare branch: il proxy lo blocca e GitHub li elimina dopo il merge. Se lo script non riesce, ripiega su `gh api` a mano (`repos/$REPO/pulls`, `branches`, `compare/main...BRANCH`).

## Regole
- Se le PR aperte superano il massimo di `method.md` («Una PR»), prima si chiudono le pendenze.
- Il lavoro della sessione in corso non è una pendenza: si committa e si pusha subito.
