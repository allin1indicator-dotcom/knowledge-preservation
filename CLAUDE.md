# CLAUDE.md: knowledge-preservation
- Progetto autonomo (non dipende da Internal System). Documentazione in italiano; codice, nomi e commenti in inglese.
- Priorità: il kit (`kit/`) deve restare utilizzabile senza l'app. Mai far dipendere una raccolta di testimonianze dal software.
- App: HTML/JS statico senza build (`app/`), dati nel browser (IndexedDB), test `npm test` (node:test) e `npm run test:e2e` (Playwright, Chromium).
- Fonti uniche: domande in `app/js/data/question-bank.js`, prompt in `app/js/prompts.js`; `npm run kit` rigenera `kit/02-banca-domande.md` e `kit/prompt/`.
- Invarianti: originali audio mai modificati (SHA-256); ogni elemento di conoscenza ha provenienza; l'AI produce solo `ai_interpretation`; correzioni = nuove versioni, mai cancellazioni silenziose; visibilità predefinita `private`.
- Decisioni in `docs/decisioni/NNNN-slug.md`.

## Metodo di lavoro (principi di Internal System, copiati qui: nessuna dipendenza dal repo Internal System)
- **Confronta:** per ogni richiesta o miglioria, A = com'è ora (file e voto 0-100), B = proposta della persona (voto), C = soluzione migliore con voto più alto; si propone C con raccomandazione. Nessuna domanda senza raccomandazione. Si sceglie sul voto più basso tra valore e coerenza con le invarianti sopra.
- **Direttive:** assunzioni esplicite; dati veri, mai inventati; minimo codice che risolve; modifiche chirurgiche (ogni riga risale alla richiesta); bug = prima un test che lo riproduce; ogni compito a più passi ha un piano `passo → verifica`.
- **Modifiche grandi** (più di 2 file o circa 30 righe riscritte): piano in 3-5 punti e ok prima.
- **Profilo di Rich:** risposte brevi in italiano, solo ciò che cambia; solo iPad (niente terminale: output apribili su iPad); reversibile = esegui subito, irreversibile o costoso = piano e ok.
- **Grafica:** i riferimenti visivi si fanno con ChatGPT (immagini) e si passano qui come specifica; qui si implementano e si verificano con uno screenshot iPad (1194×834).
- **Chat di lavoro:** Sonnet descrive com'è ora (A), valuta la proposta di Rich (B) e offre la sua C; Opus come revisore solo per scelte di dati, invarianti e prompt (non per testi o interfaccia). Il perché delle scelte sta in `docs/decisioni/` (0007 in poi), non nella chat.
- **Chiusura di ogni blocco:** `npm test` verde, voce in `CHANGELOG.md` (in alto, una riga), «Prossimo passo» aggiornato in `docs/stato-e-limiti.md`, commit e push. Niente lavoro non salvato.
