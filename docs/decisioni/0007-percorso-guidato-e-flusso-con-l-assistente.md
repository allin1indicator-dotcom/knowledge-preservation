# 0007: percorso guidato, flusso con l'assistente e metodo di lavoro

Data: 2026-12-17 · Stato: attiva

## Contesto
La prima prova da telefono con una persona vera ha mostrato che la pagina unica della sessione (domande, registrazione, trascrizione, estrazione, barra) era dispersiva: chi la apre per la prima volta non sa «cosa faccio adesso». L'app è usata soprattutto da chi conduce l'intervista, con il telefono in mano; il narratore non la tocca.

## Decisione (cosa c'è oggi e perché)
- **«Cosa fare ora»**: un solo passo successivo, calcolato dallo stato (`app/js/nextstep.js`, con test). Compare in Persone, nella scheda persona e nella sessione; nel testo viene dopo le poche righe da leggere e prima dei dettagli.
- **Sessione a modalità**: `#session/<id>` (scelta), `/live` (Intervista), `/after[/<passo>]` (Dopo l'intervista), `/all` (Vista completa, la pagina di prima). Un'unica interfaccia adattiva, niente scelta telefono/computer all'avvio.
- **Intervista**: una domanda grande per volta, barra azioni fissa in basso (pulsanti ≥ 44 px), modalità concentrata (menu e banner nascosti, fascia rossa e timer grande mentre si registra), 3 domande aperte da toccare; da 1000 px colonna laterale con la lista. I salti sono disattivati durante la registrazione. Dopo ogni risposta: schermata «Risposta salvata» con ascolto, **Aggiungi** (altra registrazione), **Rifai** (nuova versione; la precedente diventa «prova», con «Annulla»), **Elimina** (3 passaggi, sotto «Altro…»), **Avanti: domanda N**. Niente sovrascritture: gli originali non si modificano (invariante).
- **Consenso**: schermata dedicata `#person/<id>/consent/<ritorno>` con i 7 consensi, «Salva e continua» torna da dove si veniva. Scheda persona snella; Profilo, Piano e domande, Altro (conoscenza, libro, **Elimina persona** in «Azioni delicate») in schermate proprie. Barra in alto: su telefono «Altro ▾».
- **Dopo l'intervista**, 6 passi con chi agisce (App / Assistente / Tu): Trascrivi → Correggi con l'assistente → Rivedi dubbi e nomi → Estrai la conoscenza → Rivedi gli elementi → Libro e backup. Due giri con l'assistente, in mezzo la revisione dell'utente. L'unione dei due giri in uno è stata scartata (risposta più lunga e fragile, si perde la revisione dei dubbi).
- **Revisione di dubbi e nomi**: «Whisper ha sentito X → l'AI propone Y», «Sì, è Y» / «No, si dice…» (la parola scritta dall'utente è il campo `correction` dell'elemento, con storia: chi, quando, stato precedente) / «Da chiedere al narratore». Il testo dell'AI (`ai_interpretation`) non si modifica mai. Aggiornamento solo della riga toccata, «Testo corretto» chiuso, «Tutti giusti» a due tocchi.
- **Le correzioni tornano nei prompt, calcolate e non scritte nel profilo** (`collectKnownNames`): nei NOMI NOTI come «Adda (sentito «Ata»)». Un pulsante esplicito nella scheda persona le aggiunge ai «nomi da riconoscere».
- **Estrazione dal testo rivisto** (giro 2): `applyReview` applica le correzioni dell'utente alla sola copia inviata; i codici `R1-s2` si traducono in trascrizione e segmento; la citazione verbatim nel testo rivisto è tenuta con `quote_basis: reviewed_text`, altrimenti resta `unverified_quote`; ogni elemento ha `origin.basis` (versione, correzioni applicate). Elementi sempre `ai_interpretation`, da rivedere.
- **Prompt**: tono gentile ma con 5 regole di formato fisse (un solo blocco, titoli esatti, `bozza | ipotesi | perché`, codici segmento, riga finale); «UN SOLO blocco di codice» ripetuto in fondo (senza, ChatGPT risponde in chat e la copia si sporca: barre `\`, `&#x20;`); il lettore JSON tollera comunque quei segni; pulsante «Copia la frase da inviare all'assistente» come ripiego. Fonte unica `app/js/prompts.js`, il kit si rigenera con `npm run kit` (+ `npm run kit:pdf`).
- **Domande senza doppioni**: niente quota «15-25», «solo nuove, al massimo 12, una per tema, controlla e unisci»; il prompt riceve anche GIÀ CHIESTE e GIÀ NEL PIANO; all'import `dedupe.js` (parole in comune ≥ 60 %) scarta i quasi-uguali e li mostra con «Aggiungi comunque» (mai scarti silenziosi). Il campo `tema` è stato scartato: cambia parole a ogni giro. I doppioni semantici li ferma il prompt, non il filtro.
- **Guida a strisce** in basso (`app/js/tips.js`, un solo file con i testi, test di copertura): «Ho capito» ricordato in `localStorage`, «Sono perso?» (cosa fare ora, rivedi il suggerimento, Guida), spegnibile e riattivabile da Impostazioni.
- **Robustezza**: il service worker bypassa la cache HTTP (moduli nuovi e vecchi mescolati bloccavano su «Caricamento…»); se il codice non parte compare «L'app non si è caricata» con «Riprova» / «Ripristina l'app» (i dati non si toccano) e il messaggio d'errore. Niente regex con lookbehind (Safari < 16.4).

## Metodo di lavoro con le chat (deciso da Rich)
1. Richieste a Sonnet: descrive com'è ora (A, con voto), valuta la proposta di Rich (B) e offre la sua C.
2. Opus come revisore **solo se serve**: per scelte di dati, invarianti e prompt (là ha dato valore: campo `correction`, calcolo dei nomi noti invece di scriverli nel profilo, tolta la quota di domande, estrazione dal testo rivisto). Per scrittura di testi e interfaccia non serve.
3. Dopo l'ok si esegue, si chiude con `npm test` verde, voce in `CHANGELOG.md`, «Prossimo passo» aggiornato, commit e push su `main`.

## Aperto
Vedi «Prossimo passo» in `docs/stato-e-limiti.md`.
