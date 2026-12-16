# 0004: Il libro della persona come prodotto finale

**Stato:** adottata (2026-12-16); stampa e spedizione rimandate alla fase 4

## Contesto
Scopo ultimo per i clienti: dalle registrazioni a un libro di famiglia (o della persona), digitale o stampato. L'app non aveva una vista leggibile di ciò che la persona ha detto.

## Opzioni
| | Cosa | Voto | Fit |
|---|---|---|---|
| A | Solo `conoscenza/nome.md` nello ZIP | 45 | 85 |
| B | Libro scritto, impaginato, stampato e spedito (es. Amazon) | 55 | 40 |
| **C** | **Vista «Libro» nell'app, capitoli per tema, HTML/PDF; stampa dopo** | **88** | **90** |

## Decisione
C. `app/js/book.js` (funzioni pure) raggruppa gli elementi **rivisti** (confermati o corretti) in capitoli per tema: Ricordi ed esperienze · Persone, luoghi e famiglia · Saperi e mestieri · Idee, valori e lezioni · Fatti e osservazioni · «Da raccontare ancora». Dentro il capitolo: per sessione e tempo.
- Nessun testo riscritto: la citazione letterale è il testo principale, il riassunto rivisto sta sotto; ogni brano ha fonte e «▶ Ascolta».
- Copia «per me» = tutto il rivisto; copia «per la famiglia» = solo elementi resi visibili (consenso rispettato).
- Uscita: HTML salvabile nel cloud (foglio Condividi) e PDF via «Stampa / PDF» del sistema.

## Fuori da questa decisione (fase 4)
Riscrittura narrativa assistita (sempre con revisione umana e testo originale a fianco), impaginazione tipografica, stampa e spedizione tramite un servizio terzo, prezzi (E5).
