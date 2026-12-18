# One-shot ABCDE: prompt e rapporto
> Fonte unica del prompt che «Applica ABCDE» della pagina «Mappa» genera (la build lo copia nella pagina) e del rapporto con cui la chat risponde. Una chat, un prompt: ciclo, PR, dashboard, rapporto. Entro soglia la chat non chiede nulla; l'unione della PR resta a Rich. Prompt e rapporto sono unità della Mappa (area metodo).

## Prompt (la pagina sostituisce i `{{…}}`)
```
One-shot ABCDE {{slug}} · {{data}}
Esegui `.claude/skills/internal-system/references/rules/one-shot.md` («Procedura») sulle unità qui sotto; rispondi solo con il «Rapporto».
| id | scheda | fonte | V/F/Fo/Ef → Punti (min) | Conv | Direzione |
{{righe}}
```
- `{{slug}}`: `abcde-<id della prima unità>`, in inglese. `{{data}}`: AAAA-MM-GG.
- `{{righe}}`: una per unità selezionata, in ordine di priorità; `Direzione` con il prefisso «(Rich)» o «(auto)». Esempio: `| dash-gpt | mappa | — | 80/85/70/— → 78 (70) | 62 | (auto) formato da 70 a ≥ 90: prompt lungo (300+ parole) |`.

## Procedura
1. **Branch** `claude/{{slug}}` da `main` aggiornato.
2. **Ciclo** di `confronta.md` per ogni unità, in ordine: la Direzione è la B; la selezione vale come richiesta (anche per 85-94). Voti presi dalla riga; si legge solo la `fonte`.
3. **Revisore a freddo** solo alle condizioni di `confronta.md`.
4. **Soglia** (`confronta.md`, passo 8) sul totale della PR. Un'unità che la supera non si applica: piano in 3-5 punti nel rapporto, resta in coda.
5. **Rivoto** della cosa applicata (voto, fit, formato con motivo) in `docs/schede.json` o `docs/mappa.json`; efficienza da `direction.py`. Stato massimo: «candidata E».
6. **Traccia e controllo:** scrivi `/tmp/{{slug}}.json` (`{"unita":[{"id","a":{"v","f","fo","ef","p","min"},"dir":"rich|auto","c":[{"nome","p"}],"d":{"p"},"giri","applicata","perche","revisore"}]}`) ed esegui `python3 .claude/skills/internal-system/references/dashboard/abcde_check.py /tmp/{{slug}}.json`. Lo script confronta traccia e diff con `main` con i limiti di `confronta.md` (C ≤ 4 e ≥ A + 5, D ≥ migliore C, plateau, giri, soglia, revisore richiesto dai file toccati, nessuna E, PR non unita) e stampa gli scostamenti.
7. **Chiusura:** `session-close.md` (con `close_check.py`), commit, push, PR aperta `abcde: {{slug}}`; mai unirla. CI `close-check` rossa → una correzione, poi riporta.
8. **Dashboard** (`dashboard-database`): per ogni unità `merge giudizi/<scheda>-<id>` con `esito` (una riga: applicata · plateau · nessuna C · soglia) e `gestita_at` (non per «soglia»); per ogni unità applicata togli `rich` e `nota` da `giudizi/<scheda>-<id>` (`__delete__`, `voto.md`, «Direzione di Rich»); schede come `session-close.md`, passo 8b; una riga di `log`.
9. **Rapporto**, poi fine: nessuna domanda, salvo l'ok a un piano.

## Rapporto (circa 150 parole, niente altro)
```
**ABCDE {{slug}}** · PR #<n> da unire · CI <verde|rossa>
1. Scostamenti: <righe di abcde_check.py | nessuno>
2. Nuova A: <id> <V/F/Fo/Ef prima → dopo> · <punti prima → dopo> (min) · <A | candidata E | plateau | nessuna C | soglia>
3. Cosa cambia: <al massimo 5 punti concreti: cosa fa ora di diverso e per chi>
4. Da sapere: <al massimo 2 righe: limiti, rischi, cosa resta>
```
- Punto 2: una riga per unità, al massimo 3; oltre, «+N nella PR».
- «Decisione: …» (una riga) solo se il lavoro cambia una decisione di Rich, con la riga in `docs/decisions/cambi-di-decisione.md`.
- «Piano da approvare» (3-5 punti) solo se un'unità ha superato la soglia.
- Niente tabelle ABCDE, ragionamenti o elenchi di file: stanno nella PR.
