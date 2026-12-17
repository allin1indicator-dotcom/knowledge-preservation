# 0008: Racconto fedele dal testo rivisto

**Stato:** adottata (2026-12-17); sostituisce in parte 0004 («nessun testo riscritto», riscrittura narrativa rimandata alla fase 4)

## Contesto
Il libro era un elenco di citazioni con riassunto. Lo scopo è un racconto continuo con le parole della persona. Riscrivere con un'AI rischia di inventare fatti, nomi e numeri.

## Opzioni
| | Cosa | Voto | Coerenza con le invarianti |
|---|---|---|---|
| A | Solo citazioni e riassunti (0004) | 62 | 95 |
| B | L'AI riscrive il racconto | 80 | 30 |
| **C** | **Montaggio fedele: l'AI ordina, unisce e taglia solo frasi già riviste; controlli automatici; revisione umana per paragrafo** | **86** | **88** |

## Decisione
C.
- Fonte: i testi corretti e rivisti dall'utente (versioni correnti per risposta), un'unità per paragrafo con codice `S2R3-s1`.
- Capitolo = un'area della banca domande; oltre 2.500 parole di fonti si divide in parti. Si passa solo l'ultimo paragrafo del capitolo precedente (continuità) e i nomi noti, mai un riassunto.
- Formato di risposta a righe: `§ [codici] testo`, `ESCLUSO [codice] motivo`, `FINE`. Senza `FINE` la risposta è rifiutata (troncata).
- Tabella `stories`, solo aggiunte (versioni): `nature: ai_interpretation`, `visibility: private`, per paragrafo `sources` (sessione, trascrizione, segmento), `flags`, `review`, `correction`, `history`. `SCHEMA_VERSION` resta 1; il database del browser passa a versione 2 solo per creare l'archivio.
- `checkStory` segnala (non corregge): paragrafo senza fonte; numeri o anni assenti dalle fonti; nomi assenti dalle fonti e dai nomi noti; più del 15 % di parole nuove; `[?]` sparito; negazioni diverse; lunghezza fuori da 0,5–1,1×; brani non usati e non dichiarati come ESCLUSO.
- La correzione dell'utente per paragrafo vince sul testo dell'AI. Nel libro le citazioni letterali restano in appendice.
- Condivisione: una storia esce dall'archivio per altri destinatari solo se la sua visibilità lo permette e tutti i paragrafi sono rivisti. Oggi non c'è ancora un comando per cambiarla: resta privata.

## Limiti noti
I controlli sono euristici (parole, numeri, nomi): non capiscono il senso. La revisione umana resta obbligatoria. Mai provato con ChatGPT vero.
