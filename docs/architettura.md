# Architettura

## Principi
1. **La raccolta non dipende dal software**: il kit funziona da solo; l'app accetta a posteriori file registrati con qualsiasi strumento.
2. **L'originale è la fonte**: audio conservato byte per byte con SHA-256; trascrizioni e conoscenza sono derivati collegati all'originale.
3. **Provenienza obbligatoria**: ogni elemento di conoscenza punta a persona, sessione, registrazione, segmenti e tempi; dichiara la natura (detto / interpretazione AI / nota) e lo stato di revisione.
4. **Consenso come vincolo di sistema**: registrare, trascrivere, usare AI e condividere sono controllati nel servizio, non solo nell'interfaccia.
5. **Append, non sovrascrivere**: consensi, correzioni di trascrizione e di conoscenza aggiungono versioni; le cancellazioni sono esplicite e registrate.
6. **Portabilità**: l'archivio esportato è uno ZIP standard con JSON documentato, WebVTT, Markdown e audio originali, leggibile senza l'app.

## Moduli (`app/js/`)
| Modulo | Responsabilità | Dipende da |
|---|---|---|
| `schema.js` | Tipi di conoscenza, stati, visibilità, ambiti di consenso, validazione | — |
| `store.js` | Persistenza: `IDBStore` (browser), `MemoryStore` (test). Interfaccia unica | — |
| `archive.js` | Servizio di dominio: tutte le scritture, consenso, provenienza, revisione, audit, export/import | schema, store, zip, search |
| `transcript.js` | Parsing VTT/SRT/formato a parentesi/testo; esportazione VTT | — |
| `interview.js` + `data/question-bank.js` | Piano personalizzato, eventi storici per anno di nascita, approfondimenti euristici | — |
| `prompts.js` | Prompt per Claude (estrazione, domande), parsing risposte | schema |
| `ai.js` | Chiamate facoltative: Anthropic SDK (da CDN, caricato solo all'uso), OpenAI trascrizione | prompts |
| `search.js` | Ricerca full-text senza accenti con filtri, raggruppamento per persona | — |
| `zip.js`, `crypto-box.js` | ZIP senza compressione con CRC; cifratura AES-256-GCM + PBKDF2 | — |
| `recorder.js` | Registrazione MediaRecorder con wake lock | — |
| `ui.js` | Viste e azioni; nessuna regola di dominio | tutti |

Il nucleo (`archive.js` e dipendenze) non usa il DOM: gira in Node (test) e potrà girare su un server.

## Evoluzione prevista
- **Server multiutente** (archivi di famiglia/organizzazione): stessa interfaccia `store` su un backend (es. SQLite/Postgres + object storage per l'audio), autenticazione e ruoli (custode, intervistatore, lettore famiglia). Il modello dati ha già `visibility`, consensi per ambito e audit.
- **Ricerca semantica** e collegamenti tra testimonianze di persone diverse: indice di embedding sopra `knowledge` + segmenti, sempre con attribuzione per persona (`search.byPerson`).
- **Risposte AI fondate sulle testimonianze**: recupero + citazione obbligatoria di `knowledge.id`/segmenti; nessuna risposta senza fonte.
- **Trascrizione locale** (Whisper in WebAssembly/WebGPU) per non inviare audio a terzi.
- **Integrazione con Internal System**: solo tramite esportazione/importazione dell'archivio (formato in `schema-dati.md`); nessuna dipendenza a runtime.

Decisione sullo stack: `docs/decisioni/0001-stack.md`.
