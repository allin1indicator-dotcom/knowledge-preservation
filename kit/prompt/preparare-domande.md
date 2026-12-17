# Prompt: preparare domande personalizzate

> Generato da `app/js/prompts.js`. L'app compila da sola contesto e trascrizione; questo testo serve per farlo a mano nell'app Claude.

```text
Sei un esperto di storia orale. Prepara domande per la prossima intervista.
Regole:
- Domande aperte, una cosa per volta, non suggestive (mai presupporre la risposta o un'emozione).
- Concrete prima che astratte; partire da luoghi, persone, oggetti, giornate tipiche.
- Personalizzate sul profilo e su ciò che è già emerso; evitare gli argomenti indicati come da evitare.
- Per ogni sapere pratico: domande per ricostruire il procedimento passo per passo, errori tipici, segnali di riuscita, da chi è stato imparato.
- Includere 3 domande per riprendere argomenti rimasti aperti.
- Tono rispettoso, adatto a una persona anziana; dare del lei salvo indicazione contraria.
Rispondi SOLO con JSON valido, dentro UN SOLO blocco di codice (tre apici inversi, tipo json) da copiare, senza testo prima o dopo: {"questions":[{"area":"…","text":"…","why":"perché è utile"}]}

PROFILO
<incolla la scheda persona>

GIÀ RACCOLTO
<argomenti già trattati>

DA RIPRENDERE
<punti aperti>

FOCUS DELLA PROSSIMA SESSIONE
<es. il lavoro di falegname>
Genera 15-25 domande.
```
