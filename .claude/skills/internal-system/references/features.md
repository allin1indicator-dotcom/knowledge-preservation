# Features: catalogo delle funzioni di internal_system
> 12 funzioni in 6 gruppi, una riga ciascuna. `/apply-method` le spiega nella lingua della persona e le confronta con l'equivalente del progetto (colonna «Confronta»). I file tengono il nome standard GitHub.

## Maturità
> Voto fisso 0-100 di internal_system, uguale in tutti i report (`render_report.py` lo legge dall'ultima colonna delle tabelle). Criterio: 40 documentata e presente · 30 in uso in questo repo · 30 provata o misurata. Si cambia solo qui, con una riga nel CHANGELOG. La funzione 11 (Adopt) non entra nel confronto. Voti 1, 3, 4, 10: media delle funzioni unite; 6 e 8: provvisori, nuove.

## Profili
**Core** (sempre): Brief (1), Changelog (2), Regole stabili (4). A richiesta, solo se «Quando conviene» è vero:

| Funzione | Quando conviene |
|---|---|
| Voci (3) | più di ~10 voci aperte o ~5 in pausa, voci oltre 80 parole (`items_over_80_words` > 0), voci citate nelle PR |
| Change Rules (5) | PR frequenti o più persone sul repo |
| Idee e 4D (6) | idee da valutare prima di realizzarle |
| Data Check (7) | dati JSON letti da script |
| Misura (8) | si vuole sapere quanto risparmia il metodo |
| Dashboard (9) | due o più progetti da tenere d'occhio |
| Decisioni (10) | decisioni cambiate o repo condivisi tra più persone |
| Automation (12) | gli stessi comandi ripetuti a ogni sessione |

## Funzioni
| # | Funzione | Cosa fa | File | Si invoca | Confronta | Maturità |
|---|---|---|---|---|---|---|
| 1 | **Brief** (stato) | Blocco in testa a `ROADMAP.md`: cos'è, obiettivo, aperto, PR aperta, prossimo passo; dopo un merge `/pending` lo riallinea | `ROADMAP.md` | hook SessionStart; `/pending` dopo un merge | parole lette a inizio sessione; «PR aperta» e «Prossimo passo» | 75 |
| 2 | **Changelog** (stato) | Una voce numerata e datata per PR, uguale alla descrizione | `CHANGELOG.md` | `/close-session` | ultima voce datata; voce = PR | 85 |
| 3 | **Voci** (stato) | ID `<cat>-NN` (cat a parole) mai riusati, dettaglio in `docs/details/<ID>.md` (⚠), standby in `docs/standby.md` non letto a inizio sessione | `ROADMAP.md`, `docs/` | `/close-session` | voci con ID stabile; lunghezza; parole in pausa lette | 70 |
| 4 | **Regole stabili** (stato) | `CLAUDE.md`/`AGENTS.md` breve con rimandi, riga «Errori già fatti» e «Modello»; tetti di token; una chat = un argomento (tabella «Chat») | `CLAUDE.md`, `chat-topics.md` | letto a ogni sessione | parole del file; rimandi; tetti; elenco chat | 70 |
| 5 | **Change Rules** (stato) | Una PR = un argomento, in bozza al primo commit, con «Verificato / Non verificato» | `.github/pull_request_template.md`, `method.md` («Una PR») | `/pending` | template presente; PR recenti lo seguono | 75 |
| 6 | **Idee e 4D** (idee) | Scheda per idea con voto 0-100 e stati; flusso Delegation → Description → Discernment → Diligence prima di realizzare | `docs/ideas/`, `4d/`, `rules/ideas.md` | `/tidy`, `/develop-idea` | schede con stato e voto; brief per idea | 60 |
| 7 | **Data Check** (validazione) | Dati JSON con schema e asserzioni che fermano lo script | `references/schema/` | `validate.py adozione <file>` | file con schema; validazione che si ferma | 65 |
| 8 | **Misura** (validazione) | Parole e token a inizio sessione; prova A/B prima/dopo | `measure/measure.py`, `adopt.md` («Prova A/B») | `measure.py <repo>`; `explain-usage` | metriche presenti; prova fatta | 60 |
| 9 | **Dashboard** (dashboard) | Pagina «Le mie cose» (personale) e «Project manager» (condiviso): task, proposte, schede Repo/Skill/Regole dal database | artefatti, skill `dashboard-database`, `dashboard/build_schede.py` | `run-task`, `/close-session` | task con «Fatto quando»; schede rigenerate | 75 |
| 10 | **Decisioni** (stato) | Una decisione per file, registro «Cambi di decisione» con valore precedente | `docs/decisions/`, `rules/` | a mano | ADR presenti; cambi tracciati; regole di decisione | 70 |
| 11 | **Adopt** (adozione) | Applica le direttive a un progetto esistente solo con conferma; stato in `docs/adozione.md` | `adopt.md`, `adopt/` | `/apply-method` | `docs/adozione.md` con righe allineate | 70 |
| 12 | **Automation** (adozione) | Skill con comando e hook di avvio e fine sessione | `.claude/skills/`, `.claude/settings.json` | `/pending`, `/close-session`, `/learn` | skill e hook presenti | 75 |

## Varianti ammesse
> Dai report di adozione (Citozeatec, LVSF, LiquiRaid). Un progetto che le ha già non è in conflitto (`adopt.md`).
- **Voci (3):** voci «ferme» distinte da «in attesa di una persona»; cartella dei dettagli configurabile (`docs/details`, `docs/dettagli`, `note/`); nomi parlanti al posto di `<CAT>-NN`.
- **Decisioni (10):** riga «prova», «chi» e data; approvatore esterno (cliente, legale).
- **Change Rules (5):** «Verificato / Non verificato» anche senza PR (nel diario).
- **Regole stabili (4):** un solo file di regole, l'altro rimanda; «parole semplici prima della brevità» per chi non è tecnico.
- **Data Check (7):** asserzioni che fermano lo script (es. una sostituzione deve trovare il testo una sola volta).
- **Rinviata:** hook di promemoria a ogni cambio di stato (l'uscita finisce nel contesto e costa a ogni passaggio): da rivalutare con MSR-02.

## Tolte dal catalogo (v. 16 funzioni)
Status Sync → in Brief; Item IDs, Detail Pages, Parking Lot → in Voci; Standing Rules, Token Saver, One chat = one topic → in Regole stabili; Decision Log e Who Decides → in Decisioni. Idee e 4D e Misura erano fuori catalogo, ora dentro.
