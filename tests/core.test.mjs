import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Archive, ConsentError, IntegrityError } from '../app/js/archive.js';
import { MemoryStore } from '../app/js/store.js';
import { parseTranscript, segmentsToVtt } from '../app/js/transcript.js';
import { createZip, readZip } from '../app/js/zip.js';
import { encryptBytes, decryptBytes } from '../app/js/crypto-box.js';
import { buildPlan, suggestFollowUps, eventsLived } from '../app/js/interview.js';
import { buildExtractionPrompt, buildCleanupPrompt, buildQuestionPrompt, parseJsonAnswer } from '../app/js/prompts.js';
import { sha256Hex, recordingFileName } from '../app/js/util.js';

const ALL = { record_audio: true, transcribe: true, ai_processing: true, share_family: true };
const TRANSCRIPT = `[00:00:05] INT: Mi racconta dove è nato?
[00:00:09] NAR: Sono nato a Cerreto nel 1938, in una casa di pietra.
[00:00:20] NAR: Mio padre faceva il vino. L'uva era pronta quando il chicco si staccava da solo.
[00:00:41] NAR: Poi nel 1958 partii per la Germania, a Stoccarda.`;

async function setup(scopes = ALL) {
  const a = new Archive(new MemoryStore(), { actor: 'test' });
  const p = await a.createPerson({ name: 'Giuseppe Rossi', birth_year: 1938, birthplace: 'Cerreto' });
  if (scopes) await a.setConsent(p.id, scopes);
  const s = await a.createSession(p.id, { date: '2026-12-15' });
  return { a, p, s };
}

async function withTranscript() {
  const ctx = await setup();
  const rec = await ctx.a.addRecording(ctx.s.id, new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'audio/mp4' }), { original_name: 'Nuova registrazione.m4a' });
  const t = await ctx.a.addTranscript(ctx.s.id, { segments: parseTranscript(TRANSCRIPT).segments, recording_id: rec.id, source: 'imported:bracket' });
  return { ...ctx, rec, t };
}

const EXTRACTION = JSON.stringify({
  items: [
    { type: 'procedure', title: 'Quando l\'uva è pronta', statement: 'Il narratore racconta che l\'uva era pronta quando il chicco si staccava da solo.', quote: 'L\'uva era pronta quando il chicco si staccava da solo', segment_ids: ['s3'], people: ['padre'], tags: ['Vino'] },
    { type: 'decision', title: 'Emigrazione', statement: 'Nel 1958 partì per la Germania.', quote: 'Partii per la Svizzera', segment_ids: ['s4'], places: ['Stoccarda'], period: '1958' },
    { type: 'fact', title: 'Senza fonte', statement: 'Qualcosa', segment_ids: ['s99'] },
    { type: 'nonsense', title: 'x', statement: 'y', segment_ids: ['s1'] },
  ],
  follow_up_questions: ['Com\'era il viaggio verso la Germania?'],
});

test('consent gates recording, transcription and AI processing', async () => {
  const { a, p, s } = await setup(null);
  await assert.rejects(a.addRecording(s.id, new Blob(['x'])), ConsentError);
  await a.setConsent(p.id, { record_audio: true });
  const r = await a.addRecording(s.id, new Blob(['x'], { type: 'audio/mp4' }));
  assert.equal(r.filename, '2026-12-15_rossi-giuseppe_s01_p01.m4a');
  await assert.rejects(a.addTranscript(s.id, { segments: [{ text: 'ciao' }] }), ConsentError);
  await a.setConsent(p.id, { record_audio: true, transcribe: true });
  const t = await a.addTranscript(s.id, { segments: [{ text: 'ciao' }] });
  await assert.rejects(a.importExtraction(t.id, EXTRACTION), ConsentError);
  assert.equal((await a.s.all('consents')).length, 2, 'consent history is append-only');
});

test('recordings keep original bytes, hash, reject duplicates, verify', async () => {
  const { a, s } = await setup();
  const bytes = new Uint8Array([9, 8, 7]);
  const r = await a.addRecording(s.id, new Blob([bytes], { type: 'audio/webm' }));
  assert.equal(r.sha256, await sha256Hex(bytes));
  assert.deepEqual(new Uint8Array(await (await a.s.getBlob(r.id)).arrayBuffer()), bytes);
  await assert.rejects(a.addRecording(s.id, new Blob([bytes])), /già nell'archivio/);
  assert.equal(await a.verifyRecording(r.id), true);
  await a.s.putBlob(r.id, new Blob([new Uint8Array([0])]));
  assert.equal(await a.verifyRecording(r.id), false, 'tampering detected');
});

test('transcript formats parse with times and speakers', () => {
  const b = parseTranscript(TRANSCRIPT);
  assert.equal(b.format, 'bracket');
  assert.equal(b.segments.length, 4);
  assert.deepEqual([b.segments[1].start, b.segments[1].end, b.segments[1].speaker], [9, 20, 'NAR']);
  const vtt = parseTranscript(segmentsToVtt(b.segments));
  assert.equal(vtt.format, 'vtt');
  assert.equal(vtt.segments[1].text, b.segments[1].text);
  assert.equal(vtt.segments[1].speaker, 'NAR');
  const srt = parseTranscript('1\n00:00:01,500 --> 00:00:03,000\nNAR: Ciao\n\n2\n00:00:03,000 --> 00:00:05,000\nCome va', 'a.srt');
  assert.deepEqual([srt.format, srt.segments[0].start, srt.segments[0].speaker, srt.segments[1].text], ['srt', 1.5, 'NAR', 'Come va']);
  const plain = parseTranscript('Primo paragrafo.\n\nSecondo paragrafo.');
  assert.equal(plain.segments.length, 2);
});

test('segment corrections keep original text and history', async () => {
  const { a, t } = await withTranscript();
  await a.editSegment(t.id, 's2', { text: 'Sono nato a Cerreto Guidi nel 1938.' });
  await a.editSegment(t.id, 's2', { text: 'Sono nato a Cerreto Guidi nel 1938, in una casa di pietra.' });
  const seg = (await a.s.get('transcripts', t.id)).segments[1];
  assert.equal(seg.original_text, 'Sono nato a Cerreto nel 1938, in una casa di pietra.');
  assert.equal(seg.edits.length, 2);
});

test('AI extraction: provenance required, quotes verified, never a direct statement', async () => {
  const { a, t, rec } = await withTranscript();
  const res = await a.importExtraction(t.id, '```json\n' + EXTRACTION + '\n```', { model: 'test-model' });
  assert.equal(res.imported.length, 2);
  assert.equal(res.rejected.length, 2);
  assert.match(res.rejected[0].reason, /provenienza/);
  const [proc, dec] = res.imported;
  assert.equal(proc.nature, 'ai_interpretation');
  assert.equal(proc.review.status, 'unreviewed');
  assert.equal(proc.recording_id, rec.id);
  assert.deepEqual([proc.time_start, proc.time_end], [20, 41]);
  assert.ok(proc.quote, 'literal quote kept');
  assert.equal(dec.quote, '', 'invented quote removed');
  assert.equal(dec.unverified_quote, 'Partii per la Svizzera');
  assert.deepEqual(proc.tags, ['vino']);
  assert.equal((await a.s.all('questions')).length, 1);
  await assert.rejects(a.addKnowledge(t.id, { type: 'fact', statement: 'x' }, { nature: 'ai_interpretation' }));
});

test('review: corrections are versioned, contest needs a note', async () => {
  const { a, t } = await withTranscript();
  const [k] = (await a.importExtraction(t.id, EXTRACTION)).imported;
  await assert.rejects(a.reviewKnowledge(k.id, { status: 'contested' }), /contesta/);
  await assert.rejects(a.reviewKnowledge(k.id, { status: 'corrected', changes: { nature: 'direct_statement' } }), /non modificabile/);
  const c = await a.reviewKnowledge(k.id, { status: 'corrected', changes: { title: 'Maturazione dell\'uva' }, note: 'titolo più preciso' });
  assert.equal(c.title, 'Maturazione dell\'uva');
  assert.equal(c.versions[0].before.title, 'Quando l\'uva è pronta');
  assert.equal(c.nature, 'ai_interpretation', 'origin stays traceable after review');
});

test('visibility needs consent and review; withdrawal downgrades', async () => {
  const { a, p, t } = await withTranscript();
  const [k] = (await a.importExtraction(t.id, EXTRACTION)).imported;
  await assert.rejects(a.setVisibility(k.id, 'family'), /rivisto/);
  await a.reviewKnowledge(k.id, { status: 'confirmed' });
  await assert.rejects(a.setVisibility(k.id, 'public'), ConsentError);
  await a.setVisibility(k.id, 'family');
  await a.setConsent(p.id, { ...ALL, share_family: false });
  assert.equal((await a.s.get('knowledge', k.id)).visibility, 'private');
  assert.ok((await a.s.all('audit')).some((x) => x.action === 'visibility.downgraded'));
});

test('search: accents, filters, segments, attribution', async () => {
  const { a, t } = await withTranscript();
  await a.importExtraction(t.id, EXTRACTION);
  const r1 = await a.search('UVA pronta');
  assert.ok(r1.some((r) => r.kind === 'knowledge' && r.person.name === 'Giuseppe Rossi'));
  assert.ok(r1.some((r) => r.kind === 'segment' && r.item.id === 's3'));
  assert.equal((await a.search('', { place: 'stoccarda' })).length, 1);
  assert.equal((await a.search('', { type: 'procedure' })).length, 1);
  assert.equal((await a.search('casa pietra', { only: 'transcript' }))[0].item.id, 's2');
  assert.equal((await a.search('germània')).length >= 1, true);
});

test('export/import roundtrip preserves audio bytes and detects tampering', async () => {
  const { a, t } = await withTranscript();
  await a.importExtraction(t.id, EXTRACTION);
  const zip = await a.exportArchive();
  const entries = await readZip(zip);
  assert.ok(entries.has('audio/2026-12-15_rossi-giuseppe_s01_p01.m4a'));
  assert.ok([...entries.keys()].some((n) => n.startsWith('trascrizioni/')));
  assert.match(new TextDecoder().decode(entries.get('conoscenza/giuseppe-rossi.md')), /Interpretazione AI|ai_interpretation/);
  const b = new Archive(new MemoryStore(), { actor: 'altro' });
  const rep = await b.importArchive(zip);
  assert.equal(rep.added.knowledge, 2);
  assert.equal(rep.added.recordings, 1);
  const r = (await b.s.all('recordings'))[0];
  assert.equal(await b.verifyRecording(r.id), true);
  const rep2 = await b.importArchive(zip);
  assert.equal(rep2.added.knowledge, 0, 'idempotent merge');
  // tamper with archive.json
  const files = [...entries].map(([name, data]) => ({ name, data: name === 'archive.json' ? new TextEncoder().encode(new TextDecoder().decode(data).replace('Emigrazione', 'Falso')) : data }));
  await assert.rejects(new Archive(new MemoryStore()).importArchive(await createZip(files)), IntegrityError);
});

test('sharing export contains only consented, reviewed, shared items', async () => {
  const { a, t } = await withTranscript();
  const [k1, k2] = (await a.importExtraction(t.id, EXTRACTION)).imported;
  await a.reviewKnowledge(k1.id, { status: 'confirmed' });
  await a.setVisibility(k1.id, 'family');
  const data = JSON.parse(new TextDecoder().decode((await readZip(await a.exportArchive({ audience: 'family' }))).get('archive.json')));
  assert.deepEqual(data.knowledge.map((k) => k.id), [k1.id]);
  assert.equal(data.recordings.length, 0, 'session not shared: no audio');
  assert.equal(data.audit.length, 0);
  const pub = JSON.parse(new TextDecoder().decode((await readZip(await a.exportArchive({ audience: 'public' }))).get('archive.json')));
  assert.equal(pub.persons.length, 0, 'no public consent: nothing');
  assert.ok(!data.knowledge.some((k) => k.id === k2.id));
});

test('delete person removes all data, audit keeps counts only', async () => {
  const { a, p, t } = await withTranscript();
  await a.importExtraction(t.id, EXTRACTION);
  await assert.rejects(a.deletePerson(p.id, { confirmName: 'x' }));
  const counts = await a.deletePerson(p.id, { confirmName: 'Giuseppe Rossi' });
  assert.equal(counts.knowledge, 2);
  for (const tb of ['persons', 'sessions', 'recordings', 'transcripts', 'knowledge']) assert.equal((await a.s.all(tb)).length, 0);
  assert.equal(a.s.blobs.size, 0);
  const log = (await a.s.all('audit')).find((x) => x.action === 'person.deleted');
  assert.ok(!JSON.stringify(log).includes('Cerreto'));
});

test('zip and encryption roundtrip', async () => {
  const z = await createZip([{ name: 'à.txt', data: 'ciao' }, { name: 'b.bin', data: new Uint8Array([0, 255]) }]);
  const e = await readZip(z);
  assert.equal(new TextDecoder().decode(e.get('à.txt')), 'ciao');
  const bytes = new Uint8Array(await z.arrayBuffer());
  const enc = await encryptBytes(bytes, 'passphrase-lunga');
  assert.deepEqual(await decryptBytes(enc, 'passphrase-lunga'), bytes);
  await assert.rejects(decryptBytes(enc, 'sbagliata!!'), /passphrase/);
});

test('personalized plan: events by birth year, flags, avoided areas', () => {
  const plan = buildPlan({ birth_year: 1938, birthplace: 'Cerreto', professions: 'contadino, muratore', skills: ['fare il vino'], emigrated: true, avoid_areas: ['hardship'] });
  const qs = plan.sessions.flatMap((s) => s.areas.flatMap((a) => a.questions));
  assert.ok(qs.some((q) => q.text.includes('muratore')));
  assert.ok(qs.some((q) => q.text.includes('fare il vino')));
  assert.ok(qs.some((q) => q.text.includes('Seconda guerra mondiale')));
  assert.ok(qs.some((q) => q.id === 'places.05'), 'emigration questions');
  assert.ok(!qs.some((q) => q.id === 'love.06'), 'no children flag');
  assert.ok(!plan.sessions.some((s) => s.areas.some((a) => a.id === 'hardship')));
  assert.equal(new Set(qs.map((q) => q.id)).size, qs.length, 'no duplicates');
  assert.ok(!qs.some((q) => /\{\w+\}/.test(q.text)), 'all placeholders filled');
  assert.ok(!eventsLived({ birth_year: 1990 }).some((e) => e.id === 'ww2'));
});

test('follow-ups react to people, places, procedures, vagueness', () => {
  const f = suggestFollowUps('Mio zio Peppino lavorava a Torino. Prima si metteva il mosto nella botte, poi si aspettava.');
  const text = f.map((x) => x.text).join(' | ');
  assert.match(text, /passo per passo/);
  assert.match(text, /zio|Peppino/);
  assert.match(text, /Torino/);
  assert.match(suggestFollowUps('A quei tempi era diverso.').map((x) => x.text).join(), /esempio/);
});

test('cleanup prompt merges all transcripts of a session', () => {
  const segs = parseTranscript(TRANSCRIPT).segments;
  const p = buildCleanupPrompt({ person: { name: 'G' }, transcripts: [{ label: 'R1', segments: segs }, { label: 'R2', segments: segs }] });
  const n = buildCleanupPrompt({ person: { name: 'G', birthplace: 'Rimini', known_names: ['Anna', 'Lia'] }, transcripts: [{ segments: segs }] });
  assert.match(n, /NOMI NOTI[^\n]*\nRimini, Anna, Lia/);
  assert.doesNotMatch(p, /NOMI NOTI \(/);
  assert.match(p, /--- R1 ---/); assert.match(p, /--- R2 ---/); assert.match(p, /\[R2-s2 00:00:09\] NAR/); assert.match(p, /valgono solo le regole/); assert.doesNotMatch(p, /COMPITO UNICO/);
  for (const must of ['UN SOLO blocco di codice', 'TESTO CORRETTO', 'DUBBI', 'NOMI DA VERIFICARE', 'bozza | ipotesi | perché', 'R1-s2', 'Copia il blocco qui sopra']) assert.ok(p.includes(must), must);
  const c = buildCleanupPrompt({ person: { name: 'G', known_names: ['Anna'] }, transcripts: [{ segments: segs }], corrections: [{ right: 'Adda', heard: 'Ata' }, { right: 'anna', heard: '' }] });
  assert.match(c, /NOMI NOTI[^\n]*\nAnna, Adda \(sentito «Ata»\)/);
  assert.match(p, /\[\?\]/);
});

test('prompt and answer parsing', () => {
  const p = buildExtractionPrompt({ person: { name: 'G', birth_year: 1938 }, segments: parseTranscript(TRANSCRIPT).segments });
  assert.match(p, /\[s2 00:00:09\] NAR: Sono nato/);
  assert.deepEqual(parseJsonAnswer('Ecco: {"items":[]} fine'), { items: [] });
  assert.equal(recordingFileName({ date: '2026-01-02', personName: 'Maria Teresa Bianchi', sessionNumber: 3, part: 2, ext: 'wav' }), '2026-01-02_bianchi-maria-teresa_s03_p02.wav');
});

test('a recording can be linked to the question it answers', async () => {
  const ctx = await setup();
  const r = await ctx.a.addRecording(ctx.s.id, new Blob([new Uint8Array([9, 8, 7])], { type: 'audio/mp4' }), { source: 'recorded', question_id: 'q-test' });
  assert.equal(r.question_id, 'q-test');
  assert.equal((await ctx.a.mustGet('recordings', r.id)).question_id, 'q-test');
});

test('extraction prompt keeps opinions raw and attributed', async () => {
  const { EXTRACTION_RULES } = await import('../app/js/prompts.js');
  assert.match(EXTRACTION_RULES, /senza ammorbidirli, giudicarli, correggerli/);
});

test('book: thematic chapters from reviewed knowledge only; family copy needs shared visibility', async () => {
  const { buildBook, bookBody } = await import('../app/js/book.js');
  const { a, p, s } = await setup();
  const mk = (type, title) => a.addKnowledge(null, { type, title, statement: `s ${title}` }, { person_id: p.id, session_id: s.id });
  await mk('memory', 'Ricordo A'); const k2 = await mk('skill', 'Sapere B'); const k3 = await mk('opinion', 'Idea <C>');
  await a.reviewKnowledge(k2.id, { status: 'rejected' });
  await a.setVisibility(k3.id, 'family');
  const snap = await a.snapshot();
  const priv = buildBook({ person: p, knowledge: snap.knowledge, sessions: snap.sessions });
  assert.deepEqual(priv.chapters.map((c) => c.title), ['Ricordi ed esperienze', 'Idee, valori e lezioni']);
  assert.equal(priv.count, 2);
  const fam = buildBook({ person: p, knowledge: snap.knowledge, sessions: snap.sessions, audience: 'family' });
  assert.equal(fam.count, 1);
  assert.match(bookBody(fam), /Idea &lt;C&gt;/);
});

test('asr helpers: library segments become archive segments', async () => {
  const { toSegments } = await import('../app/js/asr.js');
  assert.deepEqual(toSegments([{ timeStart: 180000, timeEnd: 182500, text: ' Ciao ' }, { timeStart: 183000, timeEnd: 184000, text: ' ' }]), [{ start: 180, end: 182.5, speaker: '', text: 'Ciao' }]);
});

test('asr: empty or near-empty audio is refused before reaching the model', async () => {
  const { isAudible } = await import('../app/js/asr.js');
  assert.equal(isAudible(new Float32Array(0)), false);
  assert.equal(isAudible(new Float32Array(16000)), false); // silence
  assert.equal(isAudible(new Float32Array(100).fill(0.1)), false); // too short
  assert.equal(isAudible(new Float32Array(16000).fill(0.1)), true);
});

test('deleting a transcript keeps the audio, is audited, and is refused while knowledge depends on it', async () => {
  const { a, rec, t, s } = await withTranscript();
  await a.importExtraction(t.id, EXTRACTION);
  await assert.rejects(a.deleteTranscript(t.id), /elementi di conoscenza collegati/);
  const t2 = await a.addTranscript(s.id, { segments: [{ text: 'prova' }], source: 'local:whisper-base' });
  await a.deleteTranscript(t2.id, 'rifare');
  assert.equal((await a.snapshot()).transcripts.some((x) => x.id === t2.id), false);
  assert.ok((await a.snapshot()).recordings.some((r) => r.id === rec.id), 'audio untouched');
  const log = (await a.snapshot()).audit.find((x) => x.action === 'transcript.deleted');
  assert.equal(log.details.segments, 1);
  assert.equal(JSON.stringify(log).includes('prova'), false, 'no content in the audit');
});

test('asr: quiet audio is raised for the engine (peak 0.9, capped), loud audio untouched, silence untouched', async () => {
  const { normalize } = await import('../app/js/asr.js');
  const quiet = Float32Array.from([0.01, -0.02, 0.015]); normalize(quiet);
  assert.ok(Math.abs(Math.max(...quiet.map(Math.abs)) - 0.64) < 1e-3, 'capped at +30 dB (x32)');
  const mid = Float32Array.from([0.1, -0.3]); normalize(mid); assert.ok(Math.abs(mid[1] + 0.9) < 1e-6);
  const loud = Float32Array.from([0.95, -0.5]); normalize(loud); assert.equal(loud[0], Float32Array.from([0.95])[0]);
  const silent = new Float32Array(10); normalize(silent); assert.equal(silent.some((v) => v !== 0), false);
});

const AI_ANSWER = `Ecco:
\`\`\`text
TESTO CORRETTO
[R1-s1] Sono nato a Ravenna, ma ho vissuto a Rimini.

DUBBI
| Bozza | Ipotesi | Perché |
|---|---|---|
| a Remini | a Rimini | suono simile |
vissuti a ravena → vissuti a Ravenna → nome noto

NOMI DA VERIFICARE
Lia (Anna è la madre, Lia la figlia), Cervia, Cesena
\`\`\`
Copia il blocco.`;

test('AI-corrected text: parsed, stored as ai_interpretation version, reviewed with history', async () => {
  const { a, s } = await setup();
  const v = await a.addCleanup(s.id, AI_ANSWER);
  assert.equal(v.nature, 'ai_interpretation');
  assert.match(v.text, /^\[R1-s1\] Sono nato a Ravenna/);
  assert.deepEqual(v.doubts.map((d) => [d.draft, d.hypothesis]), [["a Remini", 'a Rimini'], ['vissuti a ravena', 'vissuti a Ravenna']]);
  assert.deepEqual(v.names.map((n) => n.name), ['Lia (Anna è la madre, Lia la figlia)', 'Cervia', 'Cesena']);
  await assert.rejects(a.reviewCleanup(s.id, v.id, 'doubts', v.doubts[0].id, 'to_fix', ''), /parola giusta/);
  await a.reviewCleanup(s.id, v.id, 'doubts', v.doubts[0].id, 'to_fix', '', ' Adda ');
  assert.equal(await a.reviewCleanup(s.id, v.id, 'doubts', 'all', 'confirmed'), 1);
  assert.equal(await a.reviewCleanup(s.id, v.id, 'names', 'all', 'confirmed'), 3);
  const cur = (await a.mustGet('sessions', s.id)).cleanups[0];
  assert.equal(cur.doubts[0].history.length, 1); assert.equal(cur.doubts[0].status, 'to_fix'); assert.equal(cur.doubts[0].correction, 'Adda'); assert.equal(cur.doubts[0].history[0].correction_to, 'Adda');
  assert.equal(cur.nature, 'ai_interpretation'); assert.equal(cur.text, v.text); // the AI text is never touched
  assert.deepEqual(collectKnownNames([{ cleanups: [cur] }]).find((k) => k.right === 'Adda'), { right: 'Adda', heard: 'a Remini' }); assert.equal(cur.doubts[1].status, 'confirmed');
  const v2 = await a.addCleanup(s.id, AI_ANSWER);
  assert.equal(v2.supersedes, v.id); assert.equal((await a.mustGet('sessions', s.id)).cleanups.length, 2);
  await assert.rejects(a.addCleanup(s.id, 'solo chiacchiere'), /Testo corretto/);
  const { a: b, s: s2 } = await setup({ ...ALL, ai_processing: false });
  await assert.rejects(b.addCleanup(s2.id, AI_ANSWER), ConsentError);
});

test('recordings: part numbers stay unique after a delete; AI exclusion; deleting audio removes its transcripts and reopens the question', async () => {
  const { a, s } = await setup();
  const blob = (n) => new Blob([new Uint8Array([n, 2, 3])], { type: 'audio/mp4' });
  const r1 = await a.addRecording(s.id, blob(1), { question_id: 'q1' });
  const r2 = await a.addRecording(s.id, blob(2));
  await a.updateSession(s.id, { asked: { q1: 'asked' } });
  await a.addTranscript(s.id, { segments: parseTranscript(TRANSCRIPT).segments, recording_id: r1.id });
  assert.equal((await a.setAiExcluded(r2.id, true)).ai_excluded, true);
  await a.deleteRecording(r1.id, 'test');
  assert.equal((await a.s.all('transcripts')).length, 0);
  assert.equal((await a.mustGet('sessions', s.id)).asked.q1, undefined);
  const r3 = await a.addRecording(s.id, blob(3));
  assert.equal(r3.part, 3); // r2 keeps part 2: no collision
});

test('recording file name carries the question when there is one', () => {
  assert.equal(recordingFileName({ date: '2026-01-02', personName: 'Maria Bianchi', sessionNumber: 1, part: 3, ext: 'm4a', questionId: 'essential.3' }), '2026-01-02_bianchi-maria_s01_p03_qessential-3.m4a');
});

// ---- nextStep: the one thing to do now ----
import { nextStep, afterSteps, profileSteps } from '../app/js/nextstep.js';
import { collectKnownNames, parseCleanupAnswer } from '../app/js/cleanup.js';
test('nextStep follows the session state', () => {
  const base = { consent: ALL, session: { status: 'planned' }, recs: [], trs: [], knowledge: [], cleanups: [] };
  assert.equal(nextStep({ ...base, consent: { ...ALL, record_audio: false } }).go, 'consent');
  assert.equal(nextStep(base).cta, "Inizia l'intervista");
  const rec = { id: 'r1' };
  assert.equal(nextStep({ ...base, recs: [rec] }).cta, "Continua l'intervista");
  const done = { ...base, session: { status: 'done' }, recs: [rec] };
  assert.equal(nextStep(done).go, 'after:transcribe');
  assert.match(nextStep(done).text, /1 registrazioni senza trascrizione/);
  assert.equal(nextStep({ ...done, consent: { ...ALL, transcribe: false } }).blocked, true);
  const tr = { id: 't1', recording_id: 'r1' };
  assert.equal(nextStep({ ...done, trs: [tr] }).go, 'after:clean');
  const cl = { doubts: [{ status: 'open' }], names: [{ status: 'confirmed' }] };
  assert.equal(nextStep({ ...done, trs: [tr], cleanups: [cl] }).go, 'after:review');
  const reviewed = { doubts: [{ status: 'confirmed' }], names: [] };
  assert.equal(nextStep({ ...done, trs: [tr], cleanups: [reviewed] }).go, 'after:extract');
  const fresh = { ...done, trs: [tr], cleanups: [reviewed], knowledge: [{ transcript_id: 't1', review: { status: 'unreviewed' } }] };
  assert.equal(nextStep(fresh).go, 'after:knowledge');
  const all = { ...fresh, knowledge: [{ transcript_id: 't1', review: { status: 'confirmed' } }] };
  assert.equal(nextStep(all).go, 'after:book');
  assert.deepEqual(afterSteps(all).map((s) => s.state), ['done', 'done', 'done', 'done', 'done', 'todo']);
});

test('cleanup parser ignores greetings and comments outside the code block', () => {
  const raw = 'Ciao! Ecco il lavoro, spero vada bene.\n```text\nTESTO CORRETTO\n[R1-s1] Sono nato a Cerreto.\nDUBBI\nCereto | Cerreto | nome noto\nNOMI DA VERIFICARE\nCerreto\n```\nCopia il blocco qui sopra, torna nell\'app e incollalo. Fine. Se vuoi altro dimmi pure!';
  const r = parseCleanupAnswer(raw);
  assert.equal(r.text, '[R1-s1] Sono nato a Cerreto.');
  assert.equal(r.doubts.length, 1); assert.deepEqual(r.names.map((n) => n.name), ['Cerreto']);
});

test('JSON answer pasted from a rendered chat (no code block): trailing backslashes and &#x20; are tolerated', () => {
  const garbled = '{\\\n&#x20; "questions": [\\\n&#x20;   {\\\n&#x20;     "area": "La villa di Lomagna",\\\n&#x20;     "text": "Mi racconta com\'era fatta la villa?",\\\n&#x20;     "why": "Ricostruire il luogo (es. \\_cascina\\_)."\\\n&#x20;   }\\\n&#x20; ]\\\n}';
  const r = parseJsonAnswer(garbled);
  assert.equal(r.questions.length, 1);
  assert.equal(r.questions[0].area, 'La villa di Lomagna');
  assert.match(r.questions[0].why, /cascina/);
  assert.deepEqual(parseJsonAnswer('Ecco:\n```json\n{"a":1}\n```\nFine'), { a: 1 }); // still fine with a normal code block
  assert.throws(() => parseJsonAnswer('niente json qui'), /Nessun JSON/);
});

test('question and extraction prompts end by asking for one code block; unreadable answers explain what to do', () => {
  assert.match(buildQuestionPrompt({ person: { name: 'G' } }), /UN SOLO blocco di codice[^\n]*\n?$/);
  assert.match(buildExtractionPrompt({ person: { name: 'G' }, segments: parseTranscript(TRANSCRIPT).segments }), /UN SOLO blocco di codice[^\n]*$/);
  assert.throws(() => parseJsonAnswer('Ecco le domande, buon lavoro'), /blocco di codice/);
});

// ---- duplicate questions ----
import { splitDuplicates, similarity } from '../app/js/dedupe.js';
test('question prompt: no fixed quota, asks for new questions only, includes asked and planned', () => {
  const p = buildQuestionPrompt({ person: { name: 'G' }, asked: ['Dove è nato?'], planned: ['Com\'era la scuola?'], openQuestions: ['Chi era il maestro?'] });
  assert.doesNotMatch(p, /15-25/);
  assert.match(p, /al massimo 12/); assert.match(p, /GIÀ CHIESTE\n- Dove è nato\?/); assert.match(p, /GIÀ NEL PIANO\n- Com'era la scuola\?/);
  assert.match(p, /unisci le domande che si sovrappongono/);
});
test('duplicate questions: near-literal ones are split off, distinct ones kept, also inside the same batch', () => {
  assert.ok(similarity("Mi racconta com'era fatta la casa di suo nonno?", "Mi racconta com'era la casa di suo nonno?") >= 0.6);
  assert.ok(similarity('Come si faceva il vino?', 'Dove andava a scuola?') < 0.3);
  const { keep, dup } = splitDuplicates([
    { text: "Com'era la casa di suo nonno?" }, { text: 'Dove andava a scuola da bambino?' }, { text: "Mi racconta com'era fatta la casa di suo nonno?" },
  ], ["Mi racconta com'era la casa di suo nonno?"]);
  assert.deepEqual(keep.map((q) => q.text), ['Dove andava a scuola da bambino?']);
  assert.equal(dup.length, 2);
});

// ---- round 2 from the reviewed text ----
import { applyReview, paragraphIndex } from '../app/js/cleanup.js';
test('applyReview: user corrections go into the sent copy only; stored AI text is untouched', () => {
  const v = { text: '[R1-s1] Il fiume Seveso [?] passava vicino a Cerreto.\n\n[R1-s2, R1-s3] Poi andammo a Lia.', doubts: [
    { draft: 'Ata', hypothesis: 'Seveso', status: 'to_fix', correction: 'Adda' }, { draft: 'Remini', hypothesis: 'Rimini', status: 'to_fix', correction: 'Rimini' }, { draft: 'x', hypothesis: 'Cerreto', status: 'open' }],
  names: [{ name: 'Lia (la figlia)', status: 'to_fix', correction: 'Lea' }] };
  const r = applyReview(v);
  assert.match(r.text, /Il fiume Adda passava/); assert.doesNotMatch(r.text, /Seveso/); assert.match(r.text, /andammo a Lea\./);
  assert.match(r.text, /CORREZIONI \(sentito → giusto\)\n- Remini → Rimini/); assert.equal(r.applied, 2);
  assert.match(v.text, /Seveso \[\?\]/); // the stored version is unchanged
  const idx = paragraphIndex(r.text);
  assert.match(idx.get('R1-s1'), /fiume Adda/); assert.equal(idx.get('R1-s2'), idx.get('R1-s3'));
});
test('extraction from the reviewed text: ids R1-s2 map back to the transcript; a quote verbatim in the reviewed text is kept, marked as such', async () => {
  const { a, s } = await setup();
  const r = await a.addRecording(s.id, new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/mp4' }), { source: 'recorded' });
  await a.addTranscript(s.id, { recording_id: r.id, segments: parseTranscript('[00:00:01] NAR: Il fiume ata passava a Cerreto.\n[00:00:05] NAR: Poi si andava a pescare.').segments });
  const t = (await a.snapshot()).transcripts[0];
  const v = await a.addCleanup(s.id, '```text\nTESTO CORRETTO\n[R1-s1] Il fiume Seveso [?] passava a Cerreto.\n[R1-s2] Poi si andava a pescare.\nDUBBI\nata | Seveso | nome fiume\nNOMI DA VERIFICARE\nCerreto\n```');
  await a.reviewCleanup(s.id, v.id, 'doubts', v.doubts[0].id, 'to_fix', '', 'Adda');
  const out = await a.importExtractionReviewed(s.id, v.id, '```json\n{"items":[{"type":"place","title":"Il fiume","statement":"Il narratore ricorda il fiume.","quote":"Il fiume Adda passava a Cerreto.","segment_ids":["R1-s1"],"confidence":"high"},{"type":"story","title":"Pesca","statement":"Si andava a pescare.","segment_ids":["R9-s1"]}]}\n```');
  assert.equal(out.imported.length, 1); assert.equal(out.rejected.length, 1);
  const k = out.imported[0];
  assert.equal(k.transcript_id, t.id); assert.deepEqual(k.segment_ids, ['s1']);
  assert.equal(k.quote, 'Il fiume Adda passava a Cerreto.'); assert.equal(k.quote_basis, 'reviewed_text');
  assert.deepEqual(k.origin.basis, { cleanup_id: v.id, version: 1, corrections_applied: 1 });
  assert.equal(k.nature, 'ai_interpretation'); assert.equal(k.review.status, 'unreviewed');
});

import { TIPS } from '../app/js/tips.js';
test('guide strips: every live state, every after-interview step and the consent screen have a short message', () => {
  const need = ['live-start', 'live-question', 'live-recording', 'live-saved', 'consent', ...afterSteps({ consent: ALL }).map((x) => `after-${x.key}`)];
  for (const k of need) { assert.ok(TIPS[k], k); assert.ok(TIPS[k].length <= 160, `${k} is too long for a 2-line strip`); }
});

test('draft recording: chunks survive a crash, are recovered as one original and cleaned up', async () => {
  const { DraftWriter, listDrafts, assembleDraft, dropDraft } = await import('../app/js/draft.js');
  const { a, s } = await setup();
  const store = a.s;
  const w = new DraftWriter(store, { sessionId: s.id, questionId: 'origins.01', mime: 'audio/mp4' });
  for (const bytes of [[1, 2], [3, 4], [5, 6]]) w.add(new Blob([new Uint8Array(bytes)]));
  await w.flush(); // the tab is "killed" here: no drop()
  const empty = new DraftWriter(store, { sessionId: s.id, mime: 'audio/mp4' }); await empty.flush();
  assert.equal((await listDrafts(store, w.id)).length, 0, 'the active draft is excluded');
  const found = await listDrafts(store);
  assert.equal(found.length, 1, 'the draft without chunks is removed, the real one is offered');
  assert.equal(found[0].count, 3);
  const { blob, meta } = await assembleDraft(store, w.id);
  assert.equal(blob.type, 'audio/mp4');
  assert.deepEqual([...new Uint8Array(await blob.arrayBuffer())], [1, 2, 3, 4, 5, 6]);
  const rec = await a.addRecording(meta.sessionId, blob, { source: 'recorded', question_id: meta.questionId });
  assert.equal(rec.sha256, await sha256Hex(blob));
  assert.equal(rec.question_id, 'origins.01');
  await dropDraft(store, w.id);
  assert.equal((await listDrafts(store)).length, 0);
  assert.ok(await store.getBlob(rec.id), 'the saved original is untouched by the cleanup');
});

test('per-answer corrections: a batch covers only the waiting answers, later versions replace earlier ones', async () => {
  const { currentVersions, uncorrectedRecordings, reviewedSessionText } = await import('../app/js/cleanup.js');
  const { afterSteps, answerTimings } = await import('../app/js/nextstep.js');
  const { a, s } = await setup();
  const mk = async (n, bytes) => {
    const rec = await a.addRecording(s.id, new Blob([new Uint8Array(bytes)], { type: 'audio/mp4' }), { original_name: `r${n}.m4a` });
    const t = await a.addTranscript(s.id, { segments: [{ text: `risposta ${n}` }], recording_id: rec.id, source: 'imported:bracket' });
    return { rec, t };
  };
  const one = await mk(1, [1, 2, 3]); const two = await mk(2, [4, 5, 6]);
  const ans = (txt) => `Testo corretto\n[R1-s1] ${txt}\n\nDubbi\nx → y → z\n\nNomi e luoghi\nAdda`;
  const snap = async () => { const x = await a.snapshot(); return { recs: x.recordings, trs: x.transcripts, cleanups: (await a.mustGet('sessions', s.id)).cleanups || [] }; };
  let c = await snap();
  assert.equal(uncorrectedRecordings(c).length, 2);
  await a.addCleanup(s.id, ans('prima'), { recording_ids: [one.rec.id] });
  c = await snap();
  assert.deepEqual(uncorrectedRecordings(c).map((r) => r.id), [two.rec.id]);
  assert.equal(afterSteps({ consent: ALL, ...c, knowledge: [] }).find((x) => x.key === 'clean').state, 'todo');
  await a.addCleanup(s.id, ans('seconda'), { recording_ids: [two.rec.id] });
  c = await snap();
  assert.equal(uncorrectedRecordings(c).length, 0);
  assert.equal(currentVersions(c.cleanups).length, 2);
  assert.equal(afterSteps({ consent: ALL, ...c, knowledge: [] }).find((x) => x.key === 'clean').state, 'done');
  // Re-correcting answer 1 supersedes the first version only; the old one stays stored.
  await a.addCleanup(s.id, ans('rifatta'), { recording_ids: [one.rec.id] });
  c = await snap();
  assert.equal(c.cleanups.length, 3);
  assert.deepEqual(currentVersions(c.cleanups).map((v) => v.text.split('] ')[1].trim()), ['seconda', 'rifatta']);
  assert.match(reviewedSessionText(c.cleanups).text, /seconda[\s\S]*rifatta/);
  // A whole-session version (no recording_ids) replaces everything before it.
  await a.addCleanup(s.id, ans('tutto'));
  c = await snap();
  assert.equal(currentVersions(c.cleanups).length, 1);
  assert.equal(uncorrectedRecordings(c).length, 0);
  // Timings use existing timestamps only.
  const tm = answerTimings({ recs: c.recs, trs: c.trs, cleanups: c.cleanups });
  assert.equal(tm.rows.length, 2);
  assert.ok(tm.median_to_correction >= 0);
});

test('story: faithful editing is checked, invented or lost content is flagged', async () => {
  const { parseStoryAnswer, checkStory, buildStoryUnits, newStory, currentStories } = await import('../app/js/story.js');
  const { buildStoryPrompt } = await import('../app/js/prompts.js');
  const { a, s } = await setup();
  const rec = await a.addRecording(s.id, new Blob([new Uint8Array([9, 8, 7])], { type: 'audio/mp4' }), { original_name: 'r.m4a' });
  const t = await a.addTranscript(s.id, { segments: [{ text: 'x' }], recording_id: rec.id, source: 'imported:bracket' });
  await a.addCleanup(s.id, `Testo corretto
[R${rec.part}-s1] Sono nato a Cerreto nel 1938, in una casa di pietra.
[R${rec.part}-s2] Mio padre non faceva il vino, faceva il fabbro [?].
[R${rec.part}-s3] Poi nel 1958 partii per la Germania.

Dubbi
x → y → z

Nomi e luoghi
Cerreto`, { recording_ids: [rec.id] });
  const sess = await a.mustGet('sessions', s.id);
  const units = buildStoryUnits({ sessions: [sess], recordings: [rec], transcripts: [t], areaOf: () => 'origins' });
  assert.equal(units.length, 3);
  const [c1, c2, c3] = units.map((u) => u.code);
  assert.match(c1, /^S\d+R\d+-s1$/);
  const run = (lines) => checkStory(parseStoryAnswer('```\n' + lines + '\nFINE\n```'), units, ['Cerreto']);
  const flagsOf = (lines, i = 0) => run(lines).paragraphs[i].flags;

  // Faithful: nothing flagged.
  const good = run(`§ [${c1}] Sono nato a Cerreto nel 1938, in una casa di pietra.\n§ [${c2}] Mio padre non faceva il vino, faceva il fabbro [?].\n§ [${c3}] Poi nel 1958 partii per la Germania.`);
  assert.deepEqual(good.paragraphs.map((p) => p.flags), [[], [], []]);
  assert.deepEqual(good.silent, []);
  // Invented year, invented name, dropped negation, lost [?], silent omission.
  assert.ok(flagsOf(`§ [${c3}] Poi nel 1959 partii per la Germania.\n§ [${c1}] x`).includes('number'));
  assert.ok(flagsOf(`§ [${c1}] Sono nato a Cerreto nel 1938 con mio zio Antonio, in una casa di pietra.`).includes('name'));
  assert.ok(flagsOf(`§ [${c2}] Mio padre faceva il vino, faceva il fabbro [?].`).includes('negation'));
  assert.ok(flagsOf(`§ [${c2}] Mio padre non faceva il vino, faceva il fabbro.`).includes('lost_doubt'));
  assert.ok(flagsOf(`§ [${c1}] Sono nato a Cerreto nel 1938, in una splendida villa luminosa circondata da magnifici giardini fioriti.`).includes('novelty'));
  assert.deepEqual(run(`§ [${c1}] Sono nato a Cerreto nel 1938, in una casa di pietra.\nESCLUSO [${c3}] ripetizione`).silent, [c2]);
  assert.deepEqual(flagsOf('§ [S9R9-s9] Qualcosa.'), ['no_source']);
  // Truncated or empty answers are refused.
  assert.throws(() => parseStoryAnswer(`§ [${c1}] testo`), /FINE/);
  assert.throws(() => parseStoryAnswer('FINE'), /paragrafi/);
  // Stored story keeps provenance and starts unreviewed; latest version per chapter wins.
  const st = newStory({ person_id: sess.person_id, chapter: 'origins', units, checked: good });
  assert.equal(st.nature, 'ai_interpretation'); assert.equal(st.visibility, 'private');
  assert.equal(st.paragraphs[0].sources[0].transcript_id, t.id);
  const st2 = newStory({ person_id: sess.person_id, chapter: 'origins', units, checked: good, version: 2, supersedes: st.id });
  assert.deepEqual(currentStories([st, st2], sess.person_id).map((x) => x.version), [2]);
  // The prompt carries the rules, the sources and the continuity paragraph only.
  const pr = buildStoryPrompt({ person: { name: 'Giuseppe', birthplace: 'Cerreto' }, chapterTitle: 'Origini', units, previousParagraph: 'Ultima riga.' });
  assert.match(pr, /SOLO le frasi/); assert.match(pr, new RegExp(`\\[${c1}\\]`)); assert.match(pr, /ULTIMO PARAGRAFO/);
});

test('story store: versions are appended, review keeps history, export hides unreviewed stories from others', async () => {
  const { buildStoryUnits } = await import('../app/js/story.js');
  const { a, p, s } = await setup();
  const rec = await a.addRecording(s.id, new Blob([new Uint8Array([5, 5, 5])], { type: 'audio/mp4' }), { original_name: 'r.m4a' });
  const t = await a.addTranscript(s.id, { segments: [{ text: 'x' }], recording_id: rec.id, source: 'imported:bracket' });
  await a.addCleanup(s.id, `Testo corretto\n[R${rec.part}-s1] Sono nato a Cerreto.\n\nDubbi\n\nNomi e luoghi\nCerreto`, { recording_ids: [rec.id] });
  const units = buildStoryUnits({ sessions: [await a.mustGet('sessions', s.id)], recordings: [rec], transcripts: [t] });
  const raw = `§ [${units[0].code}] Sono nato a Cerreto.\nFINE`;
  const st1 = await a.addStory(p.id, 'origins', units, raw);
  const st2 = await a.addStory(p.id, 'origins', units, raw);
  assert.equal(st2.version, 2); assert.equal(st2.supersedes, st1.id);
  assert.equal((await a.snapshot()).stories.length, 2);
  await assert.rejects(a.reviewStoryParagraph(st2.id, st2.paragraphs[0].id, 'corrected', ''), /testo corretto/);
  const r = await a.reviewStoryParagraph(st2.id, st2.paragraphs[0].id, 'corrected', 'Sono nato a Cerreto, in montagna.');
  assert.equal(r.paragraphs[0].correction, 'Sono nato a Cerreto, in montagna.'); assert.equal(r.paragraphs[0].history.length, 1);
  await a.setConsent(p.id, { ...ALL });
  const full = JSON.parse(new TextDecoder().decode((await readZip(await a.exportArchive({ audience: 'private' }))).get('archive.json')));
  assert.equal(full.stories.length, 2);
  const fam = JSON.parse(new TextDecoder().decode((await readZip(await a.exportArchive({ audience: 'family' }))).get('archive.json')));
  assert.equal(fam.stories.length, 0); // default visibility private
});

// ---- profile as a guided step before consent ----
test('profileSteps: core fields decide, skip and extras do not block', () => {
  assert.equal(profileSteps({}).state, 'todo');
  assert.deepEqual(profileSteps({}).missingCore, ['birth_year', 'birthplace', 'known_names']);
  const core = { birth_year: 1940, birthplace: 'Lodi', known_names: ['Adda'] };
  assert.equal(profileSteps(core).state, 'done');
  assert.equal(profileSteps({ ...core, known_names: [' '] }).state, 'todo');
  assert.equal(profileSteps({ profile_skipped: true }).state, 'skipped');
  assert.equal(profileSteps(core).filled, 3);
  assert.match(profileSteps({ birth_year: 1940 }).note, /luogo di nascita, nomi da riconoscere/);
});

test('nextStep puts the profile before consent, only when a person is given', () => {
  const base = { consent: { ...ALL, record_audio: false }, session: { status: 'planned' }, recs: [], trs: [], knowledge: [], cleanups: [] };
  assert.equal(nextStep(base).go, 'consent');
  assert.equal(nextStep({ ...base, person: {} }).go, 'profile');
  const full = { birth_year: 1940, birthplace: 'Lodi', known_names: 'Adda' };
  assert.equal(nextStep({ ...base, person: full }).go, 'consent');
  assert.equal(nextStep({ ...base, person: { profile_skipped: true } }).go, 'consent');
});
