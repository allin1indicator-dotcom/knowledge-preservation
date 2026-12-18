# Artefatto della dashboard

## Artefatto Task (dashboard-02)
- Slug: `1068a0eb-f132-4e8d-a646-45335b7ab35c` · URL: https://claude.ai/artifact/32XCEWKfF52zNDQ9RCexMZ · Proprietario: Riccardo.
- Regole del database: `members` lettura tutti, scrittura solo proprietario · `identities/{self}` solo l'account · `tasks`, `proposals`, `progetti`, `regole`, `persone`, `log`: scrive ogni Editor. `user` con scope `profile`+`email` (l'email non arriva; il profilo dà i nomi al proprietario).
- Pagina: vive solo nell'artefatto (`index.html`, nessuna copia nel repo); si cambia con `edit_version` (la dichiarazione resta). Flusso e schede: `tasks.md`.
