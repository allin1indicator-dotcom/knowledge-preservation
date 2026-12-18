# ROADMAP: knowledge-preservation
> Punto di partenza di ogni sessione: si legge il blocco «Brief»; le voci complete solo per l'ID su cui si lavora.
> - **Priorità:** prima le richieste della persona, poi questa lista, dall'alto verso il basso.
> - **Chi:** chi ha preso o prenotato la voce (Chat = chat Claude · Code = Claude Code · Codex · ChatGPT · <nome> = persona o azione manuale); vuoto finché nessuno la prende, mai assegnato in anticipo.
> - Le voci finite si **tolgono**: la storia è in `CHANGELOG.md`. Gli ID `<CAT>-NN` non si riusano. Una PR = un argomento.
> - Una voce: tetti e dettaglio in `references/method.md`, «Voci brevi» (⚠ = specifica solo nel dettaglio).
> - **Aggiornato:** 2026-12-18.

## Brief
> Max ~25 righe, riscritto a ogni chiusura; se contraddice una voce sotto, vale la voce.
- **Cos'è:** kit di interviste e app offline per preservare la conoscenza di persone anziane (audio, trascrizione, revisione, libro).
- **Obiettivo ora:** prova su telefono vero e prima intervista vera; rifinire il percorso guidato.
- **Limiti:** nessuno dichiarato.
- **Decisioni stabili:** `docs/decisioni/0001`-`0008` (stack, prodotto, registrazione, libro, Whisper locale, testo corretto dall'AI, percorso guidato, racconto fedele).
- **Aperto adesso:** app-01 citazione dal testo rivisto · app-02 contatore «da rivedere» non si aggiorna · app-03 profilo come passo guidato.
- **PR aperta:** nessuna.
- **Prossimo passo:** «lavoriamo su app-01».

## Obiettivo attivo
> Preparare la prima intervista vera con l'app e il kit. Ogni altro argomento va in «Standby».

## Adesso
| ID | Cosa | Chi | Stato | Da |
|---|---|---|---|---|
| app-01 | Mostrare in interfaccia e libro che una citazione viene dal testo rivisto (`quote_basis: reviewed_text`) | | aperto | — |
| app-02 | Il contatore «N da rivedere» e il banner «Cosa fare ora» si aggiornano solo uscendo e rientrando | | aperto | — |
| app-03 | Profilo come passo guidato prima del consenso (inizio persona): logica e test fatti in nextstep.js, piano in decisione 0009; resta l'interfaccia | Code | in corso | ab/B-t3 |

## Standby
Vivono in `docs/standby.md`: non si leggono a inizio sessione. Un argomento nuovo si aggiunge lì, non qui.

## Chat
> Regole in `references/chat-topics.md`. Una riga per argomento; non si legge a inizio sessione.

| Argomento | Dove vive | Stato | Chat |
|---|---|---|---|
