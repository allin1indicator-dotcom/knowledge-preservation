---
name: internal-system
description: Metodo di lavoro per progetti con Claude. Usala per avviare o organizzare un progetto (ROADMAP, CHANGELOG, standby, decisioni), valutare idee con schede e voto 0-100, guidare il flusso 4D, chiudere una sessione o dividere gli argomenti tra le chat.
---

# internal-system

Il repo è la fonte del metodo e del codice; task, regole, progetti e persone stanno nel database della dashboard (decisione `0008`). Lo stato non vive nelle chat. Questa skill dice come organizzarli. Carica solo il riferimento che serve.

## Quando usarla
| Situazione | Leggi |
|---|---|
| Inizio sessione o nuovo progetto | `references/method.md` + `ROADMAP.md` del progetto |
| «chiudi chat», «chiudi», fine blocco, cambio argomento | `references/session-close.md` (o `/close-session`) |
| Nuova idea, voto, approvazione | `references/templates/docs/ideas/NNN-slug.md` + `references/rules/ideas.md` |
| Preparare o rivedere un'idea prima di realizzarla | `references/4d/flusso.md` (o `/develop-idea <slug>`) |
| Messaggio lungo, dettato o con più richieste; frasi sparse o idea da mettere in ordine | `/tidy` («tidy») + `references/rules/ideas.md` |
| Dashboard task: leggere/scrivere task, proposte, regole, progetti, persone | skill `dashboard-database` (`references/dashboard/tasks.md`) |
| Eseguire una task della dashboard con le regole comuni | skill `run-task` |
| Dashboard di un progetto (sintesi, lacune, checklist, chi vede cosa) | `references/dashboard/progetto.md` |
| Quale chat per quale argomento | `references/chat-topics.md` |
| Applicare le direttive a un progetto esistente (solo ciò che la persona conferma) | `references/adopt.md` (o `/apply-method <repo>`) |
| Controllare un file di dati (`adozione.json`, config dei controlli di `build_data.py`) | `references/schema/validate.py <hub\|adozione> <file>` |
| Nome e spiegazione di ogni funzione (IT/EN) | `references/features.md` |
| PR aperte, branch senza PR, voci legate a PR chiuse («pendenze») | `references/open.md` (o `/pending`) |
| Avvisi di lavoro non salvato e PR pendenti (opzionale) | `references/hooks/` (attivazione in `references/adopt.md`) |
| Inserire un video o corso, cercare da dove viene una regola | `references/videos/INDEX.md` (o `/learn <titolo>`) |

## Adottarla in un progetto nuovo
1. Copia `.claude/skills/internal-system/` nel repo (o usa questo repo come template).
2. Copia da `references/templates/` nella radice del progetto: `ROADMAP.md`, `CHANGELOG.md`, `AGENTS.md`, `docs/standby.md`, `docs/decisions/`, `docs/ideas/`.
3. Compila lingua e dispositivo in `AGENTS.md`. Per Claude Code crea `CLAUDE.md` con la sola riga `@AGENTS.md`.

## Regole che valgono sempre
- Piano, commit e push: `CLAUDE.md` (nei progetti adottati `AGENTS.md`). PR e ID: `references/method.md`. Lo `stato:` di un'idea: `references/rules/ideas.md`.
- Si aggiunge al metodo solo ciò che merita.
