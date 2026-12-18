# CLAUDE.md: knowledge-preservation
- Progetto autonomo (non dipende da Internal System). Documentazione in italiano; codice, nomi e commenti in inglese.
- Priorità: il kit (`kit/`) deve restare utilizzabile senza l'app. Mai far dipendere una raccolta di testimonianze dal software.
- App: HTML/JS statico senza build (`app/`), dati nel browser (IndexedDB), test `npm test` (node:test) e `npm run test:e2e` (Playwright, Chromium).
- Fonti uniche: domande in `app/js/data/question-bank.js`, prompt in `app/js/prompts.js`; `npm run kit` rigenera `kit/02-banca-domande.md` e `kit/prompt/`.
- Invarianti: originali audio mai modificati (SHA-256); ogni elemento di conoscenza ha provenienza; l'AI produce solo `ai_interpretation`; correzioni = nuove versioni, mai cancellazioni silenziose; visibilità predefinita `private`.
- Decisioni in `docs/decisioni/NNNN-slug.md`.
- Preferenze: risposte brevi in italiano, solo ciò che cambia.
@AGENTS.md
