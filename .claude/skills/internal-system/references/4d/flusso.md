# Flusso 4D
> Si applica a ogni idea o progetto prima di realizzarlo. Un passo alla volta, nell'ordine; regole in questa cartella.

| # | Passo | Regole | Esce con |
|---|---|---|---|
| 1 | Delegation | `delegation.md` | obiettivo, parti, modalità per parte |
| 2 | Description | `description.md` | brief + prompt pronto |
| 3 | Discernment | `discernment.md` | criteri di accettazione, verdetto sull'output |
| 4 | Diligence | `diligence.md` | verifiche prima di usare/condividere |

## Come si esegue
- Passi 1-2 prima di lavorare; passo 3 dopo ogni output importante; passo 4 prima di condividere o pubblicare.
- Se il passo 3 trova un problema: feedback come in `discernment.md` («Feedback») e si torna al passo 2; se non basta, al passo 1.

## Dall'idea riordinata
1. Parti dalla scheda `docs/ideas/NNN-slug.md` (già riordinata). Compila **ogni campo delle «Domande» dei quattro passi che la scheda dice o permette di dedurre**, e marca come «dedotto» ciò che hai ricavato, così la persona lo riconosce.
2. I campi che la scheda non copre vanno in un elenco «Da chiedere» in `projects/<slug>/brief.md`, con una domanda per campo.
3. **Sessione di domande:** modulo di scelta (`method.md`, «Moduli di scelta»). Ogni risposta compila il campo. A richiesta («salta») un'area resta «non completata» e il flusso va avanti.
4. A flusso completo (o con salti dichiarati) si genera la **dashboard di progetto** (`dashboard/progetto.md`).
5. **Costo:** precompilazione in un solo passaggio; domande in al massimo 2 moduli. Un'idea piccola si può scrivere direttamente in chat: il percorso serve per le idee condivise o da conservare.

## Regole
- Una cartella per idea: `projects/<slug>/brief.md` (front matter: titolo, slug, data, categoria, strumenti, stato, riassunto; sezioni con titolo e testo integrale). da 5 progetti in poi `projects/INDEX.md` ha una riga per idea per le query (con meno, si legge la cartella); stato e decisioni nel repo, non nelle chat.

## Regole e tecniche di prompting
- Prompt di lavoro e controllo del passo 3: direttive di `references/rules/directives.md` (1-3: assunzioni, dati veri, semplicità) e nessuna idea già scartata reinserita. Il prompt si controlla con la checklist di `description.md`.
