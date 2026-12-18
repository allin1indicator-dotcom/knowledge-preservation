# Efficiency: stesso risultato, meno passaggi
> **Principio** (ex `method.md`, «Efficienza»): meno passaggi inutili e nessun taglio di contenuto per risparmiare token; chiamate indipendenti in parallelo nello stesso turno; non leggere la memoria né inviare file se non servono. Il secondo parere (`method.md`) si usa quando costa poco rispetto alle correzioni che evita e prevale su questo principio.
> Sezione «Efficiency» di `ROADMAP.md`: ogni procedura corretta ma evitabile, con l'alternativa più snella a parità di risultato. Serve a correggere passaggi inutili o incoerenti della procedura attuale.

1. **Cosa entra:** un passaggio che raggiunge lo scopo ma si poteva evitare o accorciare (clone inutile, rilettura, tentativo che il sistema blocca, controllo doppio). Non entra una preferenza di stile.
2. **Riga:** ID `EFF-NN` (mai riusato) · procedura attuale · alternativa snella · risparmio · stato (`proposta`, `adottata`, `scartata`) · PR di origine.
3. **Risparmio:** a parole (cosa si evita). I token, se indicati, sono stima parole × 1,5 e non si confrontano con `explain-usage` (`adopt.md`, «Prova A/B», regola 5). Un risparmio non provato si scrive «da misurare».
4. **Attivazione automatica:** quando durante il lavoro Claude nota un passaggio evitabile, lo aggiunge come `proposta` nella chiusura (`session-close.md`, passo 6), nella stessa PR del lavoro. Nessun turno in più, nessuna domanda.
5. **Lista a richiesta:** a «efficiency» Claude mostra le righe `proposta` in poche righe.
6. **Ok:** `proposta` → `adottata` solo con l'ok di chi la propone; una voce che cambia il metodo segue la regola di `CLAUDE.md` (ok di chi propone, nel proprio uso). Una voce `adottata` si applica subito e resta come storico breve.
7. **Solo fatti:** si registra ciò che è successo in sessione, non ipotesi. Cosa non verificata → «Non verificato» nella PR.
8. **Errori ripetuti:** un errore che si ripete (o che l'utente deve correggere due volte) entra come riga `proposta` con la regola che lo evita; resta proposta finché chi la propone non dà l'ok (regola 6).
