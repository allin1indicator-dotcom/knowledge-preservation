# Registrazione, nomi dei file, copie di sicurezza

## Con cosa registrare
| Strumento | Quando | Note |
|---|---|---|
| **Memo Vocali** (iPhone/iPad) | **Scelta consigliata** per iniziare | Già installato, affidabile, salva su iCloud. Impostazioni → Memo Vocali → Qualità audio: **Senza perdita (Lossless)**. |
| App «Knowledge Archive» (questo progetto) | Quando l'app è installata su un indirizzo web (vedi `09`) | Registra e collega subito l'audio alla sessione. Usala **insieme** a Memo Vocali le prime volte. |
| Registratore digitale | Interviste lunghe, ambienti rumorosi | WAV se possibile. |
| Video (fotocamera) | Saperi pratici: mani al lavoro | Il video si conserva come originale come l'audio. |

**Doppia registrazione** nelle prime sessioni: telefono + tablet (o registratore). Se uno si ferma, l'altro c'è. Costa zero.

## Prima di premere «registra»
- Batteria > 50% o caricatore collegato; almeno 2 GB liberi.
- Modalità aereo o «Non disturbare» (le chiamate interrompono la registrazione).
- Telefono a 30–50 cm dalla persona, su un panno o un libro, non sul tavolo nudo.
- Prova di 30 secondi e riascolto.

## Nome del file
Formato: `AAAA-MM-GG_cognome-nome_sNN_pNN[_qDOMANDA].estensione`
- `AAAA-MM-GG` data della sessione
- `cognome-nome` del narratore, minuscolo, senza accenti né spazi
- `sNN` numero di sessione (s01, s02…)
- `pNN` parte, se la registrazione è divisa (p01, p02…)
- `qDOMANDA` (facoltativo) identificativo della domanda a cui risponde la registrazione, aggiunto dall'app (es. `_qessential-3`)

Esempio: `2026-12-15_rossi-giuseppe_s01_p01.m4a`

In Memo Vocali: tocca il nome della registrazione e rinominala subito dopo la sessione.

**Mai** convertire, tagliare o «pulire» il file originale. Se serve una versione modificata (tagliata, con rumore ridotto), si salva come **nuovo file** con suffisso `_derivato`: `2026-12-15_rossi-giuseppe_s01_p01_derivato.mp3`.

## Copie di sicurezza (regola 3-2-1)
Subito dopo la sessione:
1. **Copia 1**: iCloud (automatico con Memo Vocali se iCloud è attivo) **e** app File → cartella `Interviste/cognome-nome/`.
2. **Copia 2**: un secondo spazio diverso: Google Drive, un'altra persona di famiglia, o una chiavetta USB-C collegata all'iPad.
3. **Copia 3** (periodica, ogni mese): disco esterno conservato in un'altra casa.

Nell'app, dopo l'importazione, il file riceve un'**impronta digitale** (SHA-256) che permette di verificare in futuro che la copia sia identica all'originale.

## Cartella consigliata (app File)
```
Interviste/
  rossi-giuseppe/
    audio/        ← originali, mai modificati
    trascrizioni/ ← .txt / .vtt
    schede/       ← consenso, scheda persona, schede sessione (foto o PDF)
    archivio/     ← esportazioni .zip dell'app
```
