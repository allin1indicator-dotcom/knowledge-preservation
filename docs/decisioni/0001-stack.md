# 0001: App web statica, offline-first, senza build

**Stato:** adottata (2026-12-14)

## Contesto
Repository nuovo e vuoto. Il proprietario usa solo iPad (niente computer). Urgenza: la prima intervista non può aspettare un'infrastruttura. Dati estremamente sensibili.

## Opzioni
| Opzione | Pro | Contro | Voto |
|---|---|---|---|
| **A. App web statica (HTML/JS moduli ES), IndexedDB, nessuna build** | Funziona in Safari su iPad, offline, nessun server né costo, nessun dato su terzi, deploy = copiare una cartella | Dati legati al browser; niente multiutente | **85** |
| B. Backend (Node/Python) + database + frontend | Multiutente, backup centralizzato | Server da gestire, costi, superficie d'attacco, rinvio della prima raccolta | 60 |
| C. App nativa iOS | Registrazione in background, file system | Richiede Mac/Xcode e account sviluppatore: impossibile per il proprietario | 30 |
| D. Artefatto claude.ai | Apribile subito | Microfono e download bloccati, archiviazione non garantita: inadatto a dati insostituibili | 25 |

## Decisione
A. Il nucleo di dominio è separato dall'archiviazione (`store.js`), così B diventa un'estensione (stesso servizio `Archive` sopra un backend) senza migrare il formato.

## Conseguenze
- Esportazione frequente obbligatoria (promemoria nell'app).
- AI facoltativa: percorso predefinito copia/incolla con l'app Claude, nessun costo ricorrente.
- Test: unitari in Node, end-to-end in Chromium; Safari/iPad da provare a mano (vedi `stato-e-limiti.md`).
