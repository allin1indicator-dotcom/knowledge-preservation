---
name: apply-method
description: Applica le direttive di internal_system a un progetto esistente, solo ciò che confermi
---
Progetto da adottare: $ARGUMENTS

1. Se l'argomento è vuoto, chiedi quale repo o cartella (elenca quelli collegati alla sessione; se la sessione è dentro un progetto, proponi quello).
2. Leggi `references/adopt.md` della skill `internal-system` (in `.claude/skills/` del progetto o, se installata a livello utente, in `~/.claude/skills/`) e segui le regole ferme.
3. Se `docs/adozione.md` del progetto non esiste: solo passo 0 e un solo modulo di conferma, poi fermati. Se esiste: riprendi dal primo passo non fatto, senza riproporre i rifiuti.
4. Scrivi solo dopo l'ok, come da «Regole ferme» e «Progetto locale» di `adopt.md`. Percorso B (sola lettura): «B · Importare dal progetto» di `adopt.md`.
