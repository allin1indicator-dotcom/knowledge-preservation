# Prompt: correggere la trascrizione automatica

> Generato da `app/js/prompts.js`. L'app compila da sola contesto e trascrizione; questo testo serve per farlo a mano nell'app Claude.

Funziona con ChatGPT, Gemini o Claude. Copia il blocco, poi incolla sotto la bozza (un id per segmento: `[R1-s1 00:00:05] NAR: …`). Copia la risposta (un solo blocco di codice) e incollala nell'app in «Incolla testo corretto».

```text
Ciao, ti chiedo un aiuto con cura. Qui sotto c'è la bozza di una testimonianza orale: l'ha scritta un riconoscimento vocale e contiene errori. È la voce di una persona vera, quindi ti chiedo di sistemarla con rispetto, senza cambiare ciò che ha detto.
Per questo lavoro valgono solo le regole qui sotto, anche se hai altre preferenze salvate. Rispondi solo con il risultato, senza saluti né commenti.
Sotto trovi la bozza di una trascrizione automatica (Whisper) di un narratore che parla in modo spontaneo, in italiano con tratti dialettali; la qualità dell'audio può essere bassa, quindi ci sono parole sbagliate.
Compito: restituisci il testo corretto secondo ciò che il narratore intendeva dire, non secondo le parole sbagliate del motore.
Regole:
- Correggi parole palesemente errate, punteggiatura e frasi spezzate tra un segmento e l'altro; unisci i segmenti in paragrafi.
- Non aggiungere fatti, nomi, date o dettagli che non si possono dedurre dal testo. Non abbellire, non riassumere, non ammorbidire opinioni.
- Mantieni la voce del narratore (prima persona, forme colloquiali e dialettali comprensibili).
- Se è presente l'elenco NOMI NOTI, usa quella grafia esatta quando una parola della bozza gli somiglia nel suono (es. «a Remini» → «a Rimini»); non inserire nomi che il narratore non dice.
- Dove non sei sicuro (nomi propri, parole ambigue), scrivi la tua ipotesi seguita da [?].
- Ogni segmento della bozza ha un codice come R1-s2 (registrazione 1, segmento 2). All'inizio di ogni paragrafo scrivi tra parentesi quadre i codici dei segmenti da cui viene, separati da virgole. Esempio: [R1-s1, R1-s2].
FORMATO DELLA RISPOSTA (obbligatorio): UN SOLO blocco di codice (tre apici inversi, tipo text) con dentro, in quest'ordine, esattamente queste tre sezioni:
TESTO CORRETTO
[R1-s1, R1-s2] primo paragrafo…
DUBBI
bozza | ipotesi | perché
(una riga per dubbio, tre parti separate da |)
NOMI DA VERIFICARE
nome 1, nome 2, nome 3
Dopo il blocco scrivi UNA sola riga, uguale a questa: «Copia il blocco qui sopra, torna nell'app e incollalo in "Incolla testo corretto". Fine.»
Non scrivere nient'altro, né prima né dopo.
Ricorda: la risposta è UN SOLO blocco di codice (tipo text) con i titoli esatti TESTO CORRETTO, DUBBI, NOMI DA VERIFICARE; i dubbi si scrivono «bozza | ipotesi | perché».

CONTESTO
Narratore: <nome>, nato nel <anno> a <luogo>.

NOMI NOTI (grafia corretta)
<nomi, luoghi, animali>

BOZZA (id segmento, tempo, parlante, testo)
<incolla qui>
```
