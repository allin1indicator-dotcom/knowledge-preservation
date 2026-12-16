# 0003: Registrazione per domanda e salvataggio nel cloud dell'utente

**Stato:** adottata (2026-12-16)

## Contesto
Flusso precedente: leggere la domanda, aprire Memo Vocali, registrare, salvare su Drive, rinominare, importare. Richiesta: un tasto nell'app per rispondere a ogni domanda e un archivio nel cloud della persona, che l'app legga senza scriverlo.

## Opzioni
| | Cosa | Voto | Fit |
|---|---|---|---|
| A | Una registrazione per sessione; import manuale | 55 | 90 |
| B | Cartella con il nome dell'app creata nel Drive, app collegata in sola lettura | 60 | 45 |
| **C** | **«● Rispondi» per domanda + «Salva nel cloud» col foglio Condividi + import con errori visibili** | **90** | **90** |

B non è realizzabile ora: un'app statica non può creare né scegliere cartelle tramite il foglio Condividi; collegare Google Drive richiede OAuth e un progetto Google (e per iCloud non esiste un accesso web); la «sola lettura» non può valere per il salvataggio. Rimandato alla fase 2.

## Decisione
C. Ogni risposta è un originale (SHA-256, `question_id`) già col nome d'archivio `AAAA-MM-GG_cognome-nome_sNN_pNN.ext`. Dove finisce nel cloud lo sceglie la persona nel foglio Condividi; consigliato creare una volta `Archivio testimonianze/cognome-nome/audio/` (iOS ricorda l'ultima cartella). Rilettura: selettore file di iPad (legge già iCloud e Drive). L'archivio completo (`Esporta`) resta il backup canonico.

## Prova su iPad
1. Persona con consenso «registrare» salvato → sessione → «● Rispondi» su una domanda → parla 10 s → «■ Ferma e salva».
2. «Salva nel cloud» → scegli Drive o File → controlla il nome del file.
3. Premi «Fatta» su un'altra domanda durante una registrazione: il tasto di stop deve restare.
4. Importa un file da Memo Vocali: se fallisce, annota il messaggio rosso.
