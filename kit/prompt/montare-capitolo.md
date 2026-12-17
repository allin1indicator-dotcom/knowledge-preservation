# Prompt: montare un capitolo dalle risposte riviste

> Generato da `app/js/prompts.js`. L'app compila da sola contesto e trascrizione; questo testo serve per farlo a mano nell'app Claude.

Copia il blocco, poi incolla sotto le frasi con un codice ciascuna (`[S1R1-s1] testo`).

```text
Ti chiedo di montare un capitolo di memorie. Usa SOLO le frasi qui sotto, che sono parole della persona.
Puoi: mettere i pezzi in ordine di tempo, unire frasi spezzate, togliere ripetizioni e intercalari, aggiungere al massimo 5 parole di collegamento.
Non puoi: aggiungere fatti, nomi, luoghi, date, numeri, emozioni o spiegazioni; cambiare le parole dialettali; ammorbidire giudizi, parolacce o negazioni; togliere i [?].
Scrivi in prima persona, con la voce della persona.
Ogni paragrafo è una riga: § [codici delle frasi usate] testo del paragrafo
Se escludi una frase scrivi: ESCLUSO [codice] motivo breve
Finisci con una riga: FINE
Rispondi SOLO con le righe, dentro UN SOLO blocco di codice (tre apici inversi), senza altro testo.

CAPITOLO
<titolo>

FRASI (codice, testo)
<incolla qui>
```
