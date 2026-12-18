// Domain service: every write goes through here so that consent, provenance and audit are enforced
// in one place, whatever the UI. Storage is injected (MemoryStore / IDBStore).
import { SCHEMA_VERSION, VISIBILITY, VISIBILITY_CONSENT, CONSENT_SCOPES, REVIEW_STATES, KNOWLEDGE_TYPES, normalizeKnowledgeInput, ValidationError } from './schema.js';
import { uid, nowIso, sha256Hex, fold, slug, recordingFileName, extFromMime } from './util.js';
import { parseJsonAnswer } from './prompts.js';
import { segmentsToVtt } from './transcript.js';
import { createZip, readZip } from './zip.js';
import { search } from './search.js';
import { parseStoryAnswer, checkStory, newStory } from './story.js';
import { parseCleanupAnswer, newCleanupVersion, CLEANUP_STATES, reviewedSessionText, paragraphIndex } from './cleanup.js';

export class ConsentError extends Error {}
export class IntegrityError extends Error {}

const EMPTY_SCOPES = Object.fromEntries(Object.keys(CONSENT_SCOPES).map((k) => [k, false]));
const rank = (v) => VISIBILITY.indexOf(v);

export class Archive {
  constructor(store, { actor = 'utente' } = {}) { this.s = store; this.actor = actor; }

  async log(action, entity, entity_id, details = {}) {
    await this.s.put('audit', { id: uid('a_'), at: nowIso(), actor: this.actor, action, entity, entity_id, details });
  }

  async mustGet(table, id) {
    const x = await this.s.get(table, id);
    if (!x) throw new ValidationError(`${table}/${id} non trovato`);
    return x;
  }

  // ---------- persons ----------
  async createPerson(data) {
    if (!String(data?.name || '').trim()) throw new ValidationError('nome obbligatorio');
    const p = { avoid_areas: [], ...data, name: data.name.trim(), id: uid('p_'), created_at: nowIso(), updated_at: nowIso(), created_by: this.actor };
    await this.s.put('persons', p);
    await this.log('person.created', 'persons', p.id);
    return p;
  }

  async updatePerson(id, patch) {
    const p = { ...(await this.mustGet('persons', id)), ...patch, id, updated_at: nowIso() };
    await this.s.put('persons', p);
    await this.log('person.updated', 'persons', id, { fields: Object.keys(patch) });
    return p;
  }

  // ---------- consent (append-only history) ----------
  async setConsent(person_id, scopes, { method = 'verbal_recorded', notes = '', evidence = '', decided_by = '' } = {}) {
    await this.mustGet('persons', person_id);
    const prev = await this.currentConsentRecord(person_id);
    const c = {
      id: uid('c_'), person_id, scopes: { ...EMPTY_SCOPES, ...pickBool(scopes) }, method, notes, evidence,
      decided_by: decided_by || 'narratore', recorded_by: this.actor, given_at: nowIso(), supersedes: prev?.id || null,
    };
    await this.s.put('consents', c);
    await this.log('consent.set', 'consents', c.id, { person_id, scopes: c.scopes });
    // Withdrawn sharing scopes: downgrade anything now exceeding consent.
    await this.enforceVisibility(person_id, c.scopes);
    return c;
  }

  async currentConsentRecord(person_id) {
    const all = (await this.s.all('consents')).filter((c) => c.person_id === person_id);
    const superseded = new Set(all.map((c) => c.supersedes).filter(Boolean));
    return all.filter((c) => !superseded.has(c.id)).sort((a, b) => b.given_at.localeCompare(a.given_at))[0] || null;
  }

  async consentFor(person_id) { return { ...EMPTY_SCOPES, ...(await this.currentConsentRecord(person_id))?.scopes }; }

  async requireConsent(person_id, scope) {
    if (!(await this.consentFor(person_id))[scope]) throw new ConsentError(`Manca il consenso: «${CONSENT_SCOPES[scope]}»`);
  }

  async enforceVisibility(person_id, scopes) {
    const allowed = (v) => !VISIBILITY_CONSENT[v] || scopes[VISIBILITY_CONSENT[v]];
    for (const table of ['knowledge', 'sessions']) {
      for (const x of (await this.s.all(table)).filter((k) => k.person_id === person_id && !allowed(k.visibility || 'private'))) {
        const from = x.visibility;
        x.visibility = 'private';
        await this.s.put(table, x);
        await this.log('visibility.downgraded', table, x.id, { from, reason: 'consenso ritirato' });
      }
    }
  }

  // ---------- sessions ----------
  async createSession(person_id, data = {}) {
    await this.mustGet('persons', person_id);
    const n = (await this.s.all('sessions')).filter((s) => s.person_id === person_id).length + 1;
    const s = { number: n, date: new Date().toLocaleDateString('sv'), interviewer: this.actor, location: '', title: '', areas: [], notes: '', status: 'planned', visibility: 'private', ...data, id: uid('s_'), person_id, created_at: nowIso() };
    await this.s.put('sessions', s);
    await this.log('session.created', 'sessions', s.id, { person_id });
    return s;
  }

  async updateSession(id, patch) {
    const s = { ...(await this.mustGet('sessions', id)), ...patch, id };
    if (patch.visibility) await this.checkVisibility(s.person_id, patch.visibility);
    await this.s.put('sessions', s);
    await this.log('session.updated', 'sessions', id, { fields: Object.keys(patch) });
    return s;
  }

  // ---------- recordings: originals are immutable ----------
  async addRecording(session_id, blob, { original_name = '', source = 'imported', duration = null, part = null, question_id = null } = {}) {
    const session = await this.mustGet('sessions', session_id);
    await this.requireConsent(session.person_id, 'record_audio');
    if (!blob || !blob.size) throw new ValidationError('file audio vuoto');
    const person = await this.mustGet('persons', session.person_id);
    const sha256 = await sha256Hex(blob);
    const dup = (await this.s.all('recordings')).find((r) => r.sha256 === sha256);
    if (dup) throw new ValidationError(`questo file è già nell'archivio (${dup.filename})`);
    const n = part || Math.max(0, ...(await this.s.all('recordings')).filter((r) => r.session_id === session_id).map((r) => r.part || 0)) + 1;
    const ext = (original_name.match(/\.([a-z0-9]{2,4})$/i)?.[1] || extFromMime(blob.type)).toLowerCase();
    const r = {
      id: uid('r_'), session_id, person_id: session.person_id, part: n, source, original_name, mime: blob.type || 'application/octet-stream',
      size: blob.size, sha256, duration, question_id, created_at: nowIso(), added_by: this.actor,
      filename: recordingFileName({ date: session.date, personName: person.name, sessionNumber: session.number, part: n, ext, questionId: question_id || '' }),
    };
    await this.s.putBlob(r.id, blob);
    await this.s.put('recordings', r);
    await this.log('recording.added', 'recordings', r.id, { sha256, size: r.size, source });
    return r;
  }

  async verifyRecording(id) {
    const r = await this.mustGet('recordings', id);
    const blob = await this.s.getBlob(id);
    const ok = !!blob && (await sha256Hex(blob)) === r.sha256;
    await this.log('recording.verified', 'recordings', id, { ok });
    return ok;
  }

  // ---------- transcripts ----------
  async addTranscript(session_id, { segments, source = 'manual', recording_id = null, language = 'it' }) {
    const session = await this.mustGet('sessions', session_id);
    await this.requireConsent(session.person_id, 'transcribe');
    if (source.startsWith('api:')) await this.requireConsent(session.person_id, 'ai_processing');
    if (!segments?.length) throw new ValidationError('trascrizione vuota');
    const ids = new Set();
    const segs = segments.map((s, i) => {
      const id = s.id && !ids.has(s.id) ? s.id : `s${i + 1}`;
      ids.add(id);
      return { id, start: s.start ?? null, end: s.end ?? null, speaker: s.speaker || '', text: String(s.text || '').trim(), edits: [] };
    });
    const t = { id: uid('t_'), session_id, person_id: session.person_id, recording_id, source, language, segments: segs, created_at: nowIso(), created_by: this.actor };
    await this.s.put('transcripts', t);
    await this.log('transcript.added', 'transcripts', t.id, { source, segments: segs.length });
    return t;
  }

  // Corrections keep the original text and every edit.
  async editSegment(transcript_id, segment_id, patch) {
    const t = await this.mustGet('transcripts', transcript_id);
    const seg = t.segments.find((s) => s.id === segment_id);
    if (!seg) throw new ValidationError('segmento non trovato');
    const change = {};
    for (const k of ['text', 'speaker']) if (patch[k] != null && patch[k] !== seg[k]) change[k] = { from: seg[k], to: patch[k] };
    if (!Object.keys(change).length) return t;
    if (seg.original_text == null) seg.original_text = seg.text;
    seg.edits.push({ at: nowIso(), by: this.actor, change });
    Object.entries(change).forEach(([k, v]) => { seg[k] = v.to; });
    await this.s.put('transcripts', t);
    await this.log('transcript.segment_edited', 'transcripts', transcript_id, { segment_id, fields: Object.keys(change) });
    return t;
  }

  // ---------- knowledge ----------
  // Round 2 from the reviewed text: ids look like R1-s2 (recording part 1, segment s2); they are translated back to the real transcript and segment.
  async importExtractionReviewed(session_id, cleanup_id, answer, { model = 'assistente (copia/incolla)' } = {}) {
    const s = await this.mustGet('sessions', session_id);
    await this.requireConsent(s.person_id, 'ai_processing');
    const list = s.cleanups || []; const idx = list.findIndex((c) => c.id === cleanup_id);
    if (idx < 0) throw new ValidationError('versione del testo corretto non trovata');
    const rev = reviewedSessionText(list); const paras = paragraphIndex(rev.text);
    const recs = (await this.s.all('recordings')).filter((r) => r.session_id === session_id);
    const trs = (await this.s.all('transcripts')).filter((t) => t.session_id === session_id);
    const byPart = new Map(trs.map((t) => [recs.find((r) => r.id === t.recording_id)?.part, t]));
    const data = typeof answer === 'string' ? parseJsonAnswer(answer) : answer;
    const items = Array.isArray(data) ? data : data?.items;
    if (!Array.isArray(items)) throw new ValidationError('la risposta non contiene "items"');
    const imported = []; const rejected = [];
    for (const raw of items) {
      try {
        const codes = (Array.isArray(raw.segment_ids) ? raw.segment_ids : []).map((c) => String(c).match(/^R(\d+)-(.+)$/)).filter(Boolean);
        if (!codes.length) throw new ValidationError('nessun segmento valido: provenienza mancante');
        const t = byPart.get(Number(codes[0][1]));
        if (!t) throw new ValidationError('segmento di una registrazione senza trascrizione');
        const mine = codes.filter((m) => Number(m[1]) === Number(codes[0][1]));
        const x = normalizeKnowledgeInput({ ...raw, segment_ids: mine.map((m) => m[2]) }, { segmentIds: new Set(t.segments.map((g) => g.id)) });
        if (!x.segment_ids.length) throw new ValidationError('nessun segmento valido: provenienza mancante');
        const corpus = mine.map((m) => paras.get(m[0]) || '').join(' ');
        imported.push(await this.saveKnowledge(t, x, { nature: 'ai_interpretation', reviewedCorpus: corpus, origin: { by: 'ai', model, at: nowIso(), basis: { cleanup_id, version: idx + 1, corrections_applied: rev.applied } } }));
      } catch (e) { rejected.push({ item: raw, reason: e.message }); }
    }
    const qs = Array.isArray(data?.follow_up_questions) ? data.follow_up_questions : [];
    for (const text of qs) if (String(text).trim()) await this.addQuestion(s.person_id, { text: String(text).trim(), source: 'ai', area: 'followup' });
    await this.log('knowledge.extraction_imported', 'sessions', session_id, { model, from: 'reviewed_text', cleanup: cleanup_id, imported: imported.length, rejected: rejected.length });
    return { imported, rejected, questions: qs.length };
  }
  // ---------- stories (faithful editing of reviewed answers, decision 0008; append-only versions) ----------
  async addStory(person_id, chapter, units, raw, { knownNames = [], title = '' } = {}) {
    await this.requireConsent(person_id, 'ai_processing');
    const checked = checkStory(parseStoryAnswer(raw), units, knownNames);
    const prev = (await this.s.all('stories')).filter((x) => x.person_id === person_id && x.chapter === chapter).sort((a, b) => a.version - b.version).at(-1);
    const st = newStory({ person_id, chapter, title, units, checked, supersedes: prev?.id || null, version: (prev?.version || 0) + 1, by: this.actor });
    await this.s.put('stories', st);
    await this.log('story.added', 'stories', st.id, { chapter, version: st.version, paragraphs: st.paragraphs.length, flagged: st.paragraphs.filter((p) => p.flags.length).length, silent: st.silent_omissions.length });
    return st;
  }
  // status: confirmed | corrected (needs the corrected text). The correction wins over the AI text; each change keeps its history.
  async reviewStoryParagraph(story_id, paragraph_id, status, correction = '') {
    if (!['confirmed', 'corrected', 'unreviewed'].includes(status)) throw new ValidationError('stato non valido');
    correction = String(correction || '').trim();
    if (status === 'corrected' && !correction) throw new ValidationError('scrivi il testo corretto');
    const st = await this.mustGet('stories', story_id);
    const p = st.paragraphs.find((x) => x.id === paragraph_id);
    if (!p) throw new ValidationError('paragrafo non trovato');
    p.history.push({ at: nowIso(), by: this.actor, from: p.review.status, to: status, correction_from: p.correction, correction_to: status === 'corrected' ? correction : '' });
    p.review = { status }; p.correction = status === 'corrected' ? correction : '';
    await this.s.put('stories', st);
    await this.log('story.reviewed', 'stories', story_id, { paragraph: paragraph_id, status });
    return st;
  }
  async importExtraction(transcript_id, answer, { model = 'claude (copia/incolla)' } = {}) {
    const t = await this.mustGet('transcripts', transcript_id);
    await this.requireConsent(t.person_id, 'ai_processing');
    const data = typeof answer === 'string' ? parseJsonAnswer(answer) : answer;
    const items = Array.isArray(data) ? data : data?.items;
    if (!Array.isArray(items)) throw new ValidationError('la risposta non contiene "items"');
    const segIds = new Set(t.segments.map((s) => s.id));
    const imported = []; const rejected = [];
    for (const raw of items) {
      try {
        const x = normalizeKnowledgeInput(raw, { segmentIds: segIds });
        if (!x.segment_ids.length) throw new ValidationError('nessun segmento valido: provenienza mancante');
        imported.push(await this.saveKnowledge(t, x, { nature: 'ai_interpretation', origin: { by: 'ai', model, at: nowIso() } }));
      } catch (e) { rejected.push({ item: raw, reason: e.message }); }
    }
    const qs = Array.isArray(data?.follow_up_questions) ? data.follow_up_questions : [];
    for (const text of qs) if (String(text).trim()) await this.addQuestion(t.person_id, { text: String(text).trim(), source: 'ai', area: 'followup' });
    await this.log('knowledge.extraction_imported', 'transcripts', transcript_id, { model, imported: imported.length, rejected: rejected.length });
    return { imported, rejected, questions: qs.length };
  }

  // Manual entry by a human: direct statement (with segments) or interviewer note.
  async addKnowledge(transcript_id_or_null, input, { nature = 'direct_statement', person_id = null, session_id = null } = {}) {
    if (nature === 'ai_interpretation') throw new ValidationError('usa importExtraction per gli elementi AI');
    let t = null;
    if (transcript_id_or_null) t = await this.mustGet('transcripts', transcript_id_or_null);
    const ctx = t || { id: null, person_id, session_id, recording_id: null, segments: [] };
    if (!ctx.person_id) throw new ValidationError('persona obbligatoria');
    const x = normalizeKnowledgeInput(input, t ? { segmentIds: new Set(t.segments.map((s) => s.id)) } : {});
    return this.saveKnowledge(ctx, x, { nature, origin: { by: 'human', actor: this.actor, at: nowIso() }, reviewed: true });
  }

  async saveKnowledge(t, x, { nature, origin, reviewed = false, reviewedCorpus = null }) {
    const segs = (t.segments || []).filter((s) => x.segment_ids.includes(s.id));
    const corpus = fold(segs.map((s) => s.text).join(' '));
    const qn = x.quote ? fold(x.quote).replace(/[«»"“”]/g, '').trim() : '';
    const rawOk = !!qn && corpus.includes(qn);
    const revOk = !rawOk && !!qn && !!reviewedCorpus && fold(reviewedCorpus).includes(qn); // verbatim in the reviewed text, not in the raw draft
    const quoteOk = rawOk || revOk;
    const starts = segs.map((s) => s.start).filter((v) => v != null);
    const ends = segs.map((s) => s.end ?? s.start).filter((v) => v != null);
    const k = {
      id: uid('k_'), person_id: t.person_id, session_id: t.session_id, transcript_id: t.id, recording_id: t.recording_id || null,
      ...x,
      quote: quoteOk ? x.quote : '', unverified_quote: x.quote && !quoteOk ? x.quote : '', ...(revOk ? { quote_basis: 'reviewed_text' } : {}),
      time_start: starts.length ? Math.min(...starts) : null, time_end: ends.length ? Math.max(...ends) : null,
      nature, origin, visibility: 'private', related: [], versions: [],
      review: reviewed ? { status: 'confirmed', by: this.actor, at: nowIso(), note: 'inserito a mano' } : { status: 'unreviewed', by: null, at: null, note: '' },
      created_at: nowIso(),
    };
    await this.s.put('knowledge', k);
    await this.log('knowledge.created', 'knowledge', k.id, { nature, type: k.type });
    return k;
  }

  // status: confirmed | corrected (with changes) | contested (note required) | rejected | unreviewed
  async reviewKnowledge(id, { status, note = '', changes = null, by = null }) {
    if (!REVIEW_STATES[status]) throw new ValidationError(`stato non valido: ${status}`);
    const k = await this.mustGet('knowledge', id);
    if (status === 'contested' && !note.trim()) throw new ValidationError('indica chi contesta e perché');
    if (status === 'corrected') {
      if (!changes || !Object.keys(changes).length) throw new ValidationError('una correzione richiede le modifiche');
      const allowed = ['type', 'title', 'statement', 'people', 'places', 'period', 'tags', 'confidence'];
      const before = {};
      for (const f of Object.keys(changes)) {
        if (!allowed.includes(f)) throw new ValidationError(`campo non modificabile: ${f}`);
        if (f === 'type' && !KNOWLEDGE_TYPES[changes[f]]) throw new ValidationError('tipo non valido');
        before[f] = k[f];
        k[f] = changes[f];
      }
      k.versions.push({ at: nowIso(), by: by || this.actor, before, note });
    }
    k.review = { status, by: by || this.actor, at: nowIso(), note };
    await this.s.put('knowledge', k);
    await this.log('knowledge.reviewed', 'knowledge', id, { status, fields: changes ? Object.keys(changes) : [] });
    return k;
  }

  async relateKnowledge(a, b, relation = 'related') {
    const [ka, kb] = [await this.mustGet('knowledge', a), await this.mustGet('knowledge', b)];
    if (ka.person_id !== kb.person_id && relation === 'different_version') throw new ValidationError('versioni diverse solo per la stessa persona');
    for (const [x, y] of [[ka, kb], [kb, ka]]) if (!x.related.some((r) => r.id === y.id)) { x.related.push({ id: y.id, relation }); await this.s.put('knowledge', x); }
    await this.log('knowledge.related', 'knowledge', a, { b, relation });
  }

  async checkVisibility(person_id, visibility) {
    if (rank(visibility) < 0) throw new ValidationError('visibilità non valida');
    const scope = VISIBILITY_CONSENT[visibility];
    if (scope) await this.requireConsent(person_id, scope);
  }

  async setVisibility(id, visibility) {
    const k = await this.mustGet('knowledge', id);
    await this.checkVisibility(k.person_id, visibility);
    if (visibility !== 'private' && !['confirmed', 'corrected'].includes(k.review.status)) throw new ValidationError('si condivide solo ciò che è stato rivisto e confermato');
    const from = k.visibility; k.visibility = visibility;
    await this.s.put('knowledge', k);
    await this.log('knowledge.visibility', 'knowledge', id, { from, to: visibility });
    return k;
  }

  // ---------- questions ----------
  async addQuestion(person_id, { text, area = '', source = 'manual', template_id = null }) {
    const q = { id: uid('q_'), person_id, text, area, source, template_id, status: 'open', asked_session_id: null, created_at: nowIso() };
    await this.s.put('questions', q);
    return q;
  }

  async markQuestion(id, status, session_id = null) {
    const q = { ...(await this.mustGet('questions', id)), status, asked_session_id: session_id };
    await this.s.put('questions', q);
    return q;
  }

  // ---------- AI-corrected text of a session (append-only versions; the Whisper transcripts are never touched) ----------
  async addCleanup(session_id, raw, { recording_ids = null } = {}) {
    const s = await this.mustGet('sessions', session_id);
    await this.requireConsent(s.person_id, 'ai_processing');
    const parsed = parseCleanupAnswer(raw);
    const list = s.cleanups || [];
    const v = newCleanupVersion(parsed, { by: this.actor, supersedes: list.at(-1)?.id || null, recording_ids });
    await this.s.put('sessions', { ...s, cleanups: [...list, v] });
    await this.log('cleanup.added', 'sessions', session_id, { version: v.id, chars: parsed.text.length, doubts: parsed.doubts.length, names: parsed.names.length });
    return v;
  }

  // kind: 'doubts' | 'names'; item_id 'all' = every item still open. Each change keeps its history.
  async reviewCleanup(session_id, cleanup_id, kind, item_id, status, note = '', correction = '') {
    if (!CLEANUP_STATES[status]) throw new ValidationError('stato non valido');
    correction = String(correction || '').trim();
    if (status === 'to_fix' && (!correction || item_id === 'all')) throw new ValidationError('scrivi la parola giusta (una voce alla volta)');
    if (!['doubts', 'names'].includes(kind)) throw new ValidationError('tipo non valido');
    const s = await this.mustGet('sessions', session_id);
    const v = (s.cleanups || []).find((c) => c.id === cleanup_id);
    if (!v) throw new ValidationError('versione non trovata');
    const items = item_id === 'all' ? v[kind].filter((i) => i.status === 'open') : v[kind].filter((i) => i.id === item_id);
    if (!items.length && item_id !== 'all') throw new ValidationError('voce non trovata');
    const at = nowIso();
    for (const i of items) {
      // The user's word is human data with provenance, kept apart from the AI text; every change adds a history entry.
      const before = i.correction || '';
      const after = status === 'to_fix' ? correction : '';
      i.history.push({ at, by: this.actor, from: i.status, to: status, note, correction_from: before, correction_to: after });
      i.status = status; i.correction = after; if (note) i.note = note;
    }
    await this.s.put('sessions', s);
    await this.log('cleanup.reviewed', 'sessions', session_id, { version: cleanup_id, kind, item: item_id, status, count: items.length, corrected: status === 'to_fix' });
    return items.length;
  }

  // ---------- deletion (explicit, audited without content) ----------
  async deleteKnowledge(id, reason = '') {
    const k = await this.mustGet('knowledge', id);
    await this.s.del('knowledge', id);
    await this.log('knowledge.deleted', 'knowledge', id, { person_id: k.person_id, reason });
  }

  // Deletes only the transcript text (never the audio). Refused while knowledge items still point to it (their provenance would break).
  async deleteTranscript(id, reason = '') {
    const t = await this.mustGet('transcripts', id);
    const linked = (await this.s.all('knowledge')).filter((k) => k.transcript_id === id);
    if (linked.length) throw new ValidationError(`ha ${linked.length} elementi di conoscenza collegati: eliminali prima in «Revisione», oppure tieni la trascrizione`);
    await this.s.del('transcripts', id);
    await this.log('transcript.deleted', 'transcripts', id, { recording_id: t.recording_id, source: t.source, segments: t.segments.length, reason });
  }

  // Deletes the audio and its transcripts (refused while knowledge items still cite them). If it was the only answer to a
  // question, that question becomes open again so it can be answered anew.
  async deleteRecording(id, reason = '') {
    const r = await this.mustGet('recordings', id);
    const trs = (await this.s.all('transcripts')).filter((t) => t.recording_id === id);
    const linked = (await this.s.all('knowledge')).filter((k) => trs.some((t) => t.id === k.transcript_id));
    if (linked.length) throw new ValidationError(`ha ${linked.length} elementi di conoscenza collegati: eliminali prima in «Revisione», oppure tieni la registrazione`);
    for (const t of trs) { await this.s.del('transcripts', t.id); await this.log('transcript.deleted', 'transcripts', t.id, { recording_id: id, source: t.source, segments: t.segments.length, reason: 'audio eliminato' }); }
    await this.s.delBlob(id); await this.s.del('recordings', id);
    await this.log('recording.deleted', 'recordings', id, { sha256: r.sha256, filename: r.filename, transcripts: trs.length, reason });
    if (r.question_id && !(await this.s.all('recordings')).some((x) => x.question_id === r.question_id && x.session_id === r.session_id)) {
      const s = await this.s.get('sessions', r.session_id);
      if (s?.asked?.[r.question_id] === 'asked') { const asked = { ...s.asked }; delete asked[r.question_id]; await this.s.put('sessions', { ...s, asked }); }
      const q = await this.s.get('questions', r.question_id);
      if (q?.status === 'asked') await this.s.put('questions', { ...q, status: 'open', asked_session_id: null });
    }
  }

  // Test or off-topic recordings stay in the archive but are left out of the text handed to an external AI.
  async setAiExcluded(id, excluded) {
    const r = { ...(await this.mustGet('recordings', id)), ai_excluded: !!excluded };
    await this.s.put('recordings', r);
    await this.log('recording.ai_excluded', 'recordings', id, { excluded: !!excluded });
    return r;
  }

  async deletePerson(person_id, { confirmName }) {
    const p = await this.mustGet('persons', person_id);
    if (confirmName !== p.name) throw new ValidationError('per cancellare scrivi esattamente il nome della persona');
    const counts = {};
    for (const table of ['knowledge', 'transcripts', 'recordings', 'sessions', 'questions', 'consents']) {
      const rows = (await this.s.all(table)).filter((x) => x.person_id === person_id);
      counts[table] = rows.length;
      for (const x of rows) { if (table === 'recordings') await this.s.delBlob(x.id); await this.s.del(table, x.id); }
    }
    await this.s.del('persons', person_id);
    await this.log('person.deleted', 'persons', person_id, { counts });
    return counts;
  }

  // ---------- read models ----------
  async snapshot() {
    const out = {};
    for (const t of ['persons', 'consents', 'sessions', 'recordings', 'transcripts', 'knowledge', 'stories', 'questions', 'audit']) out[t] = await this.s.all(t);
    return out;
  }

  async search(query, filters = {}) { return search(await this.snapshot(), query, filters); }

  // ---------- export / import ----------
  // audience 'private' = full backup (everything, audit included).
  // Other audiences: only persons whose consent allows it, reviewed knowledge with sufficient visibility,
  // recordings/transcripts only of sessions shared at that level.
  async exportArchive({ audience = 'private', person_ids = null, includeAudio = true } = {}) {
    if (rank(audience) < 0) throw new ValidationError('destinatari non validi');
    const snap = await this.snapshot();
    const scope = VISIBILITY_CONSENT[audience];
    const consents = {};
    for (const p of snap.persons) consents[p.id] = await this.consentFor(p.id);
    const persons = snap.persons.filter((p) => (!person_ids || person_ids.includes(p.id)) && (!scope || consents[p.id][scope]));
    const pid = new Set(persons.map((p) => p.id));
    const full = audience === 'private';
    const vis = (x) => full || rank(x.visibility || 'private') >= rank(audience);
    const sessions = snap.sessions.filter((s) => pid.has(s.person_id) && (full || vis(s)));
    const sid = new Set(sessions.map((s) => s.id));
    const knowledge = snap.knowledge.filter((k) => pid.has(k.person_id) && (full || (vis(k) && ['confirmed', 'corrected'].includes(k.review.status))));
    const data = {
      schema_version: SCHEMA_VERSION, audience,
      persons, consents: snap.consents.filter((c) => pid.has(c.person_id)), sessions,
      recordings: snap.recordings.filter((r) => sid.has(r.session_id)),
      transcripts: snap.transcripts.filter((t) => sid.has(t.session_id)),
      knowledge,
      // Stories are AI-edited text: shared only once a paragraph-by-paragraph review has been done and the story's own visibility allows it.
      stories: snap.stories.filter((x) => pid.has(x.person_id) && (full || (vis(x) && x.paragraphs.every((p) => p.review.status !== 'unreviewed')))),
      questions: full ? snap.questions.filter((q) => pid.has(q.person_id)) : [],
      audit: full ? snap.audit : [],
    };
    const files = [];
    if (includeAudio) for (const r of data.recordings) { const b = await this.s.getBlob(r.id); if (b) files.push({ name: `audio/${r.filename}`, data: b }); }
    for (const t of data.transcripts) {
      const s = sessions.find((x) => x.id === t.session_id);
      files.push({ name: `trascrizioni/s${String(s?.number || 0).padStart(2, '0')}_${t.id}.vtt`, data: segmentsToVtt(t.segments) });
    }
    for (const p of persons) files.push({ name: `conoscenza/${slug(p.name)}.md`, data: knowledgeReport(p, data) });
    files.push({ name: 'archive.json', data: JSON.stringify(data, null, 2) });
    files.push({ name: 'LEGGIMI.txt', data: README_TXT });
    const manifest = { format: 'knowledge-preservation-archive', schema_version: SCHEMA_VERSION, exported_at: nowIso(), exported_by: this.actor, audience, files: [] };
    for (const f of files) {
      const bytes = typeof f.data === 'string' ? new TextEncoder().encode(f.data) : new Uint8Array(await f.data.arrayBuffer());
      f.data = bytes;
      manifest.files.push({ path: f.name, size: bytes.length, sha256: await sha256Hex(bytes) });
    }
    files.push({ name: 'manifest.json', data: JSON.stringify(manifest, null, 2) });
    await this.log('archive.exported', 'archive', audience, { persons: persons.length, knowledge: knowledge.length, recordings: data.recordings.length });
    return createZip(files);
  }

  // Merge import: never overwrites existing records; verifies every checksum first.
  async importArchive(zipBytes) {
    const entries = await readZip(zipBytes);
    const dec = new TextDecoder();
    if (!entries.has('manifest.json') || !entries.has('archive.json')) throw new IntegrityError('archivio incompleto: manca manifest.json o archive.json');
    const manifest = JSON.parse(dec.decode(entries.get('manifest.json')));
    if (manifest.format !== 'knowledge-preservation-archive') throw new IntegrityError('formato sconosciuto');
    if (manifest.schema_version > SCHEMA_VERSION) throw new IntegrityError('archivio creato da una versione più recente dell\'app');
    for (const f of manifest.files) {
      const b = entries.get(f.path);
      if (!b || (await sha256Hex(b)) !== f.sha256) throw new IntegrityError(`file alterato o mancante: ${f.path}`);
    }
    const data = JSON.parse(dec.decode(entries.get('archive.json')));
    const report = { added: {}, skipped: {}, conflicts: [] };
    for (const table of ['persons', 'consents', 'sessions', 'transcripts', 'knowledge', 'stories', 'questions', 'audit']) {
      report.added[table] = 0; report.skipped[table] = 0;
      for (const x of data[table] || []) {
        const cur = await this.s.get(table, x.id);
        if (!cur) { await this.s.put(table, x); report.added[table]++; } else {
          report.skipped[table]++;
          if (table !== 'audit' && JSON.stringify(cur) !== JSON.stringify(x)) report.conflicts.push({ table, id: x.id });
        }
      }
    }
    report.added.recordings = 0; report.skipped.recordings = 0;
    for (const r of data.recordings || []) {
      if (await this.s.get('recordings', r.id)) { report.skipped.recordings++; continue; }
      const bytes = entries.get(`audio/${r.filename}`);
      if (bytes) {
        if ((await sha256Hex(bytes)) !== r.sha256) throw new IntegrityError(`impronta audio diversa: ${r.filename}`);
        await this.s.putBlob(r.id, new Blob([bytes], { type: r.mime }));
      }
      await this.s.put('recordings', { ...r, audio_missing: !bytes });
      report.added.recordings++;
    }
    await this.log('archive.imported', 'archive', manifest.exported_at, { audience: manifest.audience, added: report.added, conflicts: report.conflicts.length });
    return report;
  }
}

function pickBool(o = {}) { return Object.fromEntries(Object.keys(CONSENT_SCOPES).filter((k) => k in o).map((k) => [k, !!o[k]])); }

const fmt = (s) => (s == null ? '' : new Date(s * 1000).toISOString().slice(11, 19));

function knowledgeReport(p, data) {
  const ks = data.knowledge.filter((k) => k.person_id === p.id);
  const ses = Object.fromEntries(data.sessions.map((s) => [s.id, s]));
  const rec = Object.fromEntries(data.recordings.map((r) => [r.id, r]));
  const byType = {};
  ks.forEach((k) => (byType[k.type] ||= []).push(k));
  let md = `# ${p.name}\n\n${[p.birth_year && `Nato/a nel ${p.birth_year}`, p.birthplace && `a ${p.birthplace}`].filter(Boolean).join(' ')}\n\n`;
  md += `> Ogni elemento indica la fonte. «Interpretazione AI» = dedotto automaticamente; «Da rivedere» = non ancora verificato da una persona.\n`;
  for (const [type, list] of Object.entries(byType)) {
    md += `\n## ${KNOWLEDGE_TYPES[type] || type}\n`;
    for (const k of list) {
      const s = ses[k.session_id]; const r = rec[k.recording_id];
      md += `\n### ${k.title}\n${k.statement}\n`;
      if (k.quote) md += `\n> «${k.quote}»${k.quote_basis === 'reviewed_text' ? '\n>\n> _Citazione dal testo rivisto._' : ''}\n`;
      md += `\n- Fonte: sessione ${s?.number ?? '?'} del ${s?.date ?? '?'}${r ? `, ${r.filename}` : ''}${k.time_start != null ? `, ${fmt(k.time_start)}–${fmt(k.time_end)}` : ''}, segmenti ${k.segment_ids.join(', ') || '—'}\n`;
      md += `- Natura: ${k.nature} · Revisione: ${REVIEW_STATES[k.review.status]}${k.review.note ? ` (${k.review.note})` : ''}\n`;
      if (k.people.length || k.places.length || k.period) md += `- Persone: ${k.people.join(', ') || '—'} · Luoghi: ${k.places.join(', ') || '—'} · Periodo: ${k.period || '—'}\n`;
    }
  }
  return md;
}

const README_TXT = `Archivio di testimonianze (knowledge-preservation)
- audio/            registrazioni ORIGINALI, mai modificate (impronta SHA-256 in archive.json e manifest.json)
- trascrizioni/     trascrizioni in formato WebVTT (testo con tempi)
- conoscenza/       elementi di conoscenza leggibili, con fonte, natura (detto / interpretazione AI) e stato di revisione
- archive.json      tutti i dati strutturati (schema in docs/schema-dati.md del progetto)
- manifest.json     elenco dei file con impronte per verificare l'integrità
Si apre con qualsiasi programma per ZIP. Si reimporta nell'app da «Archivio → Importa».
`;
