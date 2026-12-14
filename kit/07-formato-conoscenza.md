# Formato della conoscenza

Ogni informazione conservata è un **elemento di conoscenza** con la sua **provenienza**. Lo stesso formato vale su carta (`modelli/scheda-conoscenza.md`), nell'app e nei file esportati (`archive.json`, schema in `docs/schema-dati.md`).

## Campi di un elemento
| Campo | Significato | Esempio |
|---|---|---|
| `type` | Categoria (vedi sotto) | `procedure` |
| `title` | Titolo breve | Come si faceva il vino in casa |
| `statement` | Contenuto, in terza persona, fedele | Giuseppe racconta che l'uva si pigiava con i piedi… |
| `quote` | Citazione **letterale** dalla trascrizione | «L'uva era pronta quando il chicco si staccava da solo» |
| `nature` | `direct_statement` (detto dal narratore) · `ai_interpretation` (dedotto dall'AI) · `interviewer_note` (osservazione dell'intervistatore) | `ai_interpretation` |
| `source` | Chi l'ha detto (persona), sessione, registrazione, segmenti e tempi | s01, 00:12:05–00:14:40 |
| `people`, `places`, `period`, `tags` | Persone, luoghi, periodo («1950–1955», «dopo la guerra»), parole chiave | |
| `confidence` | Quanto il contenuto è sicuro **come testimonianza** (alta/media/bassa) | media |
| `review` | `unreviewed` · `confirmed` · `corrected` · `contested` · `rejected`, con chi e quando | |
| `visibility` | `private` · `family` · `organization` · `public` | `family` |

## Categorie (`type`)
`fact` fatto · `experience` esperienza personale · `memory` ricordo · `event` evento · `person` persona · `place` luogo · `relationship` relazione · `skill` competenza · `procedure` procedimento · `lesson` lezione · `principle` principio · `opinion` opinione · `hypothesis` ipotesi · `belief` convinzione · `decision` decisione · `historical_observation` osservazione storica · `recommendation` consiglio pratico · `story` racconto · `open_question` domanda aperta (da chiarire)

## Regole di provenienza
1. Ogni elemento punta alla fonte: persona, sessione, registrazione, segmenti di trascrizione (con tempi).
2. Una citazione è solo testo **realmente** detto; il resto è parafrasi.
3. L'AI non scrive mai un elemento come `direct_statement`: i suoi elementi sono sempre `ai_interpretation` finché un umano non li rivede; la natura originale resta registrata.
4. Una correzione non cancella: aggiunge una nuova versione e conserva la precedente nella storia dell'elemento.
5. Se il narratore in una sessione successiva dice cose diverse, si crea un nuovo elemento e si collegano i due (`contested` o «versione diversa»): non si sceglie una versione al suo posto.
6. Gli elementi di una persona non vengono mai attribuiti a un'altra: ogni elemento ha un solo narratore.
