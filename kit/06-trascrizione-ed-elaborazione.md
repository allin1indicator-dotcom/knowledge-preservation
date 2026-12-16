# Trascrizione ed elaborazione

Percorso: **audio originale → trascrizione (con tempi) → revisione umana → estrazione della conoscenza → revisione umana → archivio**. Ogni passaggio conserva il precedente: niente viene sostituito.

## 1. Trascrizione: opzioni
Prezzi indicativi, da verificare prima dell'uso: cambiano spesso.

| Opzione | Costo | Privacy | Su iPad | Qualità italiano/dialetto |
|---|---|---|---|---|
| **Manuale** (ascolta e scrivi) | Gratis, ~4–6 ore per ora di audio | Massima | Sì | La migliore per il dialetto |
| **Trascrizione di Apple** (Memo Vocali / Note, iPadOS 18+) | Gratis | Elaborata sul dispositivo o da Apple | Sì, se la lingua è supportata sul tuo dispositivo: **verifica** prima | Buona sull'italiano standard, debole sul dialetto |
| **Whisper nell'app** («Trascrivi tutto», sperimentale) | Gratis, nessuna chiave | Massima: l'audio non esce dall'iPad (si scarica solo il modello la prima volta) | Sì | Da verificare su italiano e dialetto; rileggere sempre |
| **OpenAI dall'app** (chiave personale, modelli `gpt-4o-mini-transcribe` / `whisper-1`) | ~0,003–0,006 $/minuto (1 ora ≈ 0,20–0,40 $) | L'audio va a OpenAI; via API non è usato per l'addestramento per impostazione predefinita, conservato fino a 30 giorni per controlli di abuso | Sì (nell'app) | Buona; dialetto variabile |
| **Whisper in locale** (whisper.cpp su un computer) | Gratis | Massima: nulla esce dal computer | No (serve un computer di un familiare) | Buona |

Claude, al momento, non trascrive file audio: si usa per l'estrazione della conoscenza dal testo.

**Consenso**: usare un servizio esterno (OpenAI, Apple cloud) richiede il consenso «trattamento con strumenti automatici/AI» (vedi modulo di consenso).

## 2. Formato della trascrizione
Testo con tempi e chi parla, una battuta per riga:
```
[00:00:05] INT: Mi racconta dove è nato?
[00:00:09] NAR: Sono nato a Cerreto, nel '38, in una casa di pietra...
```
`INT` = intervistatore, `NAR` = narratore (o il nome). L'app importa anche `.vtt` e `.srt` (prodotti da molti strumenti) e testo semplice.

## 3. Revisione della trascrizione
- Correggi nomi propri, luoghi, parole dialettali (con la traduzione tra parentesi quadre: `[= ...]`).
- Segna i passaggi incomprensibili con `[incomprensibile 00:12:30]`, mai inventarli.
- L'app conserva il testo originale della trascrizione e ogni correzione (chi, quando).

## 4. Estrazione della conoscenza
**Senza costi aggiuntivi (consigliato):** nell'app, schermata della sessione → «Prepara richiesta per Claude» → **Copia** → incolla nell'app Claude → copia la risposta (JSON) → incollala nell'app → «Importa». Gli elementi entrano come **interpretazione AI, da rivedere**, collegati ai segmenti della trascrizione. Il testo della richiesta è in `prompt/estrarre-conoscenza.md`.

**Con chiave API Anthropic** (facoltativo): l'app fa la stessa cosa in un clic. Costo indicativo: pochi centesimi per ora di intervista.

**A mano:** compila `modelli/scheda-conoscenza.md` o inserisci gli elementi nell'app.

## 5. Revisione della conoscenza (obbligatoria)
Per ogni elemento estratto: **Fedele** (confermato) · **Corretto** (con il testo corretto) · **Rifiutato** (non è ciò che è stato detto) · **Contestato** (il narratore o un familiare non è d'accordo). Nulla di generato dall'AI è considerato un fatto finché un umano non lo conferma, e anche allora resta scritto che è nato da un'interpretazione.

Se possibile, rileggi gli elementi importanti **con il narratore** nella sessione successiva: è anche un ottimo stimolo per nuovi ricordi.
