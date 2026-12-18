---
name: develop-idea
description: Guida il flusso 4D (Delegation, Description, Discernment, Diligence) su un'idea o progetto
argument-hint: <slug o descrizione dell'idea>
---

Applica il flusso 4D a: $ARGUMENTS

0. Se l'idea qui sopra è vuota, chiedi su quale lavorare: proponi le schede di `docs/ideas/INDEX.md` e le cartelle in `projects/`, più «nuova idea».
0b. Se esiste la scheda `docs/ideas/<NNN-slug>.md`, compila prima dai suoi contenuti tutti i campi possibili (marcati «dedotto») e raccogli il resto in «Da chiedere»: vedi «Dall'idea riordinata» in `4d/flusso.md`. Chiedi solo ciò che manca; con «salta» lascia l'area non completata. A fine flusso genera la dashboard di progetto (`dashboard/progetto.md`).
1. Leggi `.claude/skills/internal-system/references/4d/flusso.md` e le regole del passo corrente in `.claude/skills/internal-system/references/4d/`.
2. Se `projects/<slug>/brief.md` esiste, riprendi dal primo passo non compilato. Altrimenti crealo.
3. Un passo alla volta, nell'ordine Delegation → Description → Discernment → Diligence. Per ogni passo: poni le «Domande» del file del passo in un unico modulo di scelta (`method.md`), poi scrivi le risposte in `brief.md`.
4. Fine passo 2: produci il prompt finale (contesto, compito, formato, passi, ruolo, «pensa prima di rispondere») nella sezione `## Prompt di lavoro`.
5. File in contrasto o risposta in conflitto con quanto già deciso: `method.md`, «Inizio». Azioni solo umane: voce in `ROADMAP.md` con il nome della persona in «Chi».
6. Dopo ogni passo: commit e push (`CLAUDE.md`).
7. Formato di `brief.md`, indice (da 5 progetti) e regole di prompting: `4d/flusso.md`, «Regole» (direttive in `rules/directives.md`, checklist in `4d/description.md`).

Italiano. Chi lavora usa solo iPad: niente istruzioni da terminale.
