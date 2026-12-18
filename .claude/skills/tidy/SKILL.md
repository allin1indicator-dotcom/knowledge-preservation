---
name: tidy
description: Riordina un messaggio lungo, dettato o con più richieste mescolate in poche righe, smista ogni richiesta (risposta, task, regola, idea) e procede subito se è chiaro; trigger «tidy»
argument-hint: <testo, o slug di una scheda in docs/ideas/>
---
Testo da riordinare: $ARGUMENTS

Scopo: lavorare su una versione chiara del messaggio, non sull'originale. Si risparmia nei turni dopo (nessuno reinterpreta il testo) e nei lavori da rifare; leggere il messaggio costa comunque.

## Quando
- La persona scrive «tidy» o `/tidy`.
- Da sola, senza essere chiamata: messaggio oltre ~120 parole, dettato a voce, frasi spezzate o più richieste intrecciate.
- Non per messaggi chiari: si esegue e basta.

## Passi
1. **Riscrittura** in 3-6 righe, più corta dell'originale e senza ripeterlo:
   - **Obiettivo:** una riga.
   - **Richieste:** una per punto, nell'ordine di esecuzione, ciascuna con la sua **destinazione**: risposta · task esistente `<ID>` · nuova task `<cat>` (`chat-topics.md`, «Fuori tema») · modifica di regola (`docs/decisions/cambi-di-decisione.md`) · idea da valutare (scheda, `rules/ideas.md`).
   - **Vincoli** e **output atteso**, solo se il messaggio ne ha.
2. **Conflitti:** solo con le fonti che la richiesta tocca (`CLAUDE.md`, Brief di `ROADMAP.md`, la task o la decisione citata); niente letture larghe. Per ognuno: le due parti in poche parole e la lettura consigliata con «confronta». Nessuno: «Nessun conflitto».
3. **Procedi o fermati:**
   - chiaro e reversibile → mostra la riscrittura ed esegui subito, nella stessa risposta;
   - ambiguo, costoso o irreversibile → un solo modulo di scelta (`method.md`, «Moduli di scelta»), opzione consigliata per prima, solo sui punti che cambiano il risultato; poi fermati.
4. **Dopo:** si lavora sulla riscrittura, mai sull'originale. Se la persona corregge, aggiorna la riscrittura in una riga. Una richiesta che diventa task porta la riscrittura come `riassunto`; un'idea-progetto diventa scheda in `docs/ideas/` e continua con `/develop-idea`.
