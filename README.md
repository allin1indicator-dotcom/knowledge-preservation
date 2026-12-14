# knowledge-preservation

Sistema per preservare la conoscenza delle persone (esperienze, saperi pratici, storie, ragionamenti) in forma **originale, strutturata, ricercabile e tracciabile**. Primo caso d'uso: intervistare una persona anziana di famiglia. Obiettivo: un'infrastruttura riusabile da famiglie, comunità, professionisti, ricercatori e organizzazioni.

Due parti indipendenti:

| Parte | Cosa | Serve l'app? |
|---|---|---|
| [`kit/`](kit/00-LEGGIMI.md) | Kit per interviste: protocollo, ~150 domande, sequenza di sessioni, approfondimenti, registrazione e nomi file, trascrizione, formato della conoscenza, **guida pronta per la prima intervista**, moduli di consenso e schede. Anche in PDF: [`kit/kit-interviste.pdf`](kit/kit-interviste.pdf) | **No.** Si usa da subito con telefono, carta e penna |
| [`app/`](app/) | App web «Archivio delle testimonianze»: persone, consenso, piano personalizzato, intervista guidata, registrazione/importazione audio, trascrizione, estrazione della conoscenza con provenienza, revisione, ricerca, esportazione | Sì |

> **Se c'è poco tempo:** stampa o apri `kit/08-guida-prima-intervista.md`, registra con Memo Vocali, fai due copie del file. L'app può arrivare dopo: nulla va perso.

## Usare l'app

### Su iPad / iPhone
L'app è statica (HTML/JS, nessun server, nessun dato nel repository): va pubblicata una volta su un indirizzo web, poi si usa in Safari → Condividi → **Aggiungi alla schermata Home**. Funziona anche offline dopo la prima apertura.

Pubblicazione (una delle due):
1. **GitHub Pages** (workflow già presente, `.github/workflows/pages.yml`): repository → Settings → Pages → Source: «GitHub Actions», poi merge su `main`. Su repository **privati** Pages richiede un piano GitHub a pagamento; in alternativa si può rendere pubblico il repository (contiene solo codice e kit, nessun dato personale).
2. Qualsiasi hosting statico (Netlify, Cloudflare Pages…): pubblicare la cartella `app/`.

I dati restano **nel browser del dispositivo** (IndexedDB). Usare sempre lo stesso browser e indirizzo, ed **esportare l'archivio dopo ogni sessione** (Archivio → Esporta) salvandolo in due posti.

### In locale (computer)
```bash
npm run serve
```
Apri `http://localhost:8080`. Nessuna dipendenza da installare per l'app.

### Configurazione (facoltativa)
Impostazioni nell'app: nome dell'intervistatore; chiave Anthropic (estrazione e domande con un clic; modello predefinito `claude-opus-5-5`); chiave OpenAI (trascrizione automatica). **Senza chiavi** tutto funziona: estrazione e domande personalizzate si fanno copiando la richiesta nell'app Claude e incollando la risposta. Costi e privacy dei servizi: `kit/06-trascrizione-ed-elaborazione.md`, `docs/privacy-sicurezza.md`.

## Flusso di lavoro
Persona → Consenso (livelli separati) → Profilo → Piano personalizzato → Sessione (domande, appunti, approfondimenti suggeriti) → Registrazione o importazione audio (originale + SHA-256) → Trascrizione (incolla/importa `.txt` `.vtt` `.srt`, o OpenAI) e correzioni → Estrazione (Claude) → Revisione umana → Ricerca → Esportazione `.zip` (o cifrata `.kpa`).

## Sviluppo
Test unitari (node:test):
```bash
npm test
```
Flusso completo in Chromium con microfono simulato (serve Playwright e ffmpeg):
```bash
npm run test:e2e
```
Rigenera banca domande e prompt del kit dalle fonti in `app/js/`:
```bash
npm run kit
```
Rigenera `kit/kit-interviste.pdf` (dopo `npm i`):
```bash
npm run kit:pdf
```

Documentazione: [`docs/architettura.md`](docs/architettura.md) · [`docs/schema-dati.md`](docs/schema-dati.md) · [`docs/privacy-sicurezza.md`](docs/privacy-sicurezza.md) · [`docs/stato-e-limiti.md`](docs/stato-e-limiti.md) · decisioni in [`docs/decisioni/`](docs/decisioni/).

## Copyright
© 2026 Riccardo Frigerio. Tutti i diritti riservati. Il repository è pubblico solo per consultazione: vedi [`LICENSE`](LICENSE).
