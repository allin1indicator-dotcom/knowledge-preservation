# Dashboard di progetto
> Una pagina per idea-progetto, generata a fine Flusso 4D (completo o con aree saltate). Artefatto privato; il repo del progetto resta la fonte.

## Contenuto
1. **Sintesi:** obiettivo, parti, stato del Flusso 4D (campi completi / dedotti / non completati).
2. **Mercato:** da definire (campi da stabilire con Rich, Luca e Luigi prima di costruirli; fino ad allora la sezione dice «da definire», non si inventano dati).
3. **Conflitti e lacune:** con altre schede, con il metodo e con gli obiettivi (come «Domande di conflitto» in `rules/ideas.md`).
4. **Revisione critica:** solo su richiesta (è il passaggio più costoso); richiesta esplicita a Claude di cercare ciò che chi sviluppa non ha considerato (insight, rischi, alternative), in una sezione a parte con il motivo di ogni punto.
5. **Checklist per categorie:** passi per completare il progetto, con ID per categoria come in `ROADMAP.md`. Le chat di lavoro possono aprire nuovi punti; ogni punto si chiude con la sua PR.

## Repo del progetto
- **Esiste:** la persona dà il link; si applica `/apply-method`, si migliora dove possibile e si importano le informazioni già presenti (lacune e conflitti diventano voci della checklist).
- **Non esiste:** chiedi di crearlo; poi si aggancia applicando le regole di internal_system e si aggiunge a `progetti/` nel database.

## Chi vede cosa
Da definire con la pagina (dashboard-03): il modello di accessi della vecchia Hub (`accesso`, una pagina per persona) è stato tolto con metodo-23.

## Chi la usa
I partecipanti usano la pagina dello spazio condiviso «Project manager» (skill `dashboard-database`). Un'area dedicata al cliente è rinviata a dopo l'MVP.

## Esporta PDF per il cliente
Pulsante «Esporta PDF» nella pagina: stato del progetto (sintesi, checklist aperta e chiusa, ultime voci del diario), senza «Conflitti e lacune» né «Revisione critica». Lo scarica lo sviluppatore e lo invia lui. Costo in token: zero (foglio di stampa del browser, «Stampa → Salva come PDF» anche su iPad; nessuna chiamata a Claude).

## Zona idee (nella pagina)
Non scrive nel repo e non chiama Claude. Campo di testo, scelta «commento» o «idea-progetto», pulsante «Copia»: compone la richiesta da incollare in chat (`Progetto: <slug> · Tipo: <…> · Testo: <…>`). La chat segue `rules/ideas.md`: commento → voce in checklist; idea-progetto → `/tidy` → scheda → Flusso 4D.

## Prima di costruire la pagina (dashboard-03): misura dei token
- Una sola misura (solo «dopo»): in questo caso non esiste un «prima» da confrontare; la domanda è il costo assoluto. Deroga alla «Prova A/B» di `adopt.md` (che chiede A/B).
- Idea: scheda 002. Una sessione nuova: `/tidy` → 4D → dati della pagina; poi skill `explain-usage` e annotare i token separati per le tre fasi, per vedere dove pesa.
- Tetto: lo fissa Rich prima della sessione e lo scrive nel CHANGELOG; se il costo lo supera, ci si ferma e si decide se il progetto ha senso così.
- Esito: una riga nel CHANGELOG (`Token: <fase> X, … (compito: idea 002)`). Solo con esito accettato si costruisce la pagina; pagina e PDF sono generati da script sui dati, senza token.
