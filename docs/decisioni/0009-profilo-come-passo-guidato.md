# 0009 · Profilo come passo guidato prima del consenso

Stato: logica (`app/js/nextstep.js`) e interfaccia fatte (2026-12-18); resta lo screenshot iPad 1194×834.

## Confronto
- A (oggi): il profilo è un link facoltativo nella scheda persona; «Cosa fare ora» parte dal consenso. Profilo vuoto = nomi non riconosciuti e domande generiche.
- B (richiesta): profilo come passo guidato prima del consenso.
- C (scelta): come B, ma saltabile («Salta per ora») e senza campi nuovi obbligatori: 3 campi chiave (anno, luogo di nascita, nomi da riconoscere) ricordati nel testo; il passo è «fatto» solo con conferma esplicita.

## Logica
- `profileStep(person)` → `{state, missing, note}`; `nextStep({person})` restituisce `go: 'profile'` prima di `consent`. Senza `person` il comportamento è invariato.
- Segnali sulla persona: `profile_done` (conferma) o `profile_skipped`. Nessun cambio di schema obbligatorio: assenti = passo da fare.

## Piano per l'interfaccia (fatto, tranne lo screenshot)
1. `personNext` e `nextHref` in `ui.js`: gestire `go: 'profile'` → `#person/<id>/profile`; passare `person` a `nextStep`.
2. Modulo profilo: pulsanti «Salva e continua» (imposta `profile_done`, poi consenso) e «Salta per ora» (`profile_skipped`); `FORM.profile` e `A.updatePerson`.
3. Persona appena creata: dopo «Crea» andare al profilo invece che alla scheda.
4. Test e2e del percorso, screenshot iPad 1194×834, `docs/schema-dati.md` (due flag booleani).
