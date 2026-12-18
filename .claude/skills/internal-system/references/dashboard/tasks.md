# Dashboard task (dashboard-02)
> **L'artefatto è l'unica fonte** della pagina (slug in `artifact.md`) e il suo database è l'unica fonte di task, proposte, regole, progetti, persone e identità: ogni modifica vale subito per tutti. Nel repo non c'è nessuna copia della pagina: restano le skill e CLAUDE.md. La pagina si modifica nell'artefatto (`edit_version`). Come leggere e scrivere il database: skill `dashboard-database`; come eseguire una task: skill `run-task`.

## Schede
Sopra le schede, **stato dei progetti**: una carta per progetto (barra chiuse/aperte/sospese, % chiuse, conflitti, lacune, proposte). Toccando il titolo di un progetto la carta si espande nel suo riquadro (3 colonne fisse; 1 sotto i 560 px) e mostra le task aperte per persona.
Schede (solo ambito `pm`, tranne Internal System): Home («Per te») · Progetti · Decisioni · Da rivedere (coda di conferme + controlli) · Persone · Briefing (Prossima call + archivio) · Internal System (ambito `is`, solo Rich modifica). Le conferme (R1-R3) le applica la pagina leggendo `ambito` dal database; si conferma solo per sé stessi. Idee, ROADMAP e PR non sono nella pagina viva.
- **Progetti:** elenco di cartelle; toccando un progetto si aprono le sue task (anche loro a tendina: titolo, chi l'ha presa e un tag per ogni lacuna/conflitto/idea aperti; i dettagli con «Prendo io» (scrive `esec`), segnalazioni `tag`, stato, issue, «Copia prompt» (`/run-task <ID> (titolo)`; il resto lo legge la skill dal database), «Esegui in chat» (`claude.ai/new?q=` con lo stesso prompt), «Apri Claude Code ↗», «Chiudi» con esito obbligatorio scritto nel `log`, «Elimina» a doppio tocco). Task raggruppate per categoria, con ricerca per ID o testo. Dentro ogni progetto: «+ Aggiungi» (titolo e categoria da menu a tendina) e «Repo». In fondo «+ Progetto» (nome, repo facoltativo). Filtri per stato e persona.
- **Schema:** per area (categorie), lo stato valido attuale: decisioni e punti fermi `valida`; superati e da confermare esclusi; conteggio task aperte e punti da confermare.
- **Briefing:** un elemento per call importata (`/import-briefing`): titolo, data, canale, partecipanti, conteggio per tipo e punti aperti; toccandolo si apre il riassunto e **solo i punti di quel briefing**, raggruppati per tipo (tipi liberi da `tipi/`), con chi, minuto, origine (detto/letto da AI) e dove sono finiti (proposta, issue, EFF). Filtri: tipo, «Solo aperti»; «Segna risolto» sulle domande/conflitti aperti.
- **Da rivedere:** task proposte dalle AI con la fonte (es. call 8/12). ✅ crea la task, ❌ chiede il motivo e la scarta. Decide chiunque. Niente task automatiche.
- **Idee, ROADMAP, PR:** sola lettura, dalle collezioni `idee`, `roadmap`, `pr` (zero token per leggerle). Idee: elenco per ID con stato, voto, filtro per stato e scheda a tendina. ROADMAP: sezioni a tendina (Brief e Adesso aperte). PR: aperte o tutte, link a GitHub.
- **Attività:** registro di chi ha fatto cosa, letto dalla collezione `log` (`by`, `at`, `what`, `target`); sola lettura, più recenti in alto (max 200). Filtri: membro, progetto (dalla task in `target`), periodo (7 giorni, 30 giorni, tutto).
- **Regole:** elenco da database; aggiungi (obbligo, divieto, regola), modifica, elimina. Fonte delle regole IS: `docs/regole.md` (il database è il mirror).
- **Membri:** persone, AI e strumenti (aggiungi) e, per il proprietario, gli account da collegare a una persona.

## Identità
L'email degli account **non arriva** alla pagina (artefatto con ospiti esterni): non è utilizzabile. Ogni account nuovo viene registrato come «visto» (`identities`); il proprietario lo collega a una persona dalla scheda Membri («= Nome») e può scollegarlo. Chi non è collegato è in sola lettura e vede un codice di 8 caratteri.

## Database
`tasks`, `proposals`, `progetti`, `regole`, `persone`, `log`, `briefing`, `punti`, `tipi` (scrive ogni Editor collegato), `members` (solo proprietario), `identities/{self}`. Formati e regole di scrittura: skill `dashboard-database`.

## Prima pubblicazione di un progetto nuovo
Seed con `db_write` (una volta) di `progetti`, `regole`, `persone`; poi la pagina si pubblica nell'artefatto. Aggiungere un progetto dopo: dalla scheda Membri o con la skill `dashboard-database` (nome e repo bastano). Un progetto senza repo funziona uguale; l'Hub lo salta.

## Scelte note
`prompt()`/`confirm()` non funzionano nell'artefatto: la pagina usa una riga di input in basso e il doppio tocco.
