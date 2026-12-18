# 0009: Profilo come passo guidato prima del consenso

**Stato:** proposta (piano e logica; interfaccia non ancora toccata). Voce ROADMAP: app-03.

## Contesto
Il profilo (soprattutto «Nomi da riconoscere») migliora correzione e domande, ma oggi è facoltativo e nascosto in «Profilo»; spesso non viene compilato prima della prima registrazione.

## Decisione
- Nuovo passo `profile` in `nextStep` (`app/js/nextstep.js`), **prima** di `consent`: `go: 'profile'`, `skippable: true`.
- Campi chiave (`PROFILE_CORE`): `birth_year`, `birthplace`, `known_names`. `profileStatus(person)` → `{ missing, filled, total, skipped, done }`.
- Saltabile: `person.profile_skipped = true` rende il passo concluso. Non blocca mai (il kit resta usabile; consenso e registrazione non dipendono dal profilo).
- `nextStep` legge `ctx.person` solo se presente: chiamanti esistenti invariati.

## Piano per l'interfaccia (da fare in un blocco separato, con ok)
1. `ui.js` `personNext` e hub sessione: passare `person: p` a `nextStep`; gestire `go === 'profile'` → `#person/<id>/profile`.
2. Dopo «Crea» persona, andare al profilo invece della scheda; «Salva profilo» torna al passo successivo (consenso).
3. Pulsante «Salta per ora» che salva `profile_skipped: true` (nuovo campo persona: aggiornare `docs/schema-dati.md` e `schema.js`).
4. Test e2e del percorso persona → profilo → consenso → intervista; aggiornare la guida a passi (ui.js ~1448).

## Rischi
Campo nuovo `profile_skipped`: migrazione non necessaria (assente = falso). Nessun cambio a registrazioni o provenienza.
