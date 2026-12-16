# Portare registrazioni e note nell'app

L'app **Knowledge Archive** (cartella `app/`) funziona nel browser (Safari su iPad incluso) e salva tutto **sul dispositivo** (memoria del browser). Nessun dato va su server, salvo quando scegli tu un servizio AI.

## Aprire l'app
Serve un indirizzo web dove è pubblicata (vedi `README.md`, «Pubblicazione»). Su iPad: aprila in Safari → Condividi → **Aggiungi alla schermata Home**. Usa sempre lo stesso browser e lo stesso indirizzo: i dati stanno lì.

## Passi
1. **Persone** → «Nuova persona»: nome, anno e luogo di nascita, luoghi, lavori, saperi, familiari, argomenti da evitare.
2. **Consenso**: nella scheda della persona registra i livelli di consenso (registrare, trascrivere, AI, famiglia, organizzazione, pubblico), come e quando è stato dato.
3. **Piano**: l'app genera il piano di sessioni con domande personalizzate (anno di nascita → eventi storici vissuti; mestiere → domande sul mestiere…). Puoi aggiungere domande tue o generate con Claude (`prompt/preparare-domande.md`).
4. **Sessione** → «Nuova sessione»: data, intervistatore, luogo, argomenti.
5. **Audio**: il modo più semplice è il tasto **● Rispondi** accanto a ogni domanda (un tocco avvia, un tocco ferma e salva), poi **Salva nel cloud** per mandare il file già rinominato in Drive/iCloud/File. Alternativa: «Importa audio» (scegli il file da File/Memo Vocali: in Memo Vocali → «…» → Salva su File) oppure «Registra» direttamente. L'app calcola l'impronta SHA-256 e conserva il file **originale invariato**.
6. **Trascrizione**: incolla o importa (`.txt`, `.vtt`, `.srt`), oppure «Trascrivi con OpenAI» se hai configurato una chiave. Correggi i segmenti: l'app tiene l'originale e la storia delle correzioni.
7. **Estrazione**: «Prepara richiesta per Claude» → Copia → incolla in Claude → incolla la risposta → «Importa». Oppure aggiungi elementi a mano.
8. **Revisione**: per ogni elemento: Fedele · Correggi il riassunto · Qualcuno non è d'accordo · Non l'ha detto. Si controlla che il riassunto sia fedele a ciò che è stato detto, non se sia vero; «Fedele a tutti» conferma in blocco gli elementi con citazione verificata.
9. **Libro**: nella scheda della persona, «Libro» mostra tutto ciò che hai rivisto, in capitoli per tema, con le parole del narratore; si salva in HTML o si stampa in PDF.
10. **Archivio** → «Esporta archivio (.zip)»: contiene audio originali, trascrizioni, conoscenza, consensi, registro delle operazioni e impronte digitali. Salvalo in `Interviste/cognome-nome/archivio/` **e** in un secondo posto. Fallo dopo ogni sessione.

## Note su carta già esistenti
Le schede compilate a mano (persona, sessione, conoscenza) si inseriscono negli stessi campi. Una foto della scheda di consenso firmata si conserva nella cartella `schede/` e si annota nell'app.
