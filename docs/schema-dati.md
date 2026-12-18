# Schema dei dati (versione 1)

Formato di `archive.json` nell'esportazione e delle tabelle IndexedDB. Gli `id` sono stringhe uniche con prefisso (`p_`, `c_`, `s_`, `r_`, `t_`, `k_`, `q_`, `a_`). Date in ISO 8601 UTC, tempi audio in secondi.

## persons
`id, name, birth_year, birthplace, country, places[], professions[], skills[], spouse_name, has_children, has_grandchildren, military, emigrated, business, interests, bio_context, avoid_topics, avoid_areas[], known_names[], profile_done?, profile_skipped? (booleani, assenti = passo da fare), created_at, updated_at, created_by`

## consents (storia append-only)
`id, person_id, scopes{record_audio, record_video, transcribe, ai_processing, share_family, share_organization, share_public}, method (verbal_recorded|written|verbal_witnessed), decided_by, evidence, notes, recorded_by, given_at, supersedes`
Il consenso corrente è il record non sostituito più recente.

## sessions
`id, person_id, number, date, title, interviewer, location, present, notes, live_notes, status (planned|done), visibility, asked{questionId: asked|skipped}, essential, created_at`

## recordings (originali immutabili)
`id, session_id, person_id, part, filename (AAAA-MM-GG_cognome-nome_sNN_pNN.ext), original_name, mime, size, sha256, duration, question_id (domanda a cui risponde, opzionale), source (recorded|imported), created_at, added_by, audio_missing?`
Il contenuto binario è in `audio/<filename>` nell'esportazione.

## transcripts
`id, session_id, person_id, recording_id, source (manual:<fmt>|imported:<fmt>|api:<model>), language, created_at, created_by, segments[]`
Segmento: `id (s1…), start, end, speaker, text, original_text?, edits[{at, by, change{campo:{from,to}}}]`

## knowledge
`id, person_id, session_id, transcript_id, recording_id, segment_ids[], time_start, time_end,
type, title, statement, quote, unverified_quote, people[], places[], period, tags[], confidence (high|medium|low),
nature (direct_statement|ai_interpretation|interviewer_note), origin{by: ai|human, model?, actor?, at},
review{status: unreviewed|confirmed|corrected|contested|rejected, by, at, note},
versions[{at, by, before{…}, note}], related[{id, relation}], visibility (private|family|organization|public), created_at`

Regole: `quote` è solo testo trovato letteralmente nei segmenti citati (altrimenti va in `unverified_quote`); un elemento AI senza segmenti validi è scartato; `nature` non cambia con la revisione.

## questions
`id, person_id, text, area, source (manual|ai|followup|bank), template_id, status (open|asked|skipped), asked_session_id, created_at`

## audit
Azioni di cancellazione registrate senza contenuti: `knowledge.deleted`, `recording.deleted`, `transcript.deleted`, `person.deleted`.

`id, at, actor, action, entity, entity_id, details{}` — mai contenuti delle testimonianze nei dettagli delle cancellazioni.

## manifest.json
`format: "knowledge-preservation-archive", schema_version, exported_at, exported_by, audience, files[{path, size, sha256}]`

## File cifrati `.kpa`
`"KPA1"` · salt (16 byte) · IV (12) · ZIP cifrato AES-256-GCM, chiave PBKDF2-SHA256 310 000 iterazioni.

## stories (racconto fedele, decisione 0008)
Aggiunta, solo versioni: `id, person_id, chapter, title, version, supersedes, nature=ai_interpretation, origin, basis, visibility=private, paragraphs[{id,text,sources[{session_id,transcript_id,segment_id}],flags,review,correction,history}], omitted, silent_omissions`.
