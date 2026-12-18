# Idee: valutazione e sviluppo su richiesta
> Nessuna routine: Claude lo fa in chat quando la persona lo chiede, con il repo collegato. Una sola idea per richiesta.

**Due tipi di idea**
- **Commento:** modifica di un dettaglio o implementazione in un progetto esistente. Non è una scheda: diventa una voce nella checklist di quel progetto (`ROADMAP.md` o `progetto.md`, vedi `dashboard/progetto.md`).
- **Idea-progetto:** serve valutazione e sviluppo. Percorso: la persona scrive le frasi → `/tidy` → riassunto riordinato → ok → scheda `docs/ideas/NNN-slug.md` (stato `nuova`, cioè «da sviluppare») → **Flusso 4D** compilato in automatico da ciò che la scheda dice (`4d/flusso.md`, «Dall'idea riordinata»). Il passaggio al 4D non cambia `stato`.

**«Valuta idea NNN»** (stato `nuova`): leggi la scheda e confrontala con le altre per sovrapposizioni. In «Report»: punti di forza, rischi, costo/tempo stimato, cosa esiste già. Voto 0-100 (utilità × fattibilità con le risorse di chi propone; penalizza sovrapposizioni e perfezionismo) con motivo in una riga. Imposta `voto`, `stato: valutata`, riga in «Storico stati».

**«Sviluppa idea NNN»** (stato `approvata`):
1. Scrivi le «Domande di conflitto» (con altre idee, con il metodo, con gli obiettivi; numerate, con una proposta di risposta per ciascuna).
2. Se le risposte ci sono, applica le raccomandazioni, compila «Raccomandazioni applicate» e «Idea sviluppata», imposta `stato: sviluppata`. Se mancano, resta `approvata`.

Poi aggiorna `docs/ideas/INDEX.md` e `CHANGELOG.md`.

**Limiti**
- `stato` diventa `approvata`, `ok-finale`, `in-realizzazione` o `scartata` solo su ok in chat di uno qualsiasi tra Rich, Luca e Luigi («approvo idea NNN», «ok finale NNN»).
- Non toccare schede `standby`, `scartata`, `ok-finale`, `in-realizzazione`.
- Non realizzare nulla prima di `ok-finale`.
