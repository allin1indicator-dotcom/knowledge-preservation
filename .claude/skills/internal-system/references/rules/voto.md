# Come si vota (`voto`, `fit`, `formato`, `efficienza`)
> Criterio unico per chiunque voti: schede e opzioni di «confronta». Si vota leggendo l'elemento, mai i voti di altri. 100 = la cosa migliore che si possa offrire per l'obiettivo attuale. `efficienza`, tetto d'uso, direzione automatica, priorità e convenienza li calcola `direction.py` (`references/dashboard/`, nella build): nessun valutatore li vota.

## Ancore (valgono per ogni dimensione)
| Punti | Significa | Prova scritta nel motivo |
|---|---|---|
| 100 | la migliore offerta per l'obiettivo attuale | l'alternativa migliore scartata e perché perde |
| 95 | nessun difetto che cambierebbe una scelta o un'azione | il difetto più grande rimasto e perché non vale correggerlo |
| 90 | solo difetti minori | l'elenco dei difetti minori |
| 85 | un difetto concreto, con correzione nota | il difetto e la correzione |
| 70 | utile, con difetti che costano (passaggi, ambiguità, buchi) | i difetti |
| 50 | dubbio: da accorpare, correggere o spostare | dove o come |
| < 35 | da togliere | perché |

- I valori intermedi stanno tra due ancore. Un voto senza la prova della sua fascia scende all'ancora inferiore.

## `voto` = valore proprio
- **Domande:** fa ciò che promette? È verificabile (test, uso reale, screenshot)? Quanto costa in passaggi e manutenzione (i token li misura `efficienza`)? Funzionerebbe in un altro progetto? Esiste un'alternativa nota migliore?
- **Interfaccia:** conta la logica di esistenza: serve, sta nel posto giusto, non si sostituisce con meno.
- **Tetti:** alternativa nota migliore e applicabile → 80 · non fa ciò che promette → 50. Il tetto d'uso non lo applica il valutatore (sotto).

## Tetto d'uso
- **Uso reale** = almeno un uso con esito controllato. Prova: campo `uso` dell'unità in `docs/schede.json` o `docs/mappa.json` (PR, riga di `log` o test con esito).
- Il valutatore vota il valore senza tetto; lo script usa min(`voto`, 85) finché manca la prova. Al valutatore a freddo la prova si passa come fatto (riga «Uso:»), mai come voto.
- I voti già dati con il tetto applicato (motivo «tetto uso…», es. `ChatGPT/VOTI_regole_20261217.json`) valgono 85 finché non si rivotano.

## `fit` = coerenza con la visione del progetto
- Riferimento: l'«Obiettivo attivo» e il Brief di `ROADMAP.md`; per l'obiettivo del progetto stesso, ciò che la persona ha chiesto (profilo, decisioni). Si ricalcola a `/close-session`.
- **Controlli, in ordine:**
  1. **Usata?** La applica un flusso attivo (CLAUDE.md, skill in uso, dashboard, `/close-session`, `run-task`); solo citata → al massimo 50.
  2. **Doppione** di un altro file → al massimo 60 (al file da tenere il voto pieno).
  3. **Superata:** contraddice CLAUDE.md, una decisione in `docs/decisions/` o il database (`0008`) → al massimo 30.
  4. **Fuori progetto** (LiquiRaid, bot Discord) → al massimo 30. Eccezione: un principio applicato oggi si vota per l'uso, motivo «da spostare».
  5. **File citato che non esiste più** → al massimo 30.
  6. **Non serve** né l'«Obiettivo attivo» né l'«Obiettivo ora» → al massimo 70.

## `formato` = forma
- **Aspetti:** chiarezza (si capisce in una lettura, un solo significato) · completezza (copre i casi del suo compito, senza rimandi rotti) · densità (nessuna parola si toglie senza perdere qualcosa) · categorizzazione (nome, parole e posizione dicono esattamente cos'è).
- **Interfaccia:** sembra reale, ha profondità, combacia con lo sfondo, dimensione e proporzioni giuste; si verifica con uno screenshot.
- **Tetti:** un aspetto mancante → 80 · testo ripetuto qui o in un altro file → 60.

## `efficienza` = token per uso
- **Token per uso** = parole che il modello legge per applicare l'unità (testo, file che il suo uso obbliga ad aprire, prompt che genera) × 1,5 × frequenza.
- **Frequenza**, dalla posizione, mai dichiarata: ogni sessione (CLAUDE.md, output degli hook, descrizione di una skill) 1 · su richiesta (corpo di una skill, `references/`, prompt della dashboard) 0,2 · eseguita da uno script 0. Skill: descrizione × 1 + corpo × 0,2.

| Token per uso | 0 | ≤ 300 | ≤ 1.000 | ≤ 3.000 | ≤ 10.000 | ≤ 30.000 | oltre |
|---|---|---|---|---|---|---|---|
| `efficienza` | 100 | 95 | 90 | 80 | 65 | 45 | 25 |

- Tra due ancore: interpolazione lineare, per difetto.
- «—» per le unità che non passano testo a un modello (pagine e pulsanti senza prompt, dati): il punteggio è la media dei tre.
- Si alza togliendo ripetizioni o spostando il lavoro a uno script, mai tagliando contenuto (`efficiency.md`; limite delle C in `confronta.md`, passo 5).

## Direzione automatica
- Sulla dimensione più bassa (a parità: voto, fit, formato, efficienza): «<dimensione> da <a> a ≥ 90: <motivo>», con il motivo già scritto (`nota` della scheda o della mappa, motivo di ChatGPT). Minimo già ≥ 90 → traguardo «punteggio ≥ 95» sulla stessa dimensione.
- Unico blocco il tetto d'uso → «verifica in uso: usala in un caso reale e scrivi la prova in `uso`» (zero token).
- Solo per le unità che non sono E; non si salva (`confronta.md`, «Direzione»).

## Uso
- **Punteggio** = media di voto, fit, formato ed efficienza (dei tre se efficienza «—»), arrotondata per difetto; **minimo** = la dimensione più bassa.
- **Distanza** = max(95 − punteggio, 90 − minimo, 0).
- **Stati:** punteggio ≥ 95 con minimo ≥ 90 e conferma a freddo → E «locked» · altrimenti ≥ 85 → A · < 85 → ciclo completo di «confronta».
- **Proposta della scheda, sul minimo:** ≥ 70 tieni · 35-69 ricategorizza · < 35 elimina.
- **Motivo:** una riga che nomina il controllo o il tetto usato e porta la prova della fascia.
- **Disaccordo tra valutatori > 30 punti:** se il file è vecchio rispetto a una decisione, si corregge il file; se il contesto sta solo in chat o nel database, si porta nel repo; in ogni caso si leggono i due motivi prima di scegliere.
- **Database:** schede `voto`, `fit`, `formato`, `uso` (ChatGPT: `voto_gpt`, `fit_gpt`, `formato_gpt`); `efficienza` la scrive la build; task e proposte `voto_a`/`fit_a`, `voto_b`/`fit_b` (direzione), `voto_c`/`fit_c`; formato ed efficienza di task e proposte vanno nel motivo finché non esistono i campi `formato_*` (`metodo-37`).
- **Chi vota:** l'autore dà voto, fit e formato con il motivo; ChatGPT, in cieco e senza tetto d'uso, vota solo le unità che l'autore porta a punteggio 90 o più (le sole che possono diventare E); un terzo parere (Gemini) solo con disaccordo > 30.

## Priorità e convenienza
- **Peso** = 1 + 0,25 × riferimenti (al massimo 8: file tracciati che citano il file dell'unità, `fonte` o `sede`, o, se non ne ha, il suo id tra backtick; esclusi il file stesso, `CHANGELOG.md`, `docs/schede.json`, `docs/mappa.json`, `ChatGPT/`, `docs/backup/`) + 0,5 se l'area è in `obiettivo_ora` di `docs/mappa.json` (si aggiorna con l'«Obiettivo ora» del Brief). Va da 1 a 3,5.
- **Priorità** (= guadagno atteso) = distanza × peso. La sezione «Priorità» della pagina «Mappa» elenca le unità con priorità > 0 in ordine decrescente (a parità: convenienza), con direzione, convenienza e via.
- **Convenienza** (0-100) = min(100, ⌊5 × priorità × 30.000 / costo⌋); costo = 30.000 token (chat one-shot) + parole della `fonte` × 1,5 (senza `fonte`: 2.000 parole). 100 = almeno 20 punti-peso per un ciclo da 30.000 · 50 = pari · < 30 = costo molto più alto del guadagno. (Assunzione: 10 punti-peso valgono un ciclo; si tara dopo 10 cicli one-shot con il costo misurato.)
- **Via:** ≥ 50 → ciclo one-shot · 30-49 → one-shot insieme ad altre unità degli stessi file (la base 30.000 si divide per il numero di unità; la pagina ricalcola sulla selezione) · < 30 → via economica (verifica in uso, script) o attesa.
- Priorità e convenienza non entrano nel punteggio né nello stato.

## Direzione di Rich (niente voti)
- Rich non vota: accetta ciò che il metodo propone come migliore (decisione 2026-12-17, `docs/decisions/cambi-di-decisione.md`). Il suo ingresso è la direzione.
- **Direzione:** facoltativa, in `nota` di `giudizi/<id>`; se manca vale la direzione automatica. Nella pagina «Mappa» il pulsante «Direzione» apre un riquadro grande con il testo; chiuso, non occupa spazio. Resta in bozza finché non c'è `inviata_at`; nessuna chat la esegue da sola.
- **Invio:** «Applica ABCDE» genera il prompt one-shot (`one-shot.md`) per le unità scelte e le segna con `inviata_at` (`auto: true` se la direzione è quella automatica non toccata). Claude applica ABCDE a ciascuna e scrive `gestita_at` ed `esito`; una direzione modificata dopo l'invio torna bozza.
- **Azzeramento:** per ogni unità migliorata (applicata) Claude toglie `rich` e `nota` da `giudizi/<id>` (`__delete__`): si riparte dalla direzione automatica sul nuovo punteggio.
- Il campo `rich` dei vecchi `giudizi/*` resta nel database ma nessuna pagina né script lo legge.
