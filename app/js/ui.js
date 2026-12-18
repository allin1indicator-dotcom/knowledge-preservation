// UI: hash-routed views over the Archive service. All user-provided text is escaped.
import { Archive, ConsentError } from './archive.js';
import { IDBStore, MemoryStore } from './store.js';
import { KNOWLEDGE_TYPES, NATURES, REVIEW_STATES, VISIBILITY, VISIBILITY_LABELS, CONSENT_SCOPES } from './schema.js';
import { AREAS, buildPlan, suggestFollowUps, SESSION_SEQUENCE } from './interview.js';
import { CLEANUP_STATES, collectKnownNames, currentVersions, uncorrectedRecordings, reviewedSessionText } from './cleanup.js';
import { buildExtractionPrompt, buildReviewedExtractionPrompt, buildCleanupPrompt, buildQuestionPrompt, parseJsonAnswer, fmtTime } from './prompts.js';
import { parseTranscript } from './transcript.js';
import { byPerson } from './search.js';
import { canRecord, Recorder, pickMime } from './recorder.js';
import { DraftWriter, listDrafts, assembleDraft, dropDraft } from './draft.js';
import { encryptBytes, decryptBytes, isEncrypted } from './crypto-box.js';
import { extractWithClaude, questionsWithClaude, transcribeWithOpenAI, DEFAULT_CLAUDE_MODEL, DEFAULT_TRANSCRIBE_MODEL } from './ai.js';
import { buildStoryUnits, currentStories, storyParagraphText, FLAG_LABELS } from './story.js';
import { buildStoryPrompt } from './prompts.js';
import { buildBook, bookBody, bookHtml, BOOK_CSS } from './book.js';
import { slug } from './util.js';
import { nextStep, afterSteps } from './nextstep.js';
import { splitDuplicates } from './dedupe.js';
import { TIPS } from './tips.js';
import { LocalAsr, WHISPER_MODELS } from './asr.js';

// ---------- setup ----------
const LS = 'kp.settings';
const settings = (() => { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch { return {}; } })();
const saveSettings = () => { try { localStorage.setItem(LS, JSON.stringify(settings)); } catch { /* storage unavailable */ } };
let store;
try { store = new IDBStore(); await store.open(); } catch { store = new MemoryStore(); }
const persistent = store instanceof IDBStore;
const A = new Archive(store, { actor: settings.actor || 'intervistatore' });
const app = document.getElementById('app');

const ESSENTIAL = [
  'Mi racconta in breve la sua vita, come la racconterebbe a un nipote?',
  'C\'è una storia di famiglia che non vuole vada persa?',
  'C\'è qualcosa che sa fare e che vorrebbe insegnare? Me lo spiega passo per passo?',
  'Qual è la cosa più importante che ha imparato nella vita?',
  'Cosa vorrebbe dire a chi ascolterà questa registrazione tra molti anni?',
];
const KIT_URL = 'https://github.com/allin1indicator-dotcom/knowledge-preservation/tree/main/kit';

// ---------- helpers ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const opt = (obj, sel) => Object.entries(obj).map(([v, l]) => `<option value="${esc(v)}"${v === sel ? ' selected' : ''}>${esc(l)}</option>`).join('');
const list = (v) => (Array.isArray(v) ? v : String(v || '').split(/[,;\n]/)).map((s) => s.trim()).filter(Boolean);
const kb = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.ceil(n / 1024)} KB`);
const fid = (name, extra) => extra.match(/\bid="([^"]+)"/)?.[1] || `f-${name}`;
const field = (name, label, value = '', type = 'text', extra = '') => `<div><label for="${fid(name, extra)}">${esc(label)}</label><input ${/\bid="/.test(extra) ? '' : `id="f-${name}" `}name="${name}" type="${type}" value="${esc(value)}" ${extra}></div>`;
const area = (name, label, value = '', extra = '') => `<div><label for="${fid(name, extra)}">${esc(label)}</label><textarea ${/\bid="/.test(extra) ? '' : `id="f-${name}" `}name="${name}" ${extra}>${esc(value)}</textarea></div>`;
// Every «Registra il consenso» link opens the dedicated screen and remembers where to come back to.
const consentHref = (pid, from) => `#person/${encodeURIComponent(pid)}/consent/${encodeURIComponent(from || `person/${pid}`)}`;
// Fallback when an assistant answers in plain chat text instead of a copyable code block.
const FIX_PHRASE = 'Rimandami la risposta dentro un unico blocco di codice (tipo json), senza testo prima o dopo.';
const fixHint = '<p class="small muted">Non vedi un riquadro con «Copia»? <button type="button" class="mini" data-act="copyFixPhrase">Copia la frase da inviare all\'assistente</button></p>';
const check = (name, label, on) => `<label class="check"><input type="checkbox" name="${name}"${on ? ' checked' : ''}> ${esc(label)}</label>`;
const formData = (form) => Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]));

function toast(msg, ms = 3500) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), ms);
}

async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast('Copiato.'); return true; } catch { toast('Copia non riuscita: seleziona il testo e copialo a mano.'); return false; }
}

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

const urls = new Map();
async function blobUrl(id) {
  if (!urls.has(id)) { const b = await store.getBlob(id); if (!b) return ''; urls.set(id, URL.createObjectURL(b)); }
  return urls.get(id);
}

async function playAt(recordingId, t) {
  let p = document.getElementById('player');
  if (!p) { p = Object.assign(document.createElement('audio'), { id: 'player', controls: true }); p.style.cssText = 'position:fixed;bottom:0;left:0;right:0;width:100%;z-index:9'; document.body.append(p); }
  const src = await blobUrl(recordingId);
  if (!src) return toast('Audio non disponibile su questo dispositivo');
  if (p.dataset.rec !== recordingId) { p.src = src; p.dataset.rec = recordingId; }
  p.currentTime = Number(t) || 0;
  try { await p.play(); } catch { /* user can press play */ }
}

const badgeNature = (n) => `<span class="badge ${n === 'ai_interpretation' ? 'b-ai' : ''}">${esc(NATURES[n] || n)}</span>`;
const badgeReview = (r) => `<span class="badge ${r === 'confirmed' || r === 'corrected' ? 'b-ok' : r === 'rejected' || r === 'contested' ? 'b-bad' : 'b-ai'}">${esc(REVIEW_STATES[r])}</span>`;

// ---------- routing ----------
const views = { home, person, session, knowledge, book: bookView, story: storyView, search: searchView, archive: archiveView, settings: settingsView, guide };
let current = '';
// Backup banner: honest about what it knows (last full export vs changes made after it).
async function updateStatus() {
  const box = document.getElementById('status'); if (!box) return;
  const snap = await A.snapshot();
  if (!snap.persons.length) { box.hidden = true; return; }
  const last = Number(localStorage.getItem('kp.lastExport')) || 0;
  const changed = last && snap.audit.some((a) => a.at > new Date(last).toISOString() && !/^archive\.(exported|imported)$/.test(a.action));
  const d = new Date(last); const day = new Date().toDateString() === d.toDateString() ? 'oggi' : new Date(Date.now() - 864e5).toDateString() === d.toDateString() ? 'ieri' : d.toLocaleDateString('it');
  const when = `${day}, ${d.toLocaleTimeString('it', { hour: '2-digit', minute: '2-digit' })}`;
  const [cls, text] = !last ? ['bad', 'Nessun backup: i dati sono solo su questo dispositivo'] : changed ? ['warn', `Modifiche dopo l'ultimo backup • Ultimo salvataggio: ${when}`] : ['ok', `Backup aggiornato • Ultimo salvataggio: ${when}`];
  box.hidden = false; box.className = `statusbar ${cls}`;
  box.innerHTML = `<span class="dot" aria-hidden="true"></span><span>${esc(text)}</span>${cls === 'ok' ? '' : '<a href="#archive">Esporta ora</a>'}`;
}
// Recording interrupted (tab closed, Safari killed): its chunks are still in storage. Offer to save them as a recording.
async function showDrafts() {
  const status = document.getElementById('status'); if (!status) return;
  let bar = document.getElementById('draftbar');
  const drafts = await listDrafts(store, recorder?.draft?.id || null);
  if (!drafts.length) { bar?.remove(); return; }
  if (!bar) {
    bar = document.createElement('div'); bar.id = 'draftbar'; bar.className = 'statusbar bad'; bar.setAttribute('role', 'status');
    status.after(bar);
    bar.addEventListener('click', async (e) => {
      const b = e.target.closest('button[data-draft]'); if (!b) return;
      try { if (b.dataset.act === 'recover') await recoverDraft(b.dataset.draft); else await discardDraft(b.dataset.draft); } catch (err) { console.error(err); toast(err.message, 8000); }
      await showDrafts();
    });
  }
  bar.innerHTML = drafts.map((d) => `<span>Registrazione interrotta (${new Date(d.meta.started_at || Date.now()).toLocaleString('it', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })}, circa ${Math.max(1, Math.round(d.count / 60))} min recuperabili)</span> <button class="mini primary" data-draft="${esc(d.id)}" data-act="recover">Recupera</button> <button class="mini" data-draft="${esc(d.id)}" data-act="discard">Scarta</button>`).join('<br>');
}
async function recoverDraft(id) {
  const { blob, meta, count } = await assembleDraft(store, id);
  try { await A.addRecording(meta.sessionId, blob, { source: 'recorded', duration: count, question_id: meta.questionId || null }); } catch (e) {
    download(blob, `registrazione-recuperata-${Date.now()}.${blob.type.includes('mp4') ? 'm4a' : 'webm'}`);
    throw new Error(`Salvataggio non riuscito (${e.message}): il file è stato scaricato e la bozza resta qui.`);
  }
  await dropDraft(store, id);
  toast('Registrazione recuperata e salvata nella sessione', 6000);
  await rerender();
}
async function discardDraft(id) {
  if (!confirm('Scartare la registrazione interrotta? Non si può annullare.')) return;
  await dropDraft(store, id);
  toast('Bozza scartata');
}
async function route() {
  const [view, id, sub, step] = (location.hash.slice(1) || 'home').split('/');
  current = view;
  document.body.classList.toggle('focus', view === 'session' && sub === 'live');
  document.body.classList.toggle('isrec', !!recorder?.questionId); // interview: only what is needed on a small screen
  document.querySelector('.top details.more')?.removeAttribute('open');
  document.querySelectorAll('.top nav a').forEach((a) => a.classList.toggle('on', a.getAttribute('href') === `#${view}`));
  updateStatus().catch(() => {});
  showDrafts().catch(() => {});
  try { await (views[view] || home)(id ? decodeURIComponent(id) : null, sub, step); placeTipbar(); } catch (e) { console.error(e); app.innerHTML = `<div class="card warnbox"><p>Errore: ${esc(e.message)}</p></div>`; }
}
const rerender = async () => { await route(); restoreRecUI(); };
// ---- guide strip (bottom of guided screens): seen messages are remembered, a «Sono perso?» chip is always there ----
const tipStore = { seen: () => { try { return JSON.parse(localStorage.getItem('kp.tips') || '[]'); } catch { return []; } }, off: () => localStorage.getItem('kp.tips.off') === '1' };
function tipBar(key, helpHtml = '') {
  const tip = TIPS[key];
  if (!tip || tipStore.off()) return '';
  const min = tipStore.seen().includes(key);
  return `<div class="tipbar${min ? ' min' : ''}" data-tip="${key}"><div class="tipmain"><p class="tiptext">${esc(tip)}</p><p class="row"><button class="mini primary" data-act="tipOk" data-k="${key}">Ho capito</button><button class="mini" data-act="tipOff">Non mostrare più</button></p></div><button class="mini lost" data-act="lostOpen">Sono perso?</button><div class="lostsheet" hidden>${helpHtml}<p class="row"><button class="mini" data-act="tipShow" data-k="${key}">Rivedi il suggerimento</button><a class="btn mini" href="#guide">Apri la Guida</a><button class="mini" data-act="lostClose">Chiudi</button></p></div></div>`;
}
// The strip sits right above the fixed action bar (if any).
function placeTipbar() {
  const t = document.querySelector('.tipbar'); if (!t) return;
  t.style.bottom = `${document.querySelector('.actionbar')?.offsetHeight || 0}px`;
}
addEventListener('hashchange', route);

// Delegated events: data-act on buttons, data-form on forms.
const ACT = {}; const FORM = {};
ACT.tipOk = (el) => { const k = el.dataset.k; const l = tipStore.seen(); if (!l.includes(k)) localStorage.setItem('kp.tips', JSON.stringify([...l, k])); el.closest('.tipbar').classList.add('min'); };
ACT.tipShow = (el) => { const t = el.closest('.tipbar'); const l = tipStore.seen().filter((x) => x !== el.dataset.k); localStorage.setItem('kp.tips', JSON.stringify(l)); t.classList.remove('min'); t.querySelector('.lostsheet').hidden = true; };
ACT.tipOff = (el) => { localStorage.setItem('kp.tips.off', '1'); el.closest('.tipbar').remove(); toast('Suggerimenti spenti. Li riattivi da Impostazioni.'); };
ACT.tipsReset = async () => { localStorage.removeItem('kp.tips.off'); localStorage.removeItem('kp.tips'); toast('Suggerimenti riattivati'); await rerender(); };
ACT.lostOpen = (el) => { el.closest('.tipbar').querySelector('.lostsheet').hidden = false; placeTipbar(); };
ACT.lostClose = (el) => { el.closest('.tipbar').querySelector('.lostsheet').hidden = true; };
app.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  e.preventDefault();
  try { await ACT[el.dataset.act](el, e); } catch (err) { console.error(err); toast(err.message, 6000); }
});
app.addEventListener('submit', async (e) => {
  const f = e.target.closest('form[data-form]');
  if (!f) return;
  e.preventDefault();
  try { await FORM[f.dataset.form](f, formData(f)); } catch (err) { console.error(err); toast(err.message, 6000); }
});
app.addEventListener('change', async (e) => {
  const el = e.target.closest('[data-change]');
  if (!el) return;
  try { await ACT[el.dataset.change](el, e); } catch (err) { console.error(err); toast(err.message, 6000); }
});

// ---------- home ----------
async function home() {
  const snap = await A.snapshot();
  app.innerHTML = `
  <h1>Persone</h1>
  ${persistent ? '' : '<div class="card warnbox">Questo browser non permette di salvare i dati: ciò che inserisci andrà perso alla chiusura. Usa Safari o Chrome normali (non in modalità privata).</div>'}
  <div class="grid">
    ${(await Promise.all(snap.persons.map(async (p) => {
      const nx = personNext(p, snap, await A.consentFor(p.id));
      const ses = snap.sessions.filter((s) => s.person_id === p.id).length;
      const ks = snap.knowledge.filter((k) => k.person_id === p.id);
      const todo = ks.filter((k) => k.review.status === 'unreviewed').length;
      return `<a class="card" href="#person/${esc(p.id)}" style="text-decoration:none"><h3>${esc(p.name)}</h3><p class="muted small">${esc([p.birth_year, p.birthplace].filter(Boolean).join(' · '))}</p><p class="small">${ses} sessioni · ${ks.length} elementi${todo ? ` · <b>${todo} da rivedere</b>` : ''}</p><p class="small nexthint">→ ${esc(nx.text)}</p></a>`;
    }))).join('')}
  </div>
  <form class="card" data-form="newPerson">
    <h2>Nuova persona da intervistare</h2>
    ${field('name', 'Nome e cognome', '', 'text', 'required')}
    <div class="grid">${field('birth_year', 'Anno di nascita', '', 'number', 'min="1890" max="2030"')}${field('birthplace', 'Luogo di nascita')}</div>
    <p class="row"><button class="primary">Crea</button><span class="muted small">Il resto del profilo si completa dopo.</span></p>
  </form>
  ${snap.persons.length ? '' : `<div class="card"><h2>Prima volta?</h2><p>Puoi iniziare anche senza app: leggi la <a href="#guide">guida rapida</a>, registra con Memo Vocali, poi importa qui il file.</p></div>`}`;
}
FORM.newPerson = async (f, d) => {
  const p = await A.createPerson({ name: d.name, birth_year: d.birth_year ? Number(d.birth_year) : null, birthplace: d.birthplace, country: 'IT' });
  location.hash = `person/${p.id}`;
};

// ---------- person ----------
let bookAudience = 'private';
async function bookView(id) {
  const snap = await A.snapshot();
  const person = await A.mustGet('persons', id);
  const book = buildBook({ person, knowledge: snap.knowledge, sessions: snap.sessions, stories: snap.stories, audience: bookAudience });
  app.innerHTML = `<style>${BOOK_CSS.replace(/body\{[^}]*\}/, '')}@media print{.top,.no-print,#toast{display:none!important}}</style>
  <p class="small no-print"><a href="#person/${esc(id)}">← ${esc(person.name)}</a></p>
  <div class="card no-print"><div class="row"><label for="bk-aud">Copia per</label><select id="bk-aud" data-change="bookAudience" data-id="${esc(id)}">${opt({ private: 'Me (tutto ciò che hai rivisto)', family: 'La famiglia (solo elementi resi visibili)' }, bookAudience)}</select>
    <button class="primary" data-act="bookShare" data-id="${esc(id)}">Salva il libro (HTML)</button><button data-act="bookPrint">Stampa / PDF</button></div>
    <p class="small muted">${book.count} elementi rivisti. Per il PDF: «Stampa / PDF» → pizzica l'anteprima per ingrandirla → Condividi → Salva su File.</p></div>
  <div class="book">${bookBody(book, { play: true })}</div>`;
}
ACT.bookAudience = async (el) => { bookAudience = el.value; await bookView(el.dataset.id); };
ACT.bookPrint = () => window.print();
ACT.bookShare = async (el) => {
  const snap = await A.snapshot(); const person = await A.mustGet('persons', el.dataset.id);
  const html = bookHtml(buildBook({ person, knowledge: snap.knowledge, sessions: snap.sessions, stories: snap.stories, audience: bookAudience }));
  const file = new File([html], `libro_${slug(person.name)}.html`, { type: 'text/html' });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: file.name }); } catch (e) { if (e.name !== 'AbortError') throw e; } } else download(file, file.name);
};


// ---------- story: reviewed answers edited into chapters (decision 0008) ----------
const STORY_WORDS = 2500; // above this many source words a chapter is split into parts; no summary of earlier text is ever passed on
async function storyChapters(personId) {
  const snap = await A.snapshot();
  const qArea = new Map(snap.questions.map((q) => [q.id, q.area]));
  const areaOf = (qid) => { const pre = String(qid || '').split('.')[0]; return AREAS.some((a) => a.id === pre) ? pre : (qArea.get(qid) && AREAS.some((a) => a.id === qArea.get(qid)) ? qArea.get(qid) : 'other'); };
  const units = buildStoryUnits({ sessions: snap.sessions.filter((x) => x.person_id === personId), recordings: snap.recordings, transcripts: snap.transcripts, areaOf });
  const order = [...AREAS.map((a) => a.id), 'other'];
  const chapters = [];
  for (const area of order) {
    const us = units.filter((u) => u.area === area);
    if (!us.length) continue;
    const title = AREAS.find((a) => a.id === area)?.title || 'Altri ricordi';
    const parts = [[]]; let n = 0;
    for (const u of us) { const w = u.text.split(/\s+/).length; if (n + w > STORY_WORDS && parts.at(-1).length) { parts.push([]); n = 0; } parts.at(-1).push(u); n += w; }
    parts.forEach((pu, i) => chapters.push({ key: parts.length > 1 ? `${area}:${i + 1}` : area, title: parts.length > 1 ? `${title} (parte ${i + 1})` : title, units: pu }));
  }
  return { chapters, snap };
}
async function storyView(id) {
  const person = await A.mustGet('persons', id);
  const { chapters, snap } = await storyChapters(id);
  const cur = new Map(currentStories(snap.stories, id).map((x) => [x.chapter, x]));
  const card = (c) => {
    const st = cur.get(c.key);
    const unrev = st ? st.paragraphs.filter((p) => p.review.status === 'unreviewed').length : 0;
    const paras = st ? st.paragraphs.map((p) => `<div class="q"><p style="white-space:pre-wrap">${esc(storyParagraphText(p))}</p>
      ${p.flags.length ? `<p class="b-bad small">⚠ ${p.flags.map((f) => esc(FLAG_LABELS[f] || f)).join(' · ')}</p>` : ''}
      <p class="small muted">Da ${p.sources.length} frasi dette${p.review.status === 'unreviewed' ? '' : ` · ${p.review.status === 'confirmed' ? 'confermato' : 'corretto da te'}`}</p>
      <p class="row"><button data-act="stOk" data-s="${esc(st.id)}" data-p="${esc(p.id)}">Va bene</button><button data-act="stFix" data-s="${esc(st.id)}" data-p="${esc(p.id)}">Correggi</button></p></div>`).join('') : '';
    return `<div class="card"><h3>${esc(c.title)}</h3><p class="small muted">${c.units.length} brani rivisti${st ? ` · versione ${st.version} · ${unrev ? `${unrev} paragrafi da rivedere` : 'tutto rivisto'}` : ''}</p>
      ${st?.silent_omissions?.length ? `<p class="warnbox small"><b>${st.silent_omissions.length} brani non usati e non dichiarati:</b> ${st.silent_omissions.map(esc).join(', ')}. Rifai il capitolo o aggiungili a mano.</p>` : ''}
      ${st?.omitted?.length ? `<details><summary class="small">Brani esclusi dall'assistente (${st.omitted.length})</summary>${st.omitted.map((o) => `<p class="small">${esc(o.code)}: ${esc(o.reason)}</p>`).join('')}</details>` : ''}
      ${paras}
      <details ${st ? '' : 'open'}><summary><b>${st ? 'Rifai il capitolo' : 'Prepara il capitolo'}</b></summary>
        <p class="row"><button class="primary big" data-act="stPrompt" data-p="${esc(id)}" data-c="${esc(c.key)}">Prepara e copia</button></p><div id="stbox-${esc(c.key)}" hidden></div>
        <p class="row aibtns">${['ChatGPT|https://chatgpt.com/', 'Claude|https://claude.ai/new'].map((x) => `<a class="btn" href="${x.split('|')[1]}" target="_blank" rel="noopener">Apri ${x.split('|')[0]}</a>`).join('')}</p>
        <label for="stans-${esc(c.key)}">Incolla qui la risposta</label><textarea id="stans-${esc(c.key)}"></textarea>
        <p><button class="primary" data-act="stImport" data-p="${esc(id)}" data-c="${esc(c.key)}">Importa il capitolo</button></p></details></div>`;
  };
  app.innerHTML = `<p class="small"><a href="#person/${esc(id)}">← ${esc(person.name)}</a></p><h1>Racconto per capitoli</h1>
    <div class="card explain"><p class="small">L'assistente non scrive: mette in ordine e unisce le frasi che la persona ha detto, già corrette da te. Ogni paragrafo ha le sue fonti. Se vede qualcosa di nuovo (numero, nome, parole in più, negazioni cambiate, dubbio sparito) lo segna con ⚠: controlla quelli.</p></div>
    ${chapters.length ? chapters.map(card).join('') : '<p class="muted">Nessun testo corretto e rivisto: prima correggi le risposte con l\'assistente (dopo l\'intervista, passo 2).</p>'}
    <p class="row"><a class="btn" href="#book/${esc(id)}">Vai al libro</a></p>`;
}
ACT.stPrompt = async (el) => {
  const p = await A.mustGet('persons', el.dataset.p); await A.requireConsent(p.id, 'ai_processing');
  const { chapters, snap } = await storyChapters(p.id);
  const i = chapters.findIndex((c) => c.key === el.dataset.c); const c = chapters[i];
  const stories = new Map(currentStories(snap.stories, p.id).map((x) => [x.chapter, x]));
  const prev = stories.get(chapters[i - 1]?.key)?.paragraphs.at(-1);
  const mine = stories.get(c.key);
  const locked = (mine?.paragraphs || []).filter((x) => x.review.status !== 'unreviewed').map(storyParagraphText);
  const text = buildStoryPrompt({ person: p, chapterTitle: c.title, units: c.units, previousParagraph: prev ? storyParagraphText(prev) : '', names: collectKnownNames(snap.sessions.filter((x) => x.person_id === p.id)).map((k) => k.right), locked });
  const box = document.getElementById(`stbox-${c.key}`); box.hidden = false;
  box.innerHTML = '<p class="small">Testo pronto. Tocca «Copia».</p><p><button class="primary big" data-act="stCopy" data-c="' + esc(c.key) + '">Copia il testo</button></p><details><summary class="small">Vedi il testo</summary><textarea id="sttext-' + esc(c.key) + '" readonly style="min-height:160px"></textarea></details>';
  document.getElementById(`sttext-${c.key}`).value = text;
};
ACT.stCopy = (el) => copyFromBox(`sttext-${el.dataset.c}`);
ACT.stImport = async (el) => {
  const p = await A.mustGet('persons', el.dataset.p);
  const { chapters, snap } = await storyChapters(p.id);
  const c = chapters.find((x) => x.key === el.dataset.c);
  const st = await A.addStory(p.id, c.key, c.units, document.getElementById(`stans-${c.key}`).value, { title: c.title, knownNames: [p.birthplace, p.spouse_name, ...list(p.places), ...list(p.known_names), ...collectKnownNames(snap.sessions.filter((x) => x.person_id === p.id)).map((k) => k.right)].filter(Boolean) });
  toast(`Capitolo importato: ${st.paragraphs.length} paragrafi, ${st.paragraphs.filter((x) => x.flags.length).length} da controllare.`, 6000);
  await storyView(p.id);
};
ACT.stOk = async (el) => { await A.reviewStoryParagraph(el.dataset.s, el.dataset.p, 'confirmed'); await storyView((await A.mustGet('stories', el.dataset.s)).person_id); };
ACT.stFix = async (el) => {
  const st = await A.mustGet('stories', el.dataset.s); const par = st.paragraphs.find((x) => x.id === el.dataset.p);
  const t = window.prompt('Scrivi il testo giusto del paragrafo:', storyParagraphText(par));
  if (t == null) return;
  await A.reviewStoryParagraph(st.id, par.id, 'corrected', t); await storyView(st.person_id);
};
// «Cosa fare ora» for a person: the next step of the latest session, computed from state only.
function personNext(p, snap, consent) {
  const sessions = snap.sessions.filter((x) => x.person_id === p.id).sort((a, b) => a.number - b.number);
  if (!consent.record_audio) return { text: 'Manca il consenso a registrare', cta: 'Registra il consenso', href: consentHref(p.id, `person/${p.id}`) };
  const s = sessions.at(-1);
  if (!s) return { text: 'Nessuna sessione ancora', cta: 'Nuova sessione', act: 'newSession' };
  const trs = snap.transcripts.filter((t) => t.session_id === s.id);
  const n = nextStep({ consent, session: s, recs: snap.recordings.filter((r) => r.session_id === s.id), trs, knowledge: snap.knowledge.filter((k) => trs.some((t) => t.id === k.transcript_id)), cleanups: s.cleanups || [] });
  const sub = n.go === 'live' ? 'live' : `after/${n.go.split(':')[1]}`;
  return { text: `Sessione ${s.number}: ${n.text}`, cta: n.cta, href: `#session/${esc(s.id)}/${sub}` };
}
const nextBannerHtml = (n, pid) => `<div class="card nextbox"><p class="small muted">Cosa fare ora</p><p class="nexttext"><b>${esc(n.text)}</b></p>${n.act ? `<button class="primary big" data-act="${n.act}" data-id="${esc(pid)}">${esc(n.cta)} →</button>` : `<a class="btn primary big" href="${n.href}">${esc(n.cta)} →</a>`}</div>`;

const CONSENT_HELP = {
  record_audio: 'Senza questo l\'app non accetta nessun audio.',
  transcribe: 'Permette di trasformare l\'audio in testo (sul dispositivo o con un servizio).',
  ai_processing: 'Permette di usare ChatGPT, Gemini o Claude per correggere ed estrarre.',
  record_video: 'Solo se si registra anche il video.',
  share_family: 'Permette di condividere con i familiari (libro, esportazione).',
  share_organization: 'Permette di condividere con un\'ente o un archivio.',
  share_public: 'Permette di rendere pubblici i contenuti.',
};
// Dedicated consent screen: big switches, one «Salva e continua» that returns to where the person came from.
async function consentView(id, fromEnc) {
  const p = await A.mustGet('persons', id);
  const consent = await A.consentFor(id);
  const history = (await A.snapshot()).consents.filter((c) => c.person_id === id).sort((a, b) => b.given_at.localeCompare(a.given_at));
  const from = fromEnc ? decodeURIComponent(fromEnc) : `person/${id}`;
  const sw = (k) => `<label class="bigcheck"><input type="checkbox" name="${k}"${consent[k] ? ' checked' : ''}><span><b>${esc(CONSENT_SCOPES[k])}</b><br><span class="small muted">${esc(CONSENT_HELP[k])}</span></span></label>`;
  const extra = ['record_video', 'share_family', 'share_organization', 'share_public'];
  app.innerHTML = `<div class="narrow"><p class="small"><a href="#${esc(from)}">← Indietro</a></p>
  <h1>Consenso · ${esc(p.name)}</h1>
  <p class="muted">Chiedi a ${esc(p.name)} se è d'accordo, poi segna qui cosa ha permesso. Puoi cambiarlo quando vuoi: ogni modifica crea una nuova versione e la storia resta.</p>
  <form data-form="consentGo" data-id="${esc(id)}">
    <input type="hidden" name="from" value="${esc(from)}">
    ${['record_audio', 'transcribe', 'ai_processing'].map(sw).join('')}
    <details class="card" ${extra.some((k) => consent[k]) ? 'open' : ''}><summary><b>Video e condivisione</b> <span class="muted small">(spenti se non servono)</span></summary>${extra.map(sw).join('')}</details>
    <div class="card"><label for="f-method">Come è stato dato</label><select id="f-method" name="method">${opt({ verbal_recorded: 'A voce, registrato', written: 'Modulo firmato', verbal_witnessed: 'A voce, con testimone' }, history[0]?.method)}</select>
      <details><summary class="small">Prova e note (facoltativo)</summary>${field('decided_by', 'Chi ha deciso (se non il narratore)', '')}${field('evidence', 'Prova (es. nome file del modulo firmato o minuto della registrazione)')}${field('notes', 'Note (argomenti esclusi, condizioni)')}</details></div>
    <div class="actionbar"><button class="primary big">Salva e continua</button></div>
  </form>${tipBar('consent')}
  ${history.length ? `<details class="card"><summary>Storia (${history.length})</summary>${history.map((c) => `<p class="small">${new Date(c.given_at).toLocaleString('it')} · ${esc(c.recorded_by)} · ${Object.entries(c.scopes).filter(([, v]) => v).map(([k]) => esc(CONSENT_SCOPES[k])).join(', ') || 'nessuno'}</p>`).join('')}</details>` : ''}</div>`;
}
FORM.consentGo = async (f, d) => {
  const scopes = Object.fromEntries(Object.keys(CONSENT_SCOPES).map((k) => [k, !!d[k]]));
  await A.setConsent(f.dataset.id, scopes, { method: d.method, notes: d.notes, evidence: d.evidence, decided_by: d.decided_by });
  toast('Consenso salvato');
  location.hash = d.from || `person/${f.dataset.id}`;
};

async function person(id, sub, fromEnc) {
  if (sub === 'consent') return consentView(id, fromEnc);
  const p = await A.mustGet('persons', id);
  const snap = await A.snapshot();
  const consent = await A.consentFor(id);
  const sessions = snap.sessions.filter((s) => s.person_id === id).sort((a, b) => a.number - b.number);
  const qs = snap.questions.filter((q) => q.person_id === id && q.status === 'open');
  const plan = buildPlan(p);
  const ks = snap.knowledge.filter((k) => k.person_id === id);
  const back = `<p class="small"><a href="#person/${esc(id)}">← ${esc(p.name)}</a></p>`;
  if (sub === 'profile') { app.innerHTML = `${back}<h1>Profilo · ${esc(p.name)}</h1>
  <form class="card" data-form="profile" data-id="${esc(id)}">
    <p class="muted small">Più è completo, più le domande sono personalizzate.</p>
    ${field('name', 'Nome e cognome', p.name, 'text', 'required')}
    <div class="grid">${field('birth_year', 'Anno di nascita', p.birth_year, 'number')}${field('birthplace', 'Luogo di nascita', p.birthplace)}${field('country', 'Paese (sigla)', p.country || 'IT')}</div>
    ${field('places', 'Luoghi dove ha vissuto (separati da virgola)', list(p.places).join(', '))}
    ${field('known_names', 'Nomi da riconoscere nelle trascrizioni: familiari, animali, paesi, soprannomi (separati da virgola)', list(p.known_names).join(', '))}
    ${field('professions', 'Lavori e mestieri', list(p.professions).join(', '))}
    ${field('skills', 'Saperi pratici (es. fare il vino, cucire, potare)', list(p.skills).join(', '))}
    <div class="grid">${field('spouse_name', 'Coniuge o compagno/a', p.spouse_name)}${field('interests', 'Interessi e passioni', p.interests)}</div>
    <div class="grid">${check('has_children', 'Ha figli', p.has_children)}${check('has_grandchildren', 'Ha nipoti', p.has_grandchildren)}${check('military', 'Ha fatto il militare', p.military)}${check('emigrated', 'È emigrato/a', p.emigrated)}${check('business', 'Ha avuto un\'attività', p.business)}</div>
    ${area('bio_context', 'Contesto (cosa sai già della sua vita)', p.bio_context)}
    ${field('avoid_topics', 'Argomenti delicati o da evitare', p.avoid_topics)}
    <label>Aree da non proporre</label><div class="grid">${AREAS.filter((a) => a.id !== 'closing').map((a) => check(`avoid_${a.id}`, a.title, (p.avoid_areas || []).includes(a.id))).join('')}</div>
    <p><button class="primary">Salva profilo</button></p>
  </form>`; return; }
  if (sub === 'plan') { app.innerHTML = `${back}<h1>Piano e domande · ${esc(p.name)}</h1>
  <h2>Piano delle interviste</h2>
  <div class="card">
    <p class="muted small">Generato dal profilo: anno di nascita → eventi storici vissuti, mestieri → domande sul mestiere, ecc. Scegli 5–8 domande per sessione e segui le risposte.</p>
    ${plan.sessions.map((s) => `<details><summary><b>Sessione ${s.n}: ${esc(s.title)}</b> <span class="muted small">(${s.areas.reduce((n, a) => n + a.questions.length, 0)} domande)</span></summary>${s.areas.map((a) => `<h3>${esc(a.title)}${a.sensitive ? ' <span class="badge b-ai">delicato</span>' : ''}</h3><p class="muted small">${esc(a.goal)}</p>${a.questions.map((q) => `<div class="q">${esc(q.text)}</div>`).join('')}`).join('')}</details>`).join('')}
  </div>

  <h2>Domande aggiuntive (${qs.length})</h2>
  <div class="card">
    ${qs.map((q) => `<div class="q row" style="justify-content:space-between"><span>${esc(q.text)} <span class="badge">${esc(q.source)}</span></span><button data-act="qStatus" data-id="${esc(q.id)}" data-s="skipped">Togli</button></div>`).join('') || '<p class="muted">Nessuna. Si aggiungono a mano, dagli approfondimenti durante l\'intervista o con Claude.</p>'}
    <form data-form="addQuestion" data-id="${esc(id)}" class="row" style="margin-top:8px"><input name="text" placeholder="Nuova domanda" required style="flex:1"><button>Aggiungi</button></form>
    ${qDupsHtml(id)}
    <details style="margin-top:10px"><summary>Domande personalizzate con Claude</summary>
      ${field('focus', 'Su cosa concentrarsi nella prossima sessione', '', 'text', 'id="qfocus"')}
      <p class="row"><button data-act="qPrompt" data-id="${esc(id)}">Prepara richiesta e copia</button>${settings.anthropicKey ? `<button data-act="qApi" data-id="${esc(id)}">Genera con Claude (API)</button>` : ''}</p>
      <pre id="qprompt" hidden></pre>
      ${area('answer', 'Incolla qui la risposta (copiata dal riquadro di codice)', '', 'id="qanswer"')}${fixHint}
      <p><button data-act="qImport" data-id="${esc(id)}">Importa domande</button></p>
    </details>
  </div>`; return; }
  if (sub === 'more') { app.innerHTML = `${back}<h1>Altro · ${esc(p.name)}</h1>
  <p class="row"><a class="btn" href="#knowledge/${esc(id)}">Conoscenza (${ks.length})</a><a class="btn" href="#book/${esc(id)}">Libro</a><a class="btn" href="#search">Cerca</a></p>
  <details class="card warnbox" style="margin-top:28px"><summary><b>Azioni delicate</b></summary>
    <form data-form="deletePerson">
      <h3>Cancellare ${esc(p.name)}</h3>
      <p class="small">Prima fai un <a href="#archive">backup dall'Archivio</a>: la cancellazione è definitiva. Elimina persona, consensi, sessioni, audio, trascrizioni e conoscenza da questo dispositivo. Le copie esportate non vengono toccate. Il registro conserva solo che è avvenuta.</p>
      <input type="hidden" name="id" value="${esc(id)}">
      <label class="check"><input type="checkbox" class="dp-chk"> Ho fatto il backup e voglio cancellare</label>
      ${field('confirm', 'Scrivi il nome esatto per confermare', '', 'text', 'required autocomplete="off"')}
      <p><button class="danger">Cancella definitivamente</button></p>
    </form>
  </details>`; return; }
  // Slim person page: title → a few status lines → «Cosa fare ora» → sessions → links to the detail screens.
  const granted = Object.entries(CONSENT_SCOPES).filter(([k]) => consent[k]).map(([, l]) => l);
  const filled = ['birth_year', 'birthplace', 'places', 'known_names', 'professions', 'skills', 'spouse_name', 'interests', 'bio_context'].filter((k) => (Array.isArray(p[k]) ? p[k].length : p[k])).length;
  const toReview = ks.filter((k) => k.review.status === 'unreviewed').length;
  app.innerHTML = `
  <p class="small"><a href="#home">← Persone</a></p>
  <h1>${esc(p.name)}</h1>
  <ul class="statuslines">
    <li><b>Consenso:</b> ${granted.length ? esc(granted.join(', ')) : '<span class="b-bad">nessuno</span>'}</li>
    <li><b>Profilo:</b> ${filled} campi su 9 compilati</li>
    <li><b>Lavoro:</b> ${sessions.length} sessioni · ${ks.length} elementi estratti${toReview ? ` · <b>${toReview} da rivedere</b>` : ''}</li></ul>
  ${nextBannerHtml(personNext(p, snap, consent), id)}
  ${(() => {
    const have = new Set([p.birthplace, p.spouse_name, ...list(p.places), ...list(p.known_names)].map((x) => String(x || '').toLowerCase()));
    const cands = collectKnownNames(sessions).map((k) => k.right).filter((r) => !have.has(r.toLowerCase()));
    return cands.length ? `<div class="card"><p><b>${cands.length} ${cands.length === 1 ? 'nome corretto o confermato' : 'nomi corretti o confermati'} da te</b> non ${cands.length === 1 ? 'è' : 'sono'} ancora tra i «nomi da riconoscere»: ${esc(cands.join(', '))}.</p><button data-act="addKnownNames" data-id="${esc(id)}">Aggiungi ai nomi da riconoscere</button></div>` : '';
  })()}
  <h2>Sessioni</h2>
  ${sessions.map((s) => `<a class="card row" style="text-decoration:none;justify-content:space-between" href="#session/${esc(s.id)}"><span><b>Sessione ${s.number}</b> · ${esc(s.date)} ${esc(s.title)}</span><span class="badge">${s.status === 'done' ? 'svolta' : 'da fare'}</span></a>`).join('') || '<p class="muted">Nessuna sessione.</p>'}
  <p><button data-act="newSession" data-id="${esc(id)}">Nuova sessione</button></p>
  <h2>Dettagli</h2>
  <p class="linklist"><a class="btn" href="#person/${esc(id)}/profile">Profilo</a><a class="btn" href="${consentHref(id, `person/${id}`)}">Consenso</a><a class="btn" href="#person/${esc(id)}/plan">Piano e domande aggiuntive</a><a class="btn" href="#person/${esc(id)}/more">Altro: conoscenza, libro, cancellazione</a></p>`;
}
FORM.profile = async (f, d) => {
  const bool = ['has_children', 'has_grandchildren', 'military', 'emigrated', 'business'];
  const patch = {
    name: d.name, birth_year: d.birth_year ? Number(d.birth_year) : null, birthplace: d.birthplace, country: (d.country || 'IT').toUpperCase(),
    places: list(d.places), known_names: list(d.known_names), professions: list(d.professions), skills: list(d.skills), spouse_name: d.spouse_name, interests: d.interests,
    bio_context: d.bio_context, avoid_topics: d.avoid_topics,
    avoid_areas: AREAS.map((a) => a.id).filter((x) => d[`avoid_${x}`]),
    ...Object.fromEntries(bool.map((b) => [b, !!d[b]])),
  };
  await A.updatePerson(f.dataset.id, patch); toast('Profilo salvato'); location.hash = `person/${f.dataset.id}`;
};
FORM.addQuestion = async (f, d) => { await A.addQuestion(f.dataset.id, { text: d.text }); await rerender(); };
ACT.qStatus = async (el) => { await A.markQuestion(el.dataset.id, el.dataset.s); await rerender(); };
async function qContext(id) {
  const snap = await A.snapshot();
  const person = snap.persons.find((p) => p.id === id);
  const plan = buildPlan(person);
  const planQs = [...plan.sessions.flatMap((x) => x.areas.flatMap((a) => a.questions)), ...plan.closing];
  const askedIds = new Set(snap.sessions.filter((s) => s.person_id === id).flatMap((s) => Object.entries(s.asked || {}).filter(([, v]) => v === 'asked').map(([k]) => k)));
  const open = snap.questions.filter((q) => q.person_id === id && q.status === 'open').map((q) => q.text);
  return {
    person,
    knownItems: snap.knowledge.filter((k) => k.person_id === id && k.review.status !== 'rejected'),
    openQuestions: open,
    asked: [...planQs.filter((q) => askedIds.has(q.id)).map((q) => q.text), ...snap.questions.filter((q) => q.person_id === id && q.status === 'asked').map((q) => q.text)],
    planned: [...open, ...planQs.filter((q) => !askedIds.has(q.id)).map((q) => q.text)],
    focus: document.getElementById('qfocus')?.value || '',
  };
}
// New questions go through a duplicate check; the discarded ones stay visible with «Aggiungi comunque» (nothing disappears silently).
let qDups = [];
async function addQuestionsChecked(personId, qs) {
  const ctx = await qContext(personId);
  const { keep, dup } = splitDuplicates(qs.filter((q) => q?.text), [...ctx.openQuestions, ...ctx.asked, ...ctx.planned]);
  for (const q of keep) await A.addQuestion(personId, { text: q.text, area: q.area || '', source: 'ai' });
  qDups = dup.map((d) => ({ personId, text: d.q.text, area: d.q.area || '', of: d.of }));
  toast(`${keep.length} domande aggiunte${dup.length ? `, ${dup.length} doppioni scartati (li vedi sotto)` : ''}`, 6000);
  await rerender();
}
const qDupsHtml = (pid) => { const l = qDups.filter((d) => d.personId === pid); return l.length ? `<div class="card warnbox"><h3>${l.length} doppioni scartati</h3><p class="small muted">Somigliano a domande che hai già. Se non è così, aggiungile.</p>${l.map((d, i) => `<div class="q"><b>${esc(d.text)}</b><br><span class="small muted">Simile a: «${esc(d.of)}»</span><p class="row"><button class="mini" data-act="qKeepDup" data-i="${qDups.indexOf(d)}">Aggiungi comunque</button></p></div>`).join('')}<p><button class="mini" data-act="qClearDups" data-id="${esc(pid)}">Nascondi</button></p></div>` : ''; };
ACT.qKeepDup = async (el) => { const d = qDups[Number(el.dataset.i)]; if (!d) return; await A.addQuestion(d.personId, { text: d.text, area: d.area, source: 'ai' }); qDups.splice(Number(el.dataset.i), 1); await rerender(); };
ACT.qClearDups = async (el) => { qDups = qDups.filter((d) => d.personId !== el.dataset.id); await rerender(); };
ACT.qPrompt = async (el) => {
  const text = buildQuestionPrompt(await qContext(el.dataset.id));
  const pre = document.getElementById('qprompt'); pre.hidden = false; pre.textContent = text;
  await copy(text);
};
ACT.copyFixPhrase = async () => { await copy(FIX_PHRASE); toast('Copiata: incollala nella chat dell\'assistente e invia'); };
ACT.qImport = async (el) => {
  const j = parseJsonAnswer(document.getElementById('qanswer').value);
  await addQuestionsChecked(el.dataset.id, j.questions || []);
};
ACT.qApi = async (el) => {
  const ctx = await qContext(el.dataset.id);
  if (!(await A.consentFor(el.dataset.id)).ai_processing) throw new ConsentError('Manca il consenso all\'uso di strumenti AI');
  toast('Richiesta a Claude in corso…', 20000);
  const qs = await questionsWithClaude({ apiKey: settings.anthropicKey, model: settings.claudeModel, ...ctx });
  await addQuestionsChecked(el.dataset.id, qs);
};
ACT.newSession = async (el) => {
  const n = (await A.snapshot()).sessions.filter((s) => s.person_id === el.dataset.id).length + 1;
  const s = await A.createSession(el.dataset.id, { title: SESSION_SEQUENCE[n - 1]?.title || 'Ripresa argomenti aperti', interviewer: settings.actor || '' });
  location.hash = `session/${s.id}`;
};

// ---------- session ----------
let recorder = null; // { rec: Recorder, sessionId, questionId|null }
let pendingShare = null;
let dockOpen = false;
const qText = (id, ...lists) => lists.flat().find((q) => q.id === id)?.text || id;
// A re-render (e.g. «Fatta») replaces the DOM: put the recording controls back in their live state.
function restoreRecUI() {
  if (!recorder || current !== 'session') return;
  const c = document.getElementById('clock'); if (c) c.classList.add('live');
  if (recorder.questionId) {
    if (app.querySelector('.actionbar')) return; // guided live view renders the stop button itself
    const b = app.querySelector(`[data-act=qRecStart][data-q="${CSS.escape(recorder.questionId)}"]`);
    if (b) { b.dataset.act = 'qRecStop'; b.textContent = '■ Ferma e salva'; }
  } else {
    app.querySelector('[data-act=recStart]')?.setAttribute('disabled', '');
    app.querySelector('[data-act=recPause]')?.removeAttribute('disabled');
    app.querySelector('[data-act=recStop]')?.removeAttribute('disabled');
  }
}
async function session(id, sub, stepParam) {
  const s = await A.mustGet('sessions', id);
  const p = await A.mustGet('persons', s.person_id);
  const snap = await A.snapshot();
  const consent = await A.consentFor(p.id);
  const recs = snap.recordings.filter((r) => r.session_id === id);
  const trs = snap.transcripts.filter((t) => t.session_id === id);
  const plan = buildPlan(p);
  const planned = s.essential ? ESSENTIAL.map((text, i) => ({ id: `essential.${i + 1}`, text })) : (plan.sessions.find((x) => x.n === s.number)?.areas.flatMap((a) => a.questions) || []);
  const extra = snap.questions.filter((q) => q.person_id === p.id && q.status === 'open');
  const here = `session/${id}/${sub === 'live' || sub === 'after' ? sub : 'all'}`;
  const asked = s.asked || {};
  const closing = plan.closing;
  const activeQ = recorder?.questionId || [...planned, ...extra].find((q) => !asked[q.id])?.id;
  const answersOf = (qid) => recs.filter((r) => r.question_id === qid).sort((x, y) => (x.part || 0) - (y.part || 0));
  // Every answer stays: a new take never overwrites the previous one. The transcript preview shows at a glance where an answer was given.
  const qAnswers = (q) => answersOf(q.id).map((r, i) => {
    const tr = trs.find((t) => t.recording_id === r.id);
    const txt = tr ? tr.segments.map((x) => x.text).join(' ').trim() : '';
    return `<div class="small muted" style="margin:0 0 8px 14px">${i === 0 ? 'Risposta' : `Versione ${i + 1}`} · ${r.duration ? fmtTime(r.duration) : '—'} · ${esc(r.filename)}${r.ai_excluded ? ' · <b>prova</b>' : ''}<br>${txt ? `«${esc(txt.length > 160 ? txt.slice(0, 160) + '…' : txt)}»` : 'Senza trascrizione (usa «Trascrivi tutto»)'}</div>`;
  }).join('');
  const qRow = (q, kind) => `<div>${qRowMain(q, kind)}${qAnswers(q)}</div>`;
  const qRowMain = (q, kind) => `<div class="q row ${asked[q.id] ? 'done' : ''}${q.id === activeQ ? ' active' : ''}" style="justify-content:space-between"><span>${esc(q.text)}</span><span class="row">${asked[q.id] ? `<span class="badge">${asked[q.id] === 'asked' ? 'fatta' : 'saltata'}</span>${answersOf(q.id).length ? `<button class="mini" data-act="qRecStart" data-id="${esc(id)}" data-q="${esc(q.id)}" data-kind="${kind}" ${canRecord() && consent.record_audio ? '' : 'disabled'}>● ${answersOf(q.id).length === 1 ? 'Seconda versione' : 'Altra versione'}</button>` : `<button class="mini" data-act="askReopen" data-id="${esc(id)}" data-q="${esc(q.id)}" data-kind="${kind}">Riapri</button>`}` : `<button class="primary" data-act="qRecStart" data-id="${esc(id)}" data-q="${esc(q.id)}" data-kind="${kind}" ${canRecord() && consent.record_audio ? '' : 'disabled'}>● Rispondi</button><button class="mini" data-act="ask" data-id="${esc(id)}" data-q="${esc(q.id)}" data-kind="${kind}" data-s="asked">Fatta</button><button class="mini" data-act="ask" data-id="${esc(id)}" data-q="${esc(q.id)}" data-kind="${kind}" data-s="skipped">Salta</button>`}</span></div>`;
  // Section blocks are shared by the full page and the guided modes.
  const secInterview = `
  <div class="card">
    <details><summary><b>Prima di iniziare</b></summary><ul class="small">
      <li>Consenso a voce all'inizio della registrazione (data, luogo, presenti, «sei d'accordo che registriamo?»).</li>
      <li>Telefono in modalità aereo, a 30–50 cm, su un panno. Doppia registrazione (es. Memo Vocali + questa app).</li>
      <li>Domande aperte, una alla volta, poi silenzio. Segui gli appigli: persone, luoghi, «si faceva così».</li>
      <li>Massimo 45 minuti. Fermati ai segni di stanchezza.</li></ul></details>
    <label class="check"><input type="checkbox" data-change="essential" data-id="${esc(id)}"${s.essential ? ' checked' : ''}> Sessione essenziale (poco tempo: le 5 domande più importanti)</label>
    ${consent.record_audio ? '' : `<p class="warnbox small"><b>Registrazione bloccata: manca il consenso a registrare.</b> <a href="${consentHref(p.id, `${here}`)}">Registralo ora</a>.</p>`}
    ${pendingShare ? `<p class="card small"><b>Risposta salvata.</b> <button class="primary" data-act="shareRec" data-id="${esc(pendingShare)}">Salva nel cloud</button> <button data-act="hideShare">Più tardi</button></p>` : ''}
    <h3>Domande della sessione</h3>
    ${planned.map((q) => qRow(q, 'plan')).join('') || '<p class="muted">Piano esaurito: usa le domande aggiuntive.</p>'}
    ${extra.length ? `<h3>Domande aggiuntive</h3>${extra.map((q) => qRow(q, 'extra')).join('')}` : ''}
    <p class="small muted">Chiusura e appunti sono sempre nella barra in basso.</p>
  </div>`;
  const secRec = `
  <div class="card ${consent.record_audio ? '' : 'warnbox'}">
    ${consent.record_audio ? '' : `<p><b>Manca il consenso a registrare.</b> <a href="${consentHref(p.id, `${here}`)}">Registralo ora</a>.</p>`}
    ${canRecord() ? `<div class="row"><span class="rec" id="clock">00:00:00</span><button class="primary" data-act="recStart" data-id="${esc(id)}" ${consent.record_audio ? '' : 'disabled'}>● Registra</button><button data-act="recPause" disabled>Pausa</button><button data-act="recStop" data-id="${esc(id)}" disabled>■ Ferma e salva</button></div>
    <p class="muted small">Tieni lo schermo acceso e l'app in primo piano: su iPad la registrazione si interrompe se lo schermo si spegne o cambi app. Per sessioni lunghe usa anche Memo Vocali.</p>` : '<p class="muted">Registrazione non disponibile in questo browser: registra con Memo Vocali e importa il file.</p>'}
    <label for="audiofile">Importa un file audio o video (originale, es. da Memo Vocali → Salva su File)</label>
    <input id="audiofile" type="file" accept="audio/*,video/*,.m4a,.mp3,.wav,.aac,.ogg,.webm" multiple data-change="importAudio" data-id="${esc(id)}" ${consent.record_audio ? '' : 'disabled'}>
    ${consent.record_audio ? '' : '<p class="small muted">Importazione bloccata: manca il consenso a registrare (vedi sopra).</p>'}
    <div id="importres" class="small" role="status"></div>
    ${(await Promise.all(recs.map(async (r) => `<div class="q"><b>${esc(r.filename)}</b> <span class="muted small">${kb(r.size)}${r.duration ? ` • ${fmtTime(r.duration)}` : ''} • ${r.source === 'recorded' ? 'registrato nell\'app' : `importato da «${esc(r.original_name)}»`}${r.question_id ? ` · risposta a «${esc(qText(r.question_id, planned, extra, closing))}»` : ''} <span class="badge">SHA-256 ${esc(r.sha256.slice(0, 12))}…</span></span>
      ${r.audio_missing ? '<p class="muted">Audio non presente in questo archivio.</p>' : `<audio controls preload="none" src="${await blobUrl(r.id)}" style="width:100%"></audio>`}
      <p class="row"><button data-act="verify" data-id="${esc(r.id)}">Verifica integrità</button><button data-act="shareRec" data-id="${esc(r.id)}">Salva nel cloud</button><button data-act="dlRec" data-id="${esc(r.id)}">Scarica originale</button>${settings.openaiKey && consent.transcribe && consent.ai_processing ? `<button data-act="transcribeApi" data-id="${esc(r.id)}">Trascrivi con OpenAI</button>` : ''}</p>
      <label class="check small"><input type="checkbox" data-change="aiExclude" data-id="${esc(r.id)}"${r.ai_excluded ? ' checked' : ''}> Prova: non includere nel testo per l'AI</label>
      <p class="row"><button class="danger mini" data-act="delRecStart" data-id="${esc(r.id)}">Elimina registrazione…</button></p><div class="delbox"></div></div>`))).join('')}
  </div>`;
  const AI_APPS = [['ChatGPT', 'https://chatgpt.com/', '#10a37f', 'GPT'], ['Gemini', 'https://gemini.google.com/app', '#4285f4', 'Ge'], ['Claude', 'https://claude.ai/new', '#d97757', 'Cl']];
  const copyBlock = trs.length ? `<div class="card explain"><h3>Come funziona</h3>
      <p class="small">Un assistente (ChatGPT, Gemini o Claude) sistema i nomi e le parole sbagliate della trascrizione. Non cambia nulla da solo: decidi tu cosa tenere.</p>
      <p class="steps3">① <b>Prepara il testo</b><br>② <b>Apri un assistente e incolla</b><br>③ <b>Torna qui con la risposta</b></p></div>
    <p class="stepno">① Prepara il testo</p>
    <p class="row"><button class="primary big" data-act="cleanPrompt" data-id="${esc(id)}">${(() => { const n = uncorrectedRecordings({ recs, trs, cleanups: s.cleanups || [] }).length; return n ? `Correggi le pronte (${n}) · prepara e copia` : 'Prepara e copia il testo'; })()}</button></p><div id="cleanbox" hidden></div>
    <p class="stepno">② Apri un assistente e incolla</p>
    <p class="row aibtns">${AI_APPS.map(([n, u, c, m]) => `<a class="btn big aibtn" href="${u}" target="_blank" rel="noopener"><span class="aimark" style="background:${c}">${m}</span>Apri ${n}</a>`).join('')}</p>
    <p class="small muted">Incolla il testo e invia.</p>
    <p class="stepno">③ Torna qui con la risposta</p>
    <p class="small muted">Copia la risposta dell'assistente e incollala qui sotto.</p>` : '';
  const addTrForm = `
<form data-form="addTranscript" data-id="${esc(id)}">
      <h3>Aggiungi trascrizione</h3>
      ${!consent.transcribe ? '<p class="warnbox card">Manca il consenso a trascrivere.</p>' : ''}
      <label for="f-rec">Registrazione di riferimento</label><select id="f-rec" name="recording_id"><option value="">(nessuna)</option>${recs.map((r) => `<option value="${esc(r.id)}">${esc(r.filename)}</option>`).join('')}</select>
      <label for="tfile">File di testo (.txt, .vtt, .srt) oppure incolla sotto</label><input id="tfile" type="file" accept=".txt,.vtt,.srt,text/*" data-change="loadTranscriptFile">
      ${area('text', 'Testo (formato consigliato: [00:00:09] NAR: …)', '', 'id="ttext" style="min-height:160px" placeholder="[00:00:09] NAR: ..."')}
      <p><button class="primary" ${consent.transcribe ? '' : 'disabled'}>Salva trascrizione</button></p>
    </form>`;
  const secAsr = (() => {
    const todo = recs.filter((r) => !r.audio_missing && !trs.some((t) => t.recording_id === r.id));
    return `<div class="card ${consent.transcribe ? '' : 'warnbox'}"><h3>Trascrizione automatica (gratis, sul dispositivo)</h3>
    <p class="small muted">Nessun costo e l'audio non esce dall'iPad. Al primo uso scarica il modello (usa il Wi-Fi); poi funziona anche offline. Tieni lo schermo acceso. Il dialetto e le voci difficili possono dare errori: rileggi sempre.</p>
    ${consent.transcribe ? '' : `<p><b>Manca il consenso a trascrivere</b> <a href="${consentHref(p.id, `${here}`)}">Registralo ora</a>.</p>`}
    ${self.crossOriginIsolated ? '' : '<p class="b-bad small">Per usare la trascrizione l\'app deve riavviarsi una volta: <button data-act="reloadApp">Riavvia l\'app</button></p>'}
    <div class="row"><select id="asrmodel" aria-label="Modello">${opt(WHISPER_MODELS, settings.asrModel || 'small-q5_1')}</select>
    <button class="primary" data-act="asrRun" data-id="${esc(id)}" ${consent.transcribe && todo.length ? '' : 'disabled'}>Trascrivi tutto (${todo.length})</button><button data-act="asrStop" id="asrstop" hidden>Interrompi</button></div>
    <p class="small${asrError ? ' b-bad' : ''}" id="asrstat" role="status">${asrError || (todo.length ? '' : 'Tutte le registrazioni hanno già una trascrizione.')}</p></div>`;
  })();
  const secTr = `
  <div class="card">
    ${copyBlock}
    ${trs.map((t) => transcriptBlock(t, recs)).join('')}
    ${cleanupBlock(s, consent, here, { recs, trs })}
    ${addTrForm}
  </div>`;
  const secEx = `
  <div class="card">
    ${trs.length ? trs.map((t) => `<div class="q"><b>Trascrizione ${esc(t.id.slice(-6))}</b> (${t.segments.length} segmenti)${snap.knowledge.some((k) => k.transcript_id === t.id) ? '' : '<p class="muted small">Nessuna conoscenza estratta per questa registrazione.</p>'}
      <p class="row"><button data-act="exPrompt" data-id="${esc(t.id)}">Prepara richiesta per Claude e copia</button>${settings.anthropicKey ? `<button data-act="exApi" data-id="${esc(t.id)}">Estrai con Claude (API)</button>` : ''}</p>
      <pre id="exprompt-${esc(t.id)}" hidden></pre>
      ${area(`ans-${t.id}`, 'Incolla qui la risposta (copiata dal riquadro di codice)', '', `id="exans-${esc(t.id)}"`)}${fixHint}
      <p><button data-act="exImport" data-id="${esc(t.id)}">Importa risposta</button></p></div>`).join('') : '<p class="muted">Serve prima una trascrizione.</p>'}
    ${!consent.ai_processing ? '<p class="small muted">L\'estrazione con AI richiede il consenso «Usare strumenti AI». Senza, inserisci gli elementi a mano qui sotto.</p>' : ''}
    <details><summary>Aggiungi un elemento a mano</summary>
      <form data-form="manualKnowledge" data-id="${esc(id)}">
        <div class="grid"><div><label for="f-type">Tipo</label><select id="f-type" name="type">${opt(KNOWLEDGE_TYPES, 'story')}</select></div>
        <div><label for="f-nature">Natura</label><select id="f-nature" name="nature">${opt({ direct_statement: NATURES.direct_statement, interviewer_note: NATURES.interviewer_note })}</select></div>
        <div><label for="f-tr">Trascrizione</label><select id="f-tr" name="transcript_id"><option value="">(nessuna)</option>${trs.map((t) => `<option value="${esc(t.id)}">${esc(t.id.slice(-6))}</option>`).join('')}</select></div></div>
        ${field('title', 'Titolo', '', 'text', 'required')}${area('statement', 'Contenuto (fedele)', '', 'required')}${field('quote', 'Citazione letterale (facoltativa)')}
        <div class="grid">${field('segment_ids', 'Segmenti (es. s3, s4)')}${field('people', 'Persone')}${field('places', 'Luoghi')}${field('period', 'Periodo')}</div>
        <p><button class="primary">Aggiungi</button></p>
      </form></details>
    <p><a class="btn" href="#knowledge/${esc(p.id)}">Rivedi la conoscenza estratta →</a></p>
  </div>`;

  // ---- guided modes: hub, live interview, after-interview list. «Vista completa» is the page below. ----
  const ctx = { consent, session: s, recs, trs, knowledge: snap.knowledge.filter((k) => trs.some((t) => t.id === k.transcript_id)), cleanups: s.cleanups || [] };
  const next = nextStep(ctx);
  const base = `#session/${esc(id)}`;
  const nextHref = next.go === 'consent' ? `#person/${esc(p.id)}` : next.go === 'live' ? `${base}/live` : next.go === 'after:book' ? `${base}/after/book` : `${base}/after/${next.go.split(':')[1]}`;
  const back = (href, label) => `<p class="small"><a href="${href}">← ${label}</a></p>`;
  const nextBox = `<div class="card nextbox"><p class="small muted">Cosa fare ora</p><p class="nexttext"><b>${esc(next.text)}</b></p><a class="btn primary big" href="${nextHref}">${esc(next.cta)} →</a></div>`;
  const hubHtml = () => `${back(`#person/${esc(p.id)}`, esc(p.name))}<h1>Sessione ${s.number}: ${esc(s.title)}</h1>${nextBox}
    <div class="grid"><a class="btn big" href="${base}/live"><span>1 · Intervista<br><span class="small muted">domande una alla volta e registrazione</span></span></a>
    <a class="btn big" href="${base}/after"><span>2 · Dopo l'intervista<br><span class="small muted">trascrivi, correggi, rivedi, libro</span></span></a></div>
    <p class="small"><a href="${base}/all">Vista completa: tutte le sezioni in una pagina</a></p>`;

  const savedKey = `kp.saved.${id}`; const undoKey = `kp.undo.${id}`;
  const savedQ = sub === 'live' ? sessionStorage.getItem(savedKey) : null;
  const savedRec = savedQ && asked[savedQ] ? answersOf(savedQ).at(-1) : null;
  const savedAudio = savedRec && !savedRec.audio_missing ? await blobUrl(savedRec.id) : null;
  const liveKey = `kp.live.${id}`;
  const liveStarted = () => recs.length > 0 || sessionStorage.getItem(liveKey) === '1';
  const order = [...planned.map((q) => ({ q, kind: 'plan' })), ...extra.map((q) => ({ q, kind: 'extra' })), ...closing.map((q) => ({ q, kind: 'plan' }))];
  const liveHtml = () => {
    const head = `${back(base, 'Sessione')}<h1>Intervista · ${esc(p.name)}</h1>`;
    if (!consent.record_audio) return `${head}<div class="card warnbox"><p><b>Manca il consenso a registrare.</b></p><a class="btn primary big" href="${consentHref(p.id, `session/${id}/live`)}">Registra il consenso</a></div>`;
    if (!liveStarted()) return `${head}<div class="card"><h2>Prima di iniziare</h2>
      <ul class="checklist"><li class="ok">Consenso a registrare: dato</li>
      <li class="${canRecord() ? 'ok' : 'bad'}">Microfono: ${canRecord() ? 'disponibile (il browser lo chiederà)' : 'non disponibile qui: registra con Memo Vocali e importa il file in «Dopo l\'intervista»'}</li>
      <li>Consenso a voce all'inizio: data, luogo, presenti, «sei d'accordo che registriamo?»</li>
      <li>Telefono in modalità aereo, a 30–50 cm, su un panno. Registra anche con Memo Vocali</li>
      <li>Una domanda alla volta, poi silenzio. Massimo 45 minuti</li></ul></div>
      <div class="actionbar"><button class="primary big" data-act="liveStart" data-id="${esc(id)}">Inizia l'intervista</button></div>`;
    const pick = sessionStorage.getItem(`kp.pick.${id}`);
    const cur = order.find((o) => o.q.id === recorder?.questionId) || order.find((o) => o.q.id === pick && !asked[o.q.id]) || order.find((o) => !asked[o.q.id]);
    const recording = !!recorder?.questionId;
    const showSaved = !recording && !!savedRec;
    const notes = `<details class="card"><summary><b>Appunti</b></summary><textarea id="livenotes" placeholder="Nomi, luoghi, «si faceva così»…">${esc(s.live_notes || '')}</textarea>
      <p class="row"><button data-act="followups" data-id="${esc(id)}">Suggerisci approfondimenti</button><button class="primary" data-act="saveNotes" data-id="${esc(id)}">Salva appunti</button></p><div id="fups"></div></details>`;
    const open = showSaved ? order.filter((o) => !asked[o.q.id]) : cur ? order.filter((o) => !asked[o.q.id] && o.q.id !== cur.q.id) : [];
    const pickBtn = (o, i) => `<button class="pick" data-act="livePick" data-q="${esc(o.q.id)}" data-id="${esc(id)}" ${recording ? 'disabled' : ''}>${i === 0 ? '<span class="badge">Prossima</span> ' : ''}${esc(o.q.text)}</button>`;
    const sugg = open.length ? `<div class="sugg"><h3>Altre domande</h3>${open.slice(0, 3).map(pickBtn).join('')}</div>` : '';
    const side = `<aside class="sidecol"><h3>Altre domande (${open.length})</h3>${open.map(pickBtn).join('') || '<p class="muted small">Nessuna aperta.</p>'}<h3>Fatte (${order.filter((o) => asked[o.q.id]).length})</h3>${order.filter((o) => asked[o.q.id]).map((o) => qRow(o.q, o.kind)).join('')}</aside>`;
    const all = `<details class="card allq"><summary><b>Tutte le domande</b> <span class="muted small">(${order.filter((o) => asked[o.q.id]).length}/${order.length} fatte)</span></summary>${order.map((o) => qRow(o.q, o.kind)).join('')}</details>`;
    const share = pendingShare ? `<p class="card small"><b>Risposta salvata.</b> <button class="primary" data-act="shareRec" data-id="${esc(pendingShare)}">Salva nel cloud</button> <button data-act="hideShare">Più tardi</button></p>` : '';
    const dis = canRecord() ? '' : 'disabled';
    if (showSaved) {
      const o = order.find((x) => x.q.id === savedQ);
      const ans = answersOf(savedQ);
      const undoId = sessionStorage.getItem(undoKey);
      const nextO = open[0];
      const cut = (t) => (t.length > 70 ? `${t.slice(0, 67)}…` : t);
      const rec = (extra) => `data-act="qRecStart" data-id="${esc(id)}" data-q="${esc(savedQ)}" data-kind="${o.kind}" ${extra} ${dis}`;
      return `${head}${share}<div class="livegrid"><div class="livemain"><div class="card livecard savedcard">
        <p class="small muted">Domanda ${order.indexOf(o) + 1} di ${order.length} · <b class="b-ok">Risposta salvata ✓</b> · ${savedRec.duration ? fmtTime(savedRec.duration) : '—'}</p>
        <p class="savedq">${esc(o.q.text)}</p>
        ${savedAudio ? `<audio controls preload="none" src="${savedAudio}" style="width:100%"></audio>` : ''}
        ${ans.length > 1 ? `<p class="small muted">${ans.length} registrazioni per questa domanda: restano tutte.</p>` : ''}
        ${undoId ? `<p class="small">La versione precedente è segnata come «prova»: resta salvata ma esce dal testo per l'AI. <button class="mini" data-act="redoUndo" data-id="${esc(undoId)}">Annulla</button></p>` : ''}
        <p class="row"><button class="big" ${rec('')}>＋ Aggiungi</button><button class="big" ${rec(`data-redo="${esc(savedRec.id)}"`)}>↻ Rifai</button></p>
        <p class="small muted"><b>Aggiungi</b>: un'altra registrazione, la prima resta. <b>Rifai</b>: nuova versione; la precedente diventa «prova».</p>
        <details><summary class="small">Altro…</summary><div class="q"><button class="danger mini" data-act="delRecStart" data-id="${esc(savedRec.id)}">Elimina questa registrazione…</button><div class="delbox"></div></div></details></div>
        ${open.length > 1 ? `<div class="sugg"><h3>Oppure:</h3>${open.slice(1, 3).map((x) => pickBtn(x, 1)).join('')}</div>` : ''}
        ${notes}${all}</div>${side}</div>
        <div class="actionbar"><button class="primary big" data-act="liveNext" data-id="${esc(id)}"><span>${nextO ? `Avanti: domanda ${order.indexOf(nextO) + 1}<br><span class="small nextq">${esc(cut(nextO.q.text))}</span>` : 'Avanti'}</span></button></div>`;
    }
    if (!cur) return `${head}${share}<div class="card"><h2>Domande finite</h2><p>Hai fatto o saltato tutte le domande, chiusura compresa.</p></div>${notes}${all}
      <div class="actionbar"><button class="primary big" data-act="liveFinish" data-id="${esc(id)}">Fine intervista</button></div>`;
    const n = order.indexOf(cur) + 1;
    return `${head}${share}<div class="livegrid"><div class="livemain"><div class="card livecard"><p class="small muted">Domanda ${n} di ${order.length}${closing.some((c) => c.id === cur.q.id) ? ' · chiusura' : ''}</p>
      <p class="livequestion">${esc(cur.q.text)}</p>
      ${recording ? '<p><span class="rec live" id="clock">00:00:00</span></p>' : ''}
      ${answersOf(cur.q.id).length ? `<p class="small muted">Già registrata ${answersOf(cur.q.id).length} volte: ogni nuova registrazione è una versione in più.</p>` : ''}</div>
      ${sugg}
      ${notes}${all}</div>${side}</div>
      <div class="actionbar">${recording
    ? `<button class="primary big" data-act="qRecStop" data-id="${esc(id)}" data-q="${esc(cur.q.id)}" data-kind="${cur.kind}">■ Ferma e salva</button>`
    : `<button class="primary big" data-act="qRecStart" data-id="${esc(id)}" data-q="${esc(cur.q.id)}" data-kind="${cur.kind}" ${dis}>● Rispondi</button><button class="big" data-act="ask" data-id="${esc(id)}" data-q="${esc(cur.q.id)}" data-kind="${cur.kind}" data-s="skipped">Salta</button>`}</div>`;
  };

  // Round 2: the assistant reads the reviewed text (user's corrections applied to the sent copy only).
  const reviewedExtract = () => {
    const v = s.cleanups.at(-1);
    const openN = currentVersions(s.cleanups).flatMap((c) => [...c.doubts, ...c.names]).filter((i) => i.status === 'open').length;
    const form = `<p class="stepno">① Prepara il testo</p>
      <p class="row"><button class="primary big" data-act="exrPrompt" data-id="${esc(id)}" data-c="${esc(v.id)}">Prepara e copia il testo</button></p><div id="exrbox" hidden></div>
      <p class="stepno">② Apri un assistente e incolla</p>
      <p class="row aibtns">${AI_APPS.map(([n, u, c, m]) => `<a class="btn big aibtn" href="${u}" target="_blank" rel="noopener"><span class="aimark" style="background:${c}">${m}</span>Apri ${n}</a>`).join('')}</p>
      <p class="stepno">③ Torna qui con la risposta</p>
      ${area('exrans', 'Incolla qui la risposta (copiata dal riquadro di codice)', '', 'id="exrans"')}${fixHint}
      <p><button class="primary" data-act="exrImport" data-id="${esc(id)}" data-c="${esc(v.id)}" ${consent.ai_processing ? '' : 'disabled'}>Importa gli elementi</button></p>`;
    return `<div class="card explain"><h3>Come funziona</h3><p class="small">Stesso procedimento di prima. Questa volta l'assistente legge il testo già corretto e rivisto da te e ne ricava storie, luoghi, persone e procedimenti. Ogni elemento resta collegato al punto della registrazione.</p></div>
      ${openN ? `<div class="card warnbox"><p><b>${openN} dubbi o nomi ancora da rivedere.</b> Meglio sistemarli prima: l'assistente userebbe il testo con gli errori.</p><p class="row"><a class="btn" href="${base}/after/review">Vai a rivedere</a><button data-act="exrShow">Estrai comunque</button></p></div><div id="exrform" hidden>${form}</div>` : form}
      <details style="margin-top:12px"><summary class="small">Estrai dalla trascrizione grezza (senza revisione)</summary>${secEx}</details>`;
  };
  const afterHtml = () => {
    const steps = afterSteps(ctx);
    const want = stepParam || (next.go.startsWith('after:') ? next.go.split(':')[1] : '');
    const badge = { done: '✓ fatto', todo: '→ da fare', blocked: '🔒 bloccato' };
    const body = {
      transcribe: `<label for="audiofile">Importa un file audio o video (originale, es. da Memo Vocali → Salva su File)</label>
        <input id="audiofile" type="file" accept="audio/*,video/*,.m4a,.mp3,.wav,.aac,.ogg,.webm" multiple data-change="importAudio" data-id="${esc(id)}" ${consent.record_audio ? '' : 'disabled'}><div id="importres" class="small" role="status"></div>
        <p class="small muted">${recs.length} registrazioni in questa sessione.</p>${secAsr}
        ${trs.map((t) => transcriptBlock(t, recs)).join('')}<details><summary>Aggiungi una trascrizione a mano</summary>${addTrForm}</details>`,
      clean: `${copyBlock || '<p class="muted">Serve prima una trascrizione.</p>'}${cleanupPaste(s, consent, here)}`,
      review: cleanupReview(s, { recs, trs }) || '<p class="muted">Serve prima il testo corretto dall\'AI.</p>',
      extract: s.cleanups?.length ? reviewedExtract() : `<p class="small muted">Meglio prima correggere con l'assistente (passo 2): l'estrazione parte dal testo rivisto.</p>${secEx}`,
      knowledge: `<p>${ctx.knowledge.length} elementi estratti, ${ctx.knowledge.filter((k) => k.review?.status === 'unreviewed').length} da rivedere.</p><a class="btn primary big" href="#knowledge/${esc(p.id)}">Rivedi gli elementi →</a>`,
      book: `<p class="row"><a class="btn primary" href="#story/${esc(p.id)}">Racconto per capitoli</a><a class="btn" href="#book/${esc(p.id)}">Libro di famiglia</a><a class="btn" href="#knowledge/${esc(p.id)}">Rivedi la conoscenza</a><a class="btn primary" href="#archive">Backup</a></p>`,
    };
    return `${back(base, 'Sessione')}<h1>Dopo l'intervista · ${esc(p.name)}</h1>${nextBox}
      ${steps.map((st, i) => `<details class="step ${st.state}" data-step="${st.key}" ${st.key === want ? 'open' : ''}><summary><span class="stepnum">${i + 1}</span><span class="steptitle"><b>${esc(st.title)}</b><br><span class="small muted stepnote">${esc(st.note)}</span></span><span class="who who-${st.who}">${{ app: 'App', ai: 'Assistente', you: 'Tu' }[st.who]}</span><span class="badge stepbadge">${badge[st.state]}</span></summary><div class="stepbody">${body[st.key]}</div></details>`).join('')}`;
  };
  if (!['all', 'live', 'after'].includes(sub)) { app.innerHTML = hubHtml(); return; }
  const lostHelp = `<p><b>Cosa fare ora:</b> ${esc(next.text)}</p><p><a class="btn primary mini" href="${nextHref}">${esc(next.cta)} →</a></p>`;
  if (sub === 'live') {
    const rec = !!recorder?.questionId;
    const key = !consent.record_audio ? '' : !liveStarted() ? 'live-start' : rec ? 'live-recording' : savedRec ? 'live-saved' : order.some((o) => !asked[o.q.id]) ? 'live-question' : '';
    app.innerHTML = liveHtml() + tipBar(key, lostHelp); restoreRecUI(); return;
  }
  if (sub === 'after') {
    const want = stepParam || (next.go.startsWith('after:') ? next.go.split(':')[1] : '');
    app.innerHTML = afterHtml() + tipBar(`after-${want}`, lostHelp); return;
  }
  app.innerHTML = `
  <p class="small"><a href="#session/${esc(id)}">← Sessione ${s.number}</a> · <a href="#person/${esc(p.id)}">${esc(p.name)}</a></p>
  <h1>Sessione ${s.number}: ${esc(s.title)}</h1>
  <details class="card"><summary><b>Dettagli e note della sessione</b></summary><form data-form="session" data-id="${esc(id)}">
    <div class="grid">${field('date', 'Data', s.date, 'date')}${field('interviewer', 'Intervistatore', s.interviewer)}${field('location', 'Luogo', s.location)}${field('present', 'Presenti', s.present)}</div>
    ${field('title', 'Titolo', s.title)}
    ${area('notes', 'Note di sessione (da chiarire, da riprendere, richieste di riservatezza)', s.notes)}
    <div class="grid"><div><label for="f-status">Stato</label><select id="f-status" name="status">${opt({ planned: 'Da fare', done: 'Svolta' }, s.status)}</select></div>
    <div><label for="f-vis">Audio e trascrizioni condivisibili con</label><select id="f-vis" name="visibility">${opt(Object.fromEntries(VISIBILITY.map((v) => [v, VISIBILITY_LABELS[v]])), s.visibility)}</select></div></div>
    <p><button class="primary">Salva</button></p>
  </form></details>

  <div class="split"><div class="col">
  <h2>1. Intervista</h2>
  ${secInterview}
  </div><div class="col">
  <h2>2. Registrazione</h2>
  ${secRec}
  <h2>3. Trascrizione</h2>
  ${secAsr}
  ${secTr}
  <h2>4. Estrazione della conoscenza</h2>
  ${secEx}
  </div></div>
  <div class="dock${dockOpen ? ' open' : ''}" id="dock">
    <button class="dockbar" data-act="dockToggle" aria-expanded="${dockOpen}"><span><b>Chiusura (sempre)</b> · ${closing.filter((q) => asked[q.id]).length}/${closing.length} fatte · Appunti</span><span id="dockArrow">${dockOpen ? '▼' : '▲'}</span></button>
    <div class="dockbody">
      <div class="col2"><div><h3>Chiusura: a fine sessione, una volta</h3>${closing.map((q) => qRow(q, 'plan')).join('')}</div>
      <div><h3>Appunti sulla risposta</h3>
        <textarea id="livenotes" placeholder="Scrivi qualche parola di ciò che sta raccontando: nomi, luoghi, «si faceva così»…">${esc(s.live_notes || '')}</textarea>
        <p class="row"><button data-act="followups" data-id="${esc(id)}">Suggerisci approfondimenti</button><button class="primary" data-act="saveNotes" data-id="${esc(id)}">Salva appunti</button></p>
        <div id="fups"></div></div></div>
    </div>
  </div>`;
}

// ---- review of doubts and names: one clear row per item, changes update only that row ----
const hl = (text, needle) => {
  const k = needle ? text.toLowerCase().indexOf(needle.toLowerCase()) : -1;
  return k < 0 ? esc(text) : `${esc(text.slice(0, k))}<mark>${esc(text.slice(k, k + needle.length))}</mark>${esc(text.slice(k + needle.length))}`;
};
// The sentence of the corrected text around the AI's word, and the draft segment (with its time) where Whisper heard the original word.
function reviewContext(v, ctx, heardWord, rightWord) {
  const sentences = v.text.split(/\n+/).flatMap((para) => (para.replace(/^\s*\[[^\]]*\]\s*/, '').match(/[^.!?…]+[.!?…]*/g) || []).map((x) => x.trim()).filter(Boolean));
  const rn = (rightWord || '').replace(/\s*\[\?\]\s*$/, '').toLowerCase();
  const fixed = rn ? sentences.find((x) => x.toLowerCase().includes(rn)) : null;
  let heard = null;
  if (heardWord) for (const t of ctx.trs) {
    const seg = t.segments.find((x) => x.text.toLowerCase().includes(heardWord.toLowerCase()));
    if (seg) { heard = { seg, rec: ctx.recs.find((r) => r.id === t.recording_id) }; break; }
  }
  return { fixed, heard };
}
function reviewRow(sid, v, kind, i, ctx) {
  const isD = kind === 'doubts';
  const base = isD ? i.hypothesis : i.name.replace(/\s*\(.*$/, '');
  const { fixed, heard } = reviewContext(v, ctx, isD ? i.draft : null, base);
  const data = `data-id="${esc(sid)}" data-c="${esc(v.id)}" data-k="${kind}" data-i="${esc(i.id)}"`;
  const btn = (st, label) => `<button class="mini${i.status === st ? ' primary' : ''}" data-act="clRev" ${data} data-s="${st}">${label}</button>`;
  return `<div class="rv" data-state="${i.status}">
    <p class="rvline">${isD ? `Whisper ha sentito: <b>${esc(i.draft)}</b> → l'AI propone: <b>${esc(i.hypothesis)}</b>` : `Nome o luogo da verificare: <b>${esc(i.name)}</b>`}</p>
    ${i.why ? `<p class="small muted">${esc(i.why)}</p>` : ''}
    ${fixed ? `<p class="small ctx">Nel testo corretto: «${hl(fixed, base)}»</p>` : ''}
    ${heard ? `<p class="small ctx">Nell'audio: «${hl(heard.seg.text, i.draft)}»${heard.rec && heard.seg.start != null ? ` <button class="mini" data-act="play" data-rec="${esc(heard.rec.id)}" data-t="${heard.seg.start}">▶ Ascolta</button>` : ''}</p>` : ''}
    <p class="row">${btn('confirmed', isD ? `✓ Sì, è ${esc(i.hypothesis)}` : '✓ Scritto bene')}<button class="mini${i.status === 'to_fix' ? ' primary' : ''}" data-act="clFixOpen">${isD ? '✎ No, si dice…' : '✎ Si scrive…'}</button>${btn('ask_narrator', '? Da chiedere al narratore')}</p>
    <span class="rvfix" hidden><input class="rvin" value="${esc(i.correction || '')}" placeholder="Scrivi la parola giusta" autocomplete="off" autocapitalize="sentences"><button class="primary mini" data-act="clFixSave" ${data}>Salva</button><button class="mini" data-act="clFixCancel">Annulla</button></span>
    <p class="small"><span class="badge">${esc(CLEANUP_STATES[i.status])}</span>${i.correction ? ` → <b>${esc(i.correction)}</b>` : ''}</p></div>`;
}
function cleanupItems(sid, v, kind, ctx) {
  const items = v[kind];
  if (!items.length) return '<p class="muted small">Nessuna voce.</p>';
  const open = items.filter((i) => i.status === 'open').length;
  return `${items.map((i) => reviewRow(sid, v, kind, i, ctx)).join('')}
  ${open ? `<p><button data-act="clAll" data-n="${open}" data-id="${esc(sid)}" data-c="${esc(v.id)}" data-k="${kind}">Tutti giusti: i ${open} da rivedere</button></p>` : ''}`;
}
ACT.clRev = async (el) => {
  await A.reviewCleanup(el.dataset.id, el.dataset.c, el.dataset.k, el.dataset.i, el.dataset.s);
  await refreshReview(el.dataset.id);
};
ACT.addKnownNames = async (el) => {
  const p = await A.mustGet('persons', el.dataset.id); const snap = await A.snapshot();
  const have = new Set([p.birthplace, p.spouse_name, ...list(p.places), ...list(p.known_names)].map((x) => String(x || '').toLowerCase()));
  const add = collectKnownNames(snap.sessions.filter((x) => x.person_id === p.id)).map((k) => k.right).filter((r) => !have.has(r.toLowerCase()));
  await A.updatePerson(p.id, { known_names: [...list(p.known_names), ...add] });
  toast(`Aggiunti ai nomi da riconoscere: ${add.join(', ')}`); await rerender();
};
ACT.clAll = async (el) => {
  if (el.dataset.armed !== '1') { // two taps: «Tutti giusti» is not undone with one slip
    el.dataset.armed = '1'; el.textContent = `Sicuro? Tocca ancora: segna ${el.dataset.n} voci come giuste`;
    setTimeout(() => { if (el.isConnected) { el.dataset.armed = ''; el.textContent = `Tutti giusti: i ${el.dataset.n} da rivedere`; } }, 5000);
    return;
  }
  await A.reviewCleanup(el.dataset.id, el.dataset.c, el.dataset.k, 'all', 'confirmed');
  await refreshReview(el.dataset.id);
};
ACT.clFixOpen = (el) => { const f = el.closest('.rv').querySelector('.rvfix'); f.hidden = false; f.querySelector('input').focus(); };
ACT.clFixCancel = (el) => { el.closest('.rvfix').hidden = true; };
ACT.clFixSave = async (el) => {
  const val = el.closest('.rvfix').querySelector('input').value.trim();
  if (!val) return toast('Scrivi la parola giusta');
  await A.reviewCleanup(el.dataset.id, el.dataset.c, el.dataset.k, el.dataset.i, 'to_fix', '', val);
  toast('Salvato: la tua parola resta, il testo dell\'AI non cambia');
  await refreshReview(el.dataset.id);
};
// Redraw only the review block: no jump to the top, open/closed panels kept.
async function refreshReview(sid) {
  const box = document.getElementById('cleanreview');
  if (!box) return rerender();
  const s = await A.mustGet('sessions', sid); const snap = await A.snapshot();
  const ctx = { recs: snap.recordings.filter((r) => r.session_id === sid), trs: snap.transcripts.filter((t) => t.session_id === sid) };
  const was = [...box.querySelectorAll('details')].map((d) => d.open);
  const y = window.scrollY;
  const tmp = document.createElement('div'); tmp.innerHTML = cleanupReview(s, ctx);
  const nb = tmp.firstElementChild;
  nb.querySelectorAll('details').forEach((d, k) => { if (k < was.length) d.open = was[k]; });
  box.replaceWith(nb); window.scrollTo(0, y);
  await refreshAfterChrome(sid, s, snap);
}
// Keep the step counters («N da rivedere») and the «Cosa fare ora» banner in step with the data, without a full redraw.
async function refreshAfterChrome(sid, s, snap) {
  const steps = document.querySelectorAll('details.step[data-step]');
  if (!steps.length) return;
  const consent = await A.consentFor(s.person_id);
  const trs = snap.transcripts.filter((t) => t.session_id === sid);
  const ctx = { consent, session: s, recs: snap.recordings.filter((r) => r.session_id === sid), trs, knowledge: snap.knowledge.filter((k) => trs.some((t) => t.id === k.transcript_id)), cleanups: s.cleanups || [] };
  const badge = { done: '✓ fatto', todo: '→ da fare', blocked: '🔒 bloccato' };
  for (const st of afterSteps(ctx)) {
    const d = document.querySelector(`details.step[data-step="${st.key}"]`); if (!d) continue;
    d.classList.remove('done', 'todo', 'blocked'); d.classList.add(st.state);
    d.querySelector('.stepnote').textContent = st.note;
    d.querySelector('.stepbadge').textContent = badge[st.state];
  }
  const n = nextStep(ctx);
  const box = document.querySelector('.nextbox');
  if (box) {
    const href = n.go === 'consent' ? `#person/${s.person_id}` : n.go === 'live' ? `#session/${sid}/live` : `#session/${sid}/after/${n.go.split(':')[1]}`;
    box.querySelector('.nexttext b').textContent = n.text;
    const a = box.querySelector('a.btn'); if (a) { a.textContent = `${n.cta} →`; a.setAttribute('href', href); }
    const lost = document.querySelector('.lostsheet');
    if (lost) { lost.querySelector('p:first-child').innerHTML = `<b>Cosa fare ora:</b> ${esc(n.text)}`; const la = lost.querySelector('a.btn.mini.primary'); if (la) { la.textContent = `${n.cta} →`; la.setAttribute('href', href); } }
  }
}
function cleanupPaste(s, consent, from) {
  return `<div class="card"><h3>Incolla la risposta</h3>
    <p class="small muted">Ogni incollo è una nuova versione. Le trascrizioni originali non cambiano.</p>
    ${consent.ai_processing ? '' : `<p class="warnbox small"><b>Manca il consenso all'elaborazione AI</b> <a href="${consentHref(s.person_id, from || `session/${s.id}/after`)}">Registralo ora</a>.</p>`}
    ${area('cleanans', 'Incolla qui la risposta dell\'AI', '', 'id="cleanans"')}
    <p><button class="primary" data-act="clImport" data-id="${esc(s.id)}" ${consent.ai_processing ? '' : 'disabled'}>Importa testo corretto</button></p></div>`;
}
// Latest AI version: doubts and names first; the full corrected text stays closed until asked.
function cleanupReview(s, ctx = { recs: [], trs: [] }) {
  const list = s.cleanups || [];
  const cur = currentVersions(list);
  if (!cur.length) return '';
  const old = list.filter((o) => !cur.includes(o));
  const card = (v, n) => {
    const openD = v.doubts.filter((i) => i.status === 'open').length; const openN = v.names.filter((i) => i.status === 'open').length;
    const what = v.recording_ids ? `${v.recording_ids.length} ${v.recording_ids.length === 1 ? 'risposta' : 'risposte'}` : 'tutta la sessione';
    return `<div class="card"><h4>Correzione ${n} · ${what} · ${esc(v.created_at.slice(0, 16).replace('T', ' '))} · <span class="${openD + openN ? '' : 'b-ok'}">${openD + openN ? `${openD + openN} da rivedere` : 'tutto rivisto'}</span></h4>
    <details open><summary><b>Dubbi</b> (${v.doubts.length}${openD ? `, ${openD} da rivedere` : ''})</summary>${cleanupItems(s.id, v, 'doubts', ctx)}</details>
    <details open><summary><b>Nomi e luoghi da far verificare</b> (${v.names.length}${openN ? `, ${openN} da rivedere` : ''})</summary>${cleanupItems(s.id, v, 'names', ctx)}</details>
    <details><summary><b>Testo corretto</b> <span class="badge">interpretazione AI</span></summary><div class="q" style="white-space:pre-wrap">${esc(v.text)}</div></details></div>`;
  };
  return `<div id="cleanreview">${cur.map((v, i) => card(v, i + 1)).join('')}
    ${old.length ? `<details><summary class="muted small">Versioni sostituite (${old.length})</summary>${old.reverse().map((o) => `<div class="q small"><b>${esc(o.created_at.slice(0, 16).replace('T', ' '))}</b><div style="white-space:pre-wrap">${esc(o.text)}</div></div>`).join('')}</details>` : ''}</div>`;
}
function cleanupBlock(s, consent, from, ctx) { return cleanupPaste(s, consent, from) + cleanupReview(s, ctx); }

function transcriptBlock(t, recs) {
  const rec = recs.find((r) => r.id === t.recording_id);
  return `<details class="q"><summary><b>Trascrizione ${esc(t.id.slice(-6))}</b> <span class="muted small">${esc(t.source)} · ${t.segments.length} segmenti${rec ? ` · ${esc(rec.filename)}` : ''}</span></summary>
  ${t.segments.map((s) => `<div class="seg" id="seg-${esc(t.id)}-${esc(s.id)}"><span class="t">${esc(s.id)} ${s.start != null ? fmtTime(s.start) : ''} ${esc(s.speaker)}</span>${s.edits?.length ? ' <span class="badge">corretto</span>' : ''}<br><span class="txt">${esc(s.text)}</span>
    <span class="row">${rec && s.start != null ? `<button data-act="play" data-rec="${esc(rec.id)}" data-t="${s.start}">▶ Ascolta</button>` : ''}<button data-act="editSeg" data-t="${esc(t.id)}" data-s="${esc(s.id)}">Correggi</button></span></div>`).join('')}
  <p class="row"><button class="danger" data-act="delTrStart" data-id="${esc(t.id)}">Elimina questa trascrizione…</button></p><div class="delbox"></div>
  </details>`;
}
// Deleting a transcript needs three deliberate steps (open the panel, tick the box, type ELIMINA); the audio is never touched.
ACT.delTrStart = (el) => {
  const box = el.closest('details').querySelector('.delbox');
  box.innerHTML = `<div class="card warnbox"><p><b>Stai per eliminare la trascrizione, non l'audio.</b> L'audio originale resta intatto: dopo potrai rifarla con «Trascrivi tutto». Le correzioni fatte al testo andranno perse.</p>
    <label class="check"><input type="checkbox" class="dt-chk"> Ho capito: elimino solo il testo, non l'audio</label>
    <label>Per confermare scrivi ELIMINA</label><input class="dt-txt" autocomplete="off" autocapitalize="characters">
    <p class="row"><button class="danger dt-go" data-act="delTrConfirm" data-id="${esc(el.dataset.id)}" disabled>Elimina definitivamente</button><button data-act="delTrCancel">Annulla</button></p></div>`;
  const chk = box.querySelector('.dt-chk'); const txt = box.querySelector('.dt-txt'); const go = box.querySelector('.dt-go');
  const sync = () => { go.disabled = !(chk.checked && txt.value.trim() === 'ELIMINA'); };
  chk.addEventListener('change', sync); txt.addEventListener('input', sync);
};
ACT.aiExclude = async (el) => { await A.setAiExcluded(el.dataset.id, el.checked); toast(el.checked ? 'Esclusa dal testo per l\'AI' : 'Inclusa nel testo per l\'AI'); };
ACT.delRecStart = (el) => {
  const box = el.closest('.q').querySelector('.delbox');
  box.innerHTML = `<div class="card warnbox"><p><b>Stai per eliminare l'audio originale e le sue trascrizioni.</b> Non si può annullare. Se era l'unica risposta a una domanda, la domanda torna da fare. Se ci sono elementi di conoscenza collegati, l'eliminazione viene rifiutata.</p>
    <label class="check"><input type="checkbox" class="dt-chk"> Ho capito: l'audio sparisce per sempre</label>
    <label>Per confermare scrivi ELIMINA</label><input class="dt-txt" autocomplete="off" autocapitalize="characters">
    <p class="row"><button class="danger dt-go" data-act="delRecConfirm" data-id="${esc(el.dataset.id)}" disabled>Elimina definitivamente</button><button data-act="delTrCancel">Annulla</button></p></div>`;
  const chk = box.querySelector('.dt-chk'); const txt = box.querySelector('.dt-txt'); const go = box.querySelector('.dt-go');
  const sync = () => { go.disabled = !(chk.checked && txt.value.trim() === 'ELIMINA'); };
  chk.addEventListener('change', sync); txt.addEventListener('input', sync);
};
ACT.delRecConfirm = async (el) => {
  const box = el.closest('.delbox');
  if (!box.querySelector('.dt-chk').checked || box.querySelector('.dt-txt').value.trim() !== 'ELIMINA') return toast('Conferma non completa');
  await A.deleteRecording(el.dataset.id, 'eliminata dall\'utente');
  toast('Registrazione eliminata'); await rerender();
};
ACT.delTrCancel = (el) => { el.closest('.delbox').innerHTML = ''; };
ACT.delTrConfirm = async (el) => {
  const box = el.closest('.delbox');
  if (!box.querySelector('.dt-chk').checked || box.querySelector('.dt-txt').value.trim() !== 'ELIMINA') return toast('Conferma non completa');
  await A.deleteTranscript(el.dataset.id, 'eliminata dall\'utente per rifarla');
  toast('Trascrizione eliminata: l\'audio è intatto'); await rerender();
};

FORM.session = async (f, d) => { await A.updateSession(f.dataset.id, d); toast('Sessione salvata'); await rerender(); };
ACT.essential = async (el) => { await A.updateSession(el.dataset.id, { essential: el.checked }); await rerender(); };
ACT.ask = async (el) => {
  const s = await A.mustGet('sessions', el.dataset.id);
  if (el.dataset.kind === 'extra') await A.markQuestion(el.dataset.q, el.dataset.s, s.id);
  else await A.updateSession(s.id, { asked: { ...(s.asked || {}), [el.dataset.q]: el.dataset.s } });
  const ln = document.getElementById('livenotes');
  if (ln) await A.updateSession(s.id, { live_notes: ln.value });
  await rerender();
};
ACT.guideGo = (el) => document.getElementById(el.dataset.to)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
ACT.askReopen = async (el) => {
  const s = await A.mustGet('sessions', el.dataset.id);
  if (el.dataset.kind === 'extra') await A.markQuestion(el.dataset.q, 'open', null);
  else { const asked = { ...(s.asked || {}) }; delete asked[el.dataset.q]; await A.updateSession(s.id, { asked }); }
  await rerender();
};
ACT.saveNotes = async (el) => { await A.updateSession(el.dataset.id, { live_notes: document.getElementById('livenotes').value }); toast('Appunti salvati'); };
ACT.followups = async (el) => {
  const text = document.getElementById('livenotes').value;
  const last = text.split(/\n\s*\n/).filter(Boolean).pop() || text;
  const f = suggestFollowUps(last);
  const s = await A.mustGet('sessions', el.dataset.id);
  document.getElementById('fups').innerHTML = f.map((x) => `<div class="q row" style="justify-content:space-between"><span>${esc(x.text)} <span class="muted small">(${esc(x.why)})</span></span><button data-act="keepFollowup" data-p="${esc(s.person_id)}" data-text="${esc(x.text)}">Da riprendere</button></div>`).join('');
};
ACT.keepFollowup = async (el) => { await A.addQuestion(el.dataset.p, { text: el.dataset.text, source: 'followup' }); el.disabled = true; el.textContent = 'Aggiunta'; };
ACT.recStart = async (el) => {
  await startRecorder(el.dataset.id, null);
  restoreRecUI();
  toast('Registrazione avviata');
};
async function startRecorder(sessionId, questionId, redoOf = null) {
  if (recorder) throw new Error('Una registrazione è già in corso: fermala prima.');
  const draft = new DraftWriter(store, { sessionId, questionId, redoOf, mime: pickMime() || 'audio/webm' });
  const rec = new Recorder({ onTick: (t) => { const c = document.getElementById('clock'); if (c) c.textContent = fmtTime(t); if (draft.failed && !rec.warned) { rec.warned = true; toast('Attenzione: il salvataggio di sicurezza non funziona. Registra anche con Memo Vocali.', 8000); } }, onChunk: (b) => draft.add(b) });
  try { await rec.start(); } catch (e) { await draft.drop(); throw e; }
  recorder = Object.assign(rec, { sessionId, questionId, redoOf, draft });
}
// One answer = one original recording linked to its question; the question is marked as asked.
ACT.qRecStart = async (el) => {
  await startRecorder(el.dataset.id, el.dataset.q, el.dataset.redo || null);
  if (location.hash.endsWith('/live')) await rerender(); else restoreRecUI();
  toast('Registrazione avviata: parla, poi «Ferma e salva»');
};
ACT.qRecStop = async (el) => {
  const { questionId, sessionId, redoOf, draft } = recorder;
  const { blob, duration } = await recorder.stop();
  recorder = null;
  let rec;
  try { rec = await A.addRecording(sessionId, blob, { source: 'recorded', duration, question_id: questionId }); await draft.drop(); } catch (e) {
    download(blob, `registrazione-non-salvata-${Date.now()}.${blob.type.includes('mp4') ? 'm4a' : 'webm'}`);
    throw new Error(`Salvataggio non riuscito (${e.message}): il file è stato scaricato per non perderlo.`);
  }
  const s = await A.mustGet('sessions', sessionId);
  if (el.dataset.kind === 'extra') await A.markQuestion(questionId, 'asked', sessionId);
  else await A.updateSession(sessionId, { asked: { ...(s.asked || {}), [questionId]: 'asked' } });
  if (redoOf) { await A.setAiExcluded(redoOf, true); sessionStorage.setItem(`kp.undo.${sessionId}`, redoOf); } else sessionStorage.removeItem(`kp.undo.${sessionId}`);
  if (location.hash.endsWith('/live')) sessionStorage.setItem(`kp.saved.${sessionId}`, questionId);
  pendingShare = rec.id;
  toast('Risposta salvata');
  await rerender();
};
// Share sheet → the user picks Drive / iCloud / Files; the file already has its archive name.
ACT.shareRec = async (el) => {
  const r = await A.mustGet('recordings', el.dataset.id);
  const blob = await store.getBlob(r.id);
  if (!blob) throw new Error('Audio non disponibile su questo dispositivo');
  const file = new File([blob], r.filename, { type: r.mime });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: r.filename }); pendingShare = null; toast('Copia salvata'); await rerender(); } catch (e) { if (e.name !== 'AbortError') throw e; }
  } else { download(blob, r.filename); toast('Condivisione non disponibile: file scaricato'); }
};
const leaveSaved = (id) => { sessionStorage.removeItem(`kp.saved.${id}`); sessionStorage.removeItem(`kp.undo.${id}`); };
ACT.livePick = async (el) => { leaveSaved(el.dataset.id); sessionStorage.setItem(`kp.pick.${el.dataset.id}`, el.dataset.q); await rerender(); window.scrollTo(0, 0); };
ACT.liveNext = async (el) => { leaveSaved(el.dataset.id); await rerender(); window.scrollTo(0, 0); };
ACT.redoUndo = async (el) => { await A.setAiExcluded(el.dataset.id, false); sessionStorage.removeItem(`kp.undo.${(location.hash.split('/')[1] || '')}`); toast('Versione precedente di nuovo nel testo per l\'AI'); await rerender(); };
ACT.liveStart = async (el) => { sessionStorage.setItem(`kp.live.${el.dataset.id}`, '1'); await rerender(); };
ACT.liveFinish = async (el) => {
  await A.updateSession(el.dataset.id, { status: 'done' });
  toast('Intervista chiusa: ora «Dopo l\'intervista»');
  location.hash = `session/${el.dataset.id}/after`;
};
ACT.dockToggle = (el) => {
  dockOpen = !dockOpen;
  document.getElementById('dock')?.classList.toggle('open', dockOpen);
  el.setAttribute('aria-expanded', String(dockOpen));
  document.getElementById('dockArrow').textContent = dockOpen ? '▼' : '▲';
};
ACT.hideShare = async () => { pendingShare = null; await rerender(); };
ACT.recPause = async (el) => {
  if (recorder.state === 'recording') { recorder.pause(); el.textContent = 'Riprendi'; } else { recorder.resume(); el.textContent = 'Pausa'; }
};
ACT.recStop = async (el) => {
  const draft = recorder.draft;
  const { blob, duration } = await recorder.stop();
  recorder = null;
  try {
    await A.addRecording(el.dataset.id, blob, { source: 'recorded', duration });
    await draft.drop();
    toast('Registrazione salvata');
  } catch (e) {
    download(blob, `registrazione-non-salvata-${Date.now()}.${blob.type.includes('mp4') ? 'm4a' : 'webm'}`);
    throw new Error(`Salvataggio non riuscito (${e.message}): il file è stato scaricato per non perderlo.`);
  }
  await rerender();
};
ACT.importAudio = async (el) => {
  const ok = []; const failed = [];
  for (const file of el.files) {
    try {
      const dur = await audioDuration(file);
      await A.addRecording(el.dataset.id, file, { original_name: file.name, source: 'imported', duration: dur });
      ok.push(file.name);
    } catch (e) { failed.push(`${file.name}: ${e.message}`); }
  }
  el.value = '';
  await rerender();
  // Errors stay on screen (a toast disappears before they can be read).
  const box = document.getElementById('importres');
  if (box) box.innerHTML = `${ok.length ? `<p>Importati ${ok.length}: originali conservati con impronta SHA-256.</p>` : ''}${failed.map((f) => `<p class="warnbox">Non importato → ${esc(f)}</p>`).join('')}`;
  toast(failed.length ? 'Importazione non riuscita: vedi il messaggio sotto' : 'Audio importato', 5000);
};
function audioDuration(file) {
  return new Promise((resolve) => {
    const a = new Audio(); const u = URL.createObjectURL(file);
    const done = (v) => { URL.revokeObjectURL(u); resolve(Number.isFinite(v) ? v : null); };
    a.preload = 'metadata'; a.onloadedmetadata = () => done(a.duration); a.onerror = () => done(null); a.src = u;
    setTimeout(() => done(null), 5000);
  });
}
ACT.verify = async (el) => toast((await A.verifyRecording(el.dataset.id)) ? 'Integro: identico all\'originale' : 'ATTENZIONE: il file non corrisponde all\'impronta originale', 6000);
ACT.dlRec = async (el) => { const r = await A.mustGet('recordings', el.dataset.id); download(await store.getBlob(r.id), r.filename); };
ACT.play = (el) => playAt(el.dataset.rec, el.dataset.t);
ACT.loadTranscriptFile = async (el) => { const f = el.files[0]; if (f) { document.getElementById('ttext').value = await f.text(); document.getElementById('ttext').dataset.name = f.name; } };
FORM.addTranscript = async (f, d) => {
  const name = document.getElementById('ttext').dataset.name || '';
  const { format, segments } = parseTranscript(d.text, name);
  if (!segments.length) throw new Error('Testo vuoto');
  await A.addTranscript(f.dataset.id, { segments, recording_id: d.recording_id || null, source: d.text && name ? `imported:${format}` : `manual:${format}` });
  toast(`Trascrizione salvata: ${segments.length} segmenti`); await rerender();
};
let asr = null; let asrError = '';
// A crash (iOS reloading the page for lack of memory) leaves no error: remember the stage so the next visit can say where it stopped.
const ASR_KEY = 'kp.asrRun';
const asrLast = (() => { try { const v = JSON.parse(localStorage.getItem(ASR_KEY)); localStorage.removeItem(ASR_KEY); return v; } catch { return null; } })();
if (asrLast?.stage) asrError = `L'ultimo tentativo si è fermato senza errore durante «${asrLast.stage}» (modello ${asrLast.model}): di solito è la memoria dell'iPad. Prova il modello «Veloce (tiny)».`;
// The engine cannot be aborted mid-run: «Interrompi» restarts the page (finished transcripts are already saved).
ACT.asrStop = () => { try { localStorage.removeItem(ASR_KEY); } catch { /* optional */ } location.reload(); };
ACT.reloadApp = () => location.reload();
ACT.asrRun = async (el) => {
  const sid = el.dataset.id; const stat = document.getElementById('asrstat'); const say = (t) => { stat.textContent = t; };
  const model = document.getElementById('asrmodel').value; settings.asrModel = model; saveSettings(); asrError = '';
  const mark = (stage) => { try { localStorage.setItem(ASR_KEY, JSON.stringify({ stage, model, at: Date.now() })); } catch { /* optional */ } };
  const snap = await A.snapshot();
  const todo = snap.recordings.filter((r) => r.session_id === sid && !r.audio_missing && !snap.transcripts.some((t) => t.recording_id === r.id));
  if (!todo.length) return say('Niente da trascrivere.');
  let wake = null; try { wake = await navigator.wakeLock?.request('screen'); } catch { /* optional */ }
  el.disabled = true; document.getElementById('asrstop').hidden = false;
  let curFile = '';
  asr = new LocalAsr((t, stage) => { say(t); if (stage) mark(curFile ? `${curFile}: ${stage}` : stage); });
  const started = Date.now(); let done = 0; let failed = false; const skipped = [];
  try {
    mark('avvio');
    await asr.load(model);
    for (const r of todo) {
      curFile = r.filename;
      const label = `${done + 1}/${todo.length}`;
      mark(`${curFile}: avvio`);
      if (r.duration != null && r.duration < 0.5) { skipped.push(`${r.filename} (durata ${r.duration.toFixed(1)} s)`); continue; }
      let segments;
      try { segments = await asr.transcribe(await store.getBlob(r.id), (f) => say(`Trascrivo ${label} (${r.filename}): ${Math.round(f * 100)}%`)); } catch (e) { if (!e.skip) throw e; skipped.push(`${r.filename} (${e.message})`); continue; }
      if (!segments.length) { say(`${r.filename}: nessun parlato riconosciuto.`); continue; }
      await A.addTranscript(sid, { segments, recording_id: r.id, source: `local:whisper.cpp-${model}` });
      done++;
    }
    toast(`Trascrizione completata: ${done} registrazioni in ${Math.round((Date.now() - started) / 1000)} s. Rileggi i testi.`, 8000);
  } catch (e) {
    failed = true;
    asrError = e.code === 'NOISO' ? `${e.message}.` : `Trascrizione non riuscita: ${e.message}. Se è la prima volta controlla la connessione; altrimenti prova il modello «Veloce (tiny)».`;
    say(asrError);
  } finally { try { localStorage.removeItem(ASR_KEY); } catch { /* optional */ } wake?.release?.(); asr?.stop(); asr = null; }
  if (skipped.length) { asrError = `${failed ? `${asrError} ` : ''}Saltate (da riascoltare o cancellare): ${skipped.join('; ')}.`; }
  // On failure keep the page as it is: a re-render would wipe the message and jump to the top.
  if (failed) { el.disabled = false; document.getElementById('asrstop').hidden = true; return; }
  await rerender();
};
ACT.transcribeApi = async (el) => {
  const r = await A.mustGet('recordings', el.dataset.id);
  toast('Trascrizione in corso (può richiedere minuti)…', 60000);
  const { segments, model } = await transcribeWithOpenAI({ apiKey: settings.openaiKey, blob: await store.getBlob(r.id), filename: r.filename, model: settings.transcribeModel || DEFAULT_TRANSCRIBE_MODEL });
  await A.addTranscript(r.session_id, { segments, recording_id: r.id, source: `api:${model}` });
  toast('Trascrizione completata: rivedila'); await rerender();
};
ACT.editSeg = async (el) => {
  const box = document.getElementById(`seg-${el.dataset.t}-${el.dataset.s}`);
  const cur = box.querySelector('.txt').textContent;
  box.querySelector('.txt').outerHTML = `<textarea class="txt-edit">${esc(cur)}</textarea>`;
  el.outerHTML = `<button data-act="saveSeg" data-t="${esc(el.dataset.t)}" data-s="${esc(el.dataset.s)}" class="primary">Salva correzione</button>`;
};
ACT.saveSeg = async (el) => {
  const box = document.getElementById(`seg-${el.dataset.t}-${el.dataset.s}`);
  await A.editSegment(el.dataset.t, el.dataset.s, { text: box.querySelector('.txt-edit').value.trim() });
  toast('Correzione salvata (l\'originale resta nella storia)'); await rerender();
};
async function exCtx(tid) {
  const t = await A.mustGet('transcripts', tid);
  return { t, person: await A.mustGet('persons', t.person_id), session: await A.mustGet('sessions', t.session_id) };
}
ACT.exPrompt = async (el) => {
  const { t, person: p, session: s } = await exCtx(el.dataset.id);
  await A.requireConsent(p.id, 'ai_processing');
  const text = buildExtractionPrompt({ person: p, session: s, segments: t.segments });
  const pre = document.getElementById(`exprompt-${t.id}`); pre.hidden = false; pre.textContent = text;
  await copy(text);
};
ACT.cleanPrompt = async (el) => {
  const s = await A.mustGet('sessions', el.dataset.id);
  const p = await A.mustGet('persons', s.person_id);
  await A.requireConsent(p.id, 'ai_processing');
  const snap = await A.snapshot();
  const recs = snap.recordings.filter((r) => r.session_id === s.id);
  const allTrs = snap.transcripts.filter((t) => t.session_id === s.id);
  const waiting = new Set(uncorrectedRecordings({ recs, trs: allTrs, cleanups: s.cleanups || [] }).map((r) => r.id));
  // Manual transcripts (no recording) are only sent while the session has no correction yet.
  const trs = allTrs.map((t) => ({ t, rec: recs.find((r) => r.id === t.recording_id) }))
    .filter(({ rec }) => (rec ? waiting.has(rec.id) : !(s.cleanups || []).length)).sort((x, y) => (x.rec?.part || 0) - (y.rec?.part || 0))
    .map(({ t, rec }, i) => ({ label: rec ? `R${rec.part}` : `T${i + 1}`, segments: t.segments }));
  if (!trs.length) throw new Error('Nessuna risposta da correggere: tutte già corrette o escluse come prove');
  // iOS refuses clipboard writes after awaits (the tap is no longer "fresh"): show the text and copy with a second, synchronous tap.
  const box = document.getElementById('cleanbox'); box.hidden = false;
  box.innerHTML = '<p class="small">Testo pronto. Tocca «Copia»; se non basta, apri «Vedi il testo», tieni premuto nel riquadro → Seleziona tutto → Copia.</p><p><button class="primary big" data-act="cleanCopy">Copia il testo</button></p><details><summary class="small">Vedi il testo che verrà incollato</summary><textarea id="cleantext" readonly style="min-height:160px"></textarea></details>';
  document.getElementById('cleantext').value = buildCleanupPrompt({ person: p, session: s, transcripts: trs, corrections: collectKnownNames(snap.sessions.filter((x) => x.person_id === p.id)) });
};
// Runs synchronously inside the tap (iOS). The textarea sits in a closed <details>: open it first, otherwise
// select() selects nothing and execCommand still reports success (false "Copiato", empty paste).
function copyFromBox(id) {
  const ta = document.getElementById(id); const d = ta.closest('details'); if (d) d.open = true;
  const done = () => toast('Copiato. Ora aprilo nell\'assistente e incolla.');
  const legacy = () => {
    ta.focus(); ta.select(); ta.setSelectionRange(0, ta.value.length);
    let ok = false; try { ok = document.execCommand('copy'); } catch { /* fall through */ }
    if (ok && document.activeElement === ta) done(); else toast('Copia non riuscita: tieni premuto nel riquadro → Seleziona tutto → Copia.', 6000);
  };
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(ta.value).then(done, legacy); else legacy();
}
ACT.cleanCopy = () => copyFromBox('cleantext');
ACT.clImport = async (el) => {
  const s0 = await A.mustGet('sessions', el.dataset.id); const snap0 = await A.snapshot();
  // The answers this paste corrects = the ones still waiting (same rule as the prompt); none = a whole-session version.
  const ids = uncorrectedRecordings({ recs: snap0.recordings.filter((r) => r.session_id === s0.id), trs: snap0.transcripts.filter((t) => t.session_id === s0.id), cleanups: s0.cleanups || [] }).map((r) => r.id);
  const v = await A.addCleanup(el.dataset.id, document.getElementById('cleanans').value, { recording_ids: ids.length ? ids : null });
  toast(`Testo corretto importato: ${v.doubts.length} dubbi, ${v.names.length} nomi da verificare.`, 6000);
  await rerender();
};
ACT.exImport = async (el) => {
  const res = await A.importExtraction(el.dataset.id, document.getElementById(`exans-${el.dataset.id}`).value);
  toast(`${res.imported.length} elementi importati, ${res.rejected.length} scartati${res.rejected.length ? ` (es. ${res.rejected[0].reason})` : ''}. Ora rivedili.`, 8000);
};
ACT.exrShow = (el) => { document.getElementById('exrform').hidden = false; el.disabled = true; };
ACT.exrPrompt = async (el) => {
  const s = await A.mustGet('sessions', el.dataset.id); const p = await A.mustGet('persons', s.person_id);
  await A.requireConsent(p.id, 'ai_processing');
  const v = s.cleanups.find((c) => c.id === el.dataset.c);
  const text = buildReviewedExtractionPrompt({ person: p, session: s, reviewedText: reviewedSessionText(s.cleanups).text });
  const box = document.getElementById('exrbox'); box.hidden = false;
  box.innerHTML = '<p class="small">Testo pronto. Tocca «Copia»; se non basta, apri «Vedi il testo», tieni premuto nel riquadro → Seleziona tutto → Copia.</p><p><button class="primary big" data-act="exrCopy">Copia il testo</button></p><details><summary class="small">Vedi il testo che verrà incollato</summary><textarea id="exrtext" readonly style="min-height:160px"></textarea></details>';
  document.getElementById('exrtext').value = text;
};
ACT.exrCopy = () => copyFromBox('exrtext');
ACT.exrImport = async (el) => {
  const res = await A.importExtractionReviewed(el.dataset.id, el.dataset.c, document.getElementById('exrans').value);
  toast(`${res.imported.length} elementi importati, ${res.rejected.length} scartati${res.rejected.length ? ` (es. ${res.rejected[0].reason})` : ''}. Ora rivedili.`, 8000);
  location.hash = `session/${el.dataset.id}/after/knowledge`;
};
ACT.exApi = async (el) => {
  const { t, person: p, session: s } = await exCtx(el.dataset.id);
  await A.requireConsent(p.id, 'ai_processing');
  toast('Estrazione in corso…', 60000);
  const { answer, model } = await extractWithClaude({ apiKey: settings.anthropicKey, model: settings.claudeModel, person: p, session: s, segments: t.segments });
  const res = await A.importExtraction(t.id, answer, { model });
  toast(`${res.imported.length} elementi importati, ${res.rejected.length} scartati. Ora rivedili.`, 8000);
};
FORM.manualKnowledge = async (f, d) => {
  const s = await A.mustGet('sessions', f.dataset.id);
  await A.addKnowledge(d.transcript_id || null, { ...d, segment_ids: list(d.segment_ids), people: list(d.people), places: list(d.places) }, { nature: d.nature, person_id: s.person_id, session_id: s.id });
  toast('Elemento aggiunto'); await rerender();
};

// ---------- knowledge review ----------
let kFilter = { review: 'unreviewed' };
async function knowledge(personId) {
  if (personId) kFilter.person_id = personId;
  const snap = await A.snapshot();
  const persons = Object.fromEntries(snap.persons.map((p) => [p.id, p]));
  const ses = Object.fromEntries(snap.sessions.map((s) => [s.id, s]));
  const trs = Object.fromEntries(snap.transcripts.map((t) => [t.id, t]));
  const items = snap.knowledge.filter((k) => (!kFilter.person_id || k.person_id === kFilter.person_id) && (!kFilter.review || k.review.status === kFilter.review) && (!kFilter.type || k.type === kFilter.type))
    .sort((a, b) => String(ses[a.session_id]?.date).localeCompare(String(ses[b.session_id]?.date)) || (a.time_start ?? 0) - (b.time_start ?? 0));
  app.innerHTML = `
  <h1>Revisione della conoscenza</h1>
  <p class="muted">Si controlla solo che il riassunto sia <b>fedele a ciò che è stato detto</b>, non se ciò che è stato detto sia vero: ricordi, opinioni e confusioni restano come il narratore li ha raccontati. La citazione letterale non cambia mai.</p>
  <p><button data-act="confirmAll">Fedele a tutti (con citazione verificata)</button></p>
  <div class="card grid">
    <div><label for="kp">Persona</label><select id="kp" data-change="kfilter" data-k="person_id"><option value="">Tutte</option>${opt(Object.fromEntries(snap.persons.map((p) => [p.id, p.name])), kFilter.person_id)}</select></div>
    <div><label for="kr">Stato</label><select id="kr" data-change="kfilter" data-k="review"><option value="">Tutti</option>${opt(REVIEW_STATES, kFilter.review)}</select></div>
    <div><label for="kt">Tipo</label><select id="kt" data-change="kfilter" data-k="type"><option value="">Tutti</option>${opt(KNOWLEDGE_TYPES, kFilter.type)}</select></div>
  </div>
  <p class="muted small">${items.length} elementi</p>
  ${items.map((k) => kCard(k, persons, ses, trs)).join('') || '<p class="muted">Niente da mostrare con questi filtri.</p>'}`;
}
function kCard(k, persons, ses, trs) {
  const s = ses[k.session_id]; const t = trs[k.transcript_id];
  const segs = t ? t.segments.filter((x) => k.segment_ids.includes(x.id)) : [];
  const reviewed = ['confirmed', 'corrected'].includes(k.review.status);
  return `<div class="card" id="k-${esc(k.id)}">
    <div class="row" style="justify-content:space-between"><span class="badge">${esc(KNOWLEDGE_TYPES[k.type])}</span><span class="row">${badgeNature(k.nature)}${badgeReview(k.review.status)}</span></div>
    <h3>${esc(k.title)}</h3>
    ${k.quote ? `<blockquote>«${esc(k.quote)}»</blockquote><p class="small muted">Parole del narratore (letterali)</p>` : '<p class="small b-bad">Nessuna citazione letterale verificata: confronta con la trascrizione.</p>'}
    <p>${esc(k.statement)}</p>
    ${['opinion', 'belief', 'hypothesis'].includes(k.type) ? '<p class="small muted">Punto di vista del narratore, non un fatto.</p>' : ''}
    <p class="small"><b>Il riassunto è fedele a ciò che ha detto?</b></p>
    ${k.unverified_quote ? `<p class="small b-bad">Citazione proposta dall'AI non trovata nella trascrizione (scartata): «${esc(k.unverified_quote)}»</p>` : ''}
    <p class="small muted">${esc(persons[k.person_id]?.name)} · sessione ${s?.number ?? '?'} del ${esc(s?.date)}${k.time_start != null ? ` · ${fmtTime(k.time_start)}–${fmtTime(k.time_end)}` : ''}${k.people.length ? ` · persone: ${esc(k.people.join(', '))}` : ''}${k.places.length ? ` · luoghi: ${esc(k.places.join(', '))}` : ''}${k.period ? ` · periodo: ${esc(k.period)}` : ''}${k.origin?.model ? ` · ${esc(k.origin.model)}` : ''}</p>
    ${segs.length ? `<details><summary class="small">Fonte nella trascrizione (${esc(k.segment_ids.join(', '))})</summary>${segs.map((x) => `<p class="small"><span class="muted">${esc(x.id)} ${x.start != null ? fmtTime(x.start) : ''} ${esc(x.speaker)}</span> ${esc(x.text)}</p>`).join('')}</details>` : ''}
    ${k.review.note ? `<p class="small">Nota di revisione: ${esc(k.review.note)}</p>` : ''}
    ${k.versions.length ? `<details><summary class="small">Versioni precedenti (${k.versions.length})</summary>${k.versions.map((v) => `<p class="small">${new Date(v.at).toLocaleString('it')} · ${esc(v.by)}: ${esc(JSON.stringify(v.before))}</p>`).join('')}</details>` : ''}
    <div class="row">
      ${k.recording_id && k.time_start != null ? `<button data-act="play" data-rec="${esc(k.recording_id)}" data-t="${k.time_start}">▶ Ascolta</button>` : ''}
      <button class="primary" data-act="review" data-id="${esc(k.id)}" data-s="confirmed">Fedele</button>
      <button data-act="correctForm" data-id="${esc(k.id)}">Correggi il riassunto</button>
      <button data-act="contest" data-id="${esc(k.id)}">Qualcuno non è d\'accordo</button>
      <button class="danger" data-act="review" data-id="${esc(k.id)}" data-s="rejected">Non l\'ha detto</button>
      <select aria-label="Visibilità" data-change="visibility" data-id="${esc(k.id)}" ${reviewed ? '' : 'disabled title="Prima conferma o correggi"'}>${opt(Object.fromEntries(VISIBILITY.map((v) => [v, `Visibile: ${VISIBILITY_LABELS[v]}`])), k.visibility)}</select>
    </div>
    <div class="cform"></div>
  </div>`;
}
ACT.kfilter = async (el) => { kFilter[el.dataset.k] = el.value || undefined; if (!el.value) delete kFilter[el.dataset.k]; await knowledge(); };
ACT.review = async (el) => { await A.reviewKnowledge(el.dataset.id, { status: el.dataset.s }); toast(REVIEW_STATES[el.dataset.s]); await knowledge(); };
// Bulk «faithful»: only unreviewed items whose literal quote was verified against the transcript; each logged separately.
ACT.confirmAll = async () => {
  const todo = (await A.snapshot()).knowledge.filter((k) => k.review.status === 'unreviewed' && k.quote && (!kFilter.person_id || k.person_id === kFilter.person_id));
  for (const k of todo) await A.reviewKnowledge(k.id, { status: 'confirmed' });
  toast(`${todo.length} elementi confermati`); await knowledge();
};
ACT.contest = async (el) => {
  const box = el.closest('.card').querySelector('.cform');
  box.innerHTML = `<form data-form="contest" data-id="${esc(el.dataset.id)}">${field('note', 'Chi contesta e perché (es. «il narratore, nella sessione 4, dice che era il 1952»)', '', 'text', 'required')}<p><button class="primary">Segna come contestato</button></p></form>`;
};
FORM.contest = async (f, d) => { await A.reviewKnowledge(f.dataset.id, { status: 'contested', note: d.note }); await knowledge(); };
ACT.correctForm = async (el) => {
  const k = await A.mustGet('knowledge', el.dataset.id);
  el.closest('.card').querySelector('.cform').innerHTML = `<form data-form="correct" data-id="${esc(k.id)}">
    <label for="c-type">Tipo</label><select id="c-type" name="type">${opt(KNOWLEDGE_TYPES, k.type)}</select>
    ${field('title', 'Titolo', k.title)}${area('statement', 'Contenuto', k.statement)}
    <div class="grid">${field('people', 'Persone', k.people.join(', '))}${field('places', 'Luoghi', k.places.join(', '))}${field('period', 'Periodo', k.period)}${field('tags', 'Parole chiave', k.tags.join(', '))}</div>
    ${field('note', 'Motivo della correzione')}<p><button class="primary">Salva correzione</button></p></form>`;
};
FORM.correct = async (f, d) => {
  const k = await A.mustGet('knowledge', f.dataset.id);
  const next = { type: d.type, title: d.title, statement: d.statement, people: list(d.people), places: list(d.places), period: d.period, tags: list(d.tags).map((x) => x.toLowerCase()) };
  const changes = Object.fromEntries(Object.entries(next).filter(([key, v]) => JSON.stringify(v) !== JSON.stringify(k[key])));
  if (!Object.keys(changes).length) return toast('Nessuna modifica');
  await A.reviewKnowledge(k.id, { status: 'corrected', changes, note: d.note });
  toast('Correzione salvata, versione precedente conservata'); await knowledge();
};
ACT.visibility = async (el) => { await A.setVisibility(el.dataset.id, el.value); toast(`Visibilità: ${VISIBILITY_LABELS[el.value]}`); };

// ---------- search ----------
let sState = { q: '', f: {} };
async function searchView() {
  const snap = await A.snapshot();
  app.innerHTML = `
  <h1>Cerca nelle testimonianze</h1>
  <form class="card" data-form="search">
    ${field('q', 'Parole', sState.q, 'search', 'id="sq" placeholder="es. vino vendemmia, guerra, Torino"')}
    <div class="grid">
      <div><label for="sp">Narratore</label><select id="sp" name="person_id"><option value="">Tutti</option>${opt(Object.fromEntries(snap.persons.map((p) => [p.id, p.name])), sState.f.person_id)}</select></div>
      <div><label for="st">Tipo</label><select id="st" name="type"><option value="">Tutti</option>${opt(KNOWLEDGE_TYPES, sState.f.type)}</select></div>
      ${field('place', 'Luogo', sState.f.place)}${field('who', 'Persona nominata', sState.f.who)}${field('period', 'Periodo', sState.f.period)}
      <div><label for="so">Dove cercare</label><select id="so" name="only">${opt({ '': 'Conoscenza e trascrizioni', knowledge: 'Solo conoscenza', transcript: 'Solo trascrizioni' }, sState.f.only || '')}</select></div>
    </div>
    <p><button class="primary">Cerca</button></p>
  </form>
  <div id="results"></div>`;
  if (sState.q || Object.values(sState.f).some(Boolean)) await renderResults();
}
FORM.search = async (f, d) => { const { q, ...rest } = d; sState = { q, f: Object.fromEntries(Object.entries(rest).filter(([, v]) => v)) }; await renderResults(); };
async function renderResults() {
  const res = await A.search(sState.q, sState.f);
  const groups = Object.values(byPerson(res));
  document.getElementById('results').innerHTML = `<p class="muted">${res.length} risultati${groups.length > 1 ? ` da ${groups.length} narratori (le testimonianze restano separate per persona)` : ''}</p>` + groups.map((g) => `<h2>${esc(g.person?.name || '?')}</h2>${g.results.slice(0, 100).map((r) => r.kind === 'knowledge'
    ? `<div class="card"><div class="row">${`<span class="badge">${esc(KNOWLEDGE_TYPES[r.item.type])}</span>`}${badgeNature(r.item.nature)}${badgeReview(r.item.review.status)}</div><h3>${esc(r.item.title)}</h3><p>${esc(r.item.statement)}</p><p class="small muted">sessione ${r.session?.number ?? '?'} del ${esc(r.session?.date)}${r.item.time_start != null ? ` · ${fmtTime(r.item.time_start)}` : ''}</p>${r.item.recording_id && r.item.time_start != null ? `<button data-act="play" data-rec="${esc(r.item.recording_id)}" data-t="${r.item.time_start}">▶ Ascolta</button>` : ''}</div>`
    : `<div class="card"><p class="small muted">Trascrizione · sessione ${r.session?.number ?? '?'} del ${esc(r.session?.date)} · ${esc(r.item.id)} ${r.item.start != null ? fmtTime(r.item.start) : ''}</p><p>${esc(r.item.text)}</p>${r.transcript.recording_id && r.item.start != null ? `<button data-act="play" data-rec="${esc(r.transcript.recording_id)}" data-t="${r.item.start}">▶ Ascolta</button>` : ''}</div>`).join('')}`).join('');
}

// ---------- archive ----------
async function archiveView() {
  const snap = await A.snapshot();
  let est = '';
  try { const e = await navigator.storage?.estimate?.(); if (e) est = `Spazio usato: ${kb(e.usage)} su ${kb(e.quota)} disponibili.`; } catch { /* unsupported */ }
  let persisted = false;
  try { persisted = await navigator.storage?.persisted?.(); } catch { /* unsupported */ }
  app.innerHTML = `
  <h1>Archivio</h1>
  <div class="card notice"><p><b>I dati sono solo in questo browser, su questo dispositivo.</b> Esporta dopo ogni sessione e salva il file in due posti diversi (es. iCloud Drive e una chiavetta o un familiare). ${esc(est)}</p>
  <p class="small">Protezione dalla cancellazione automatica: ${persisted ? 'attiva' : `non attiva <button data-act="persist">Richiedi</button> (su iPad: aggiungi l'app alla schermata Home)`}</p></div>

  <form class="card" data-form="export">
    <h2>Esporta</h2>
    <label for="aud">Per chi</label><select id="aud" name="audience">${opt({ private: 'Copia di sicurezza completa (tutto, solo per il custode)', family: 'Condivisione con la famiglia', organization: 'Condivisione con un\'organizzazione', public: 'Pubblicazione' })}</select>
    <p class="small muted">Le condivisioni includono solo persone con il consenso corrispondente, elementi rivisti e marcati visibili a quel livello, audio e trascrizioni solo delle sessioni condivise.</p>
    ${check('audio', 'Includi gli audio originali', true)}
    ${field('pass', 'Passphrase per cifrare (facoltativa, almeno 8 caratteri: senza di essa il file non si apre, non c\'è recupero)', '', 'password', 'autocomplete="new-password"')}
    <p><button class="primary">Esporta</button></p>
    <div id="shareBox" hidden><p class="small">Salva una copia anche nel tuo cloud (iCloud Drive, Google Drive, File): <button type="button" data-act="shareExport">Salva nel cloud…</button></p></div>
  </form>

  <form class="card" data-form="import">
    <h2>Importa</h2>
    <p class="small muted">Aggiunge ciò che manca, non sovrascrive nulla, verifica tutte le impronte.</p>
    <input type="file" name="file" accept=".zip,.kpa,application/zip" required>
    ${field('pass', 'Passphrase (se cifrato)', '', 'password')}
    <p><button class="primary">Importa</button></p>
  </form>

  <div class="card"><h2>Integrità</h2><p>${snap.recordings.length} registrazioni.</p><button data-act="verifyAll">Verifica tutte le registrazioni</button><div id="vres"></div></div>

  <div class="card"><h2>Registro delle operazioni</h2>
  <details><summary>Ultime 100 operazioni</summary>${snap.audit.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 100).map((x) => `<p class="small">${new Date(x.at).toLocaleString('it')} · ${esc(x.actor)} · ${esc(x.action)}</p>`).join('')}</details></div>

  <p class="small muted">Per cancellare una persona apri la sua scheda → «Azioni delicate».</p>`;
}
ACT.persist = async () => { toast((await IDBStore.persist()) ? 'Protezione attiva' : 'Il browser non l\'ha concessa'); await rerender(); };
let lastExport = null;
// E1 (decision 0002): free backup to the user's own cloud through the system share sheet.
ACT.shareExport = async () => {
  try { await navigator.share({ files: [lastExport], title: lastExport.name }); toast('Copia inviata'); } catch (e) { if (e.name !== 'AbortError') throw e; }
};
FORM.export = async (f, d) => {
  toast('Preparazione archivio…', 30000);
  let blob = await A.exportArchive({ audience: d.audience, includeAudio: !!d.audio });
  const date = new Date().toLocaleDateString('sv');
  let name = `archivio_${d.audience}_${date}.zip`;
  if (d.pass) { blob = new Blob([await encryptBytes(new Uint8Array(await blob.arrayBuffer()), d.pass)], { type: 'application/octet-stream' }); name = name.replace(/\.zip$/, '.kpa'); }
  download(blob, name);
  lastExport = new File([blob], name, { type: blob.type });
  if (navigator.canShare?.({ files: [lastExport] })) document.getElementById('shareBox').hidden = false;
  if (d.audience === 'private') localStorage.setItem('kp.lastExport', String(Date.now()));
  toast(`Esportato ${name} (${kb(blob.size)}). Salvalo in due posti.`, 8000);
};
FORM.import = async (f, d) => {
  let bytes = new Uint8Array(await d.file.arrayBuffer());
  if (isEncrypted(bytes)) bytes = await decryptBytes(bytes, d.pass);
  const rep = await A.importArchive(bytes);
  toast(`Importato: ${Object.entries(rep.added).filter(([, n]) => n).map(([k, n]) => `${n} ${k}`).join(', ') || 'nulla di nuovo'}${rep.conflicts.length ? ` · ${rep.conflicts.length} conflitti lasciati invariati` : ''}`, 8000);
  await rerender();
};
ACT.verifyAll = async () => {
  const recs = (await A.snapshot()).recordings;
  const bad = [];
  for (const r of recs) if (!r.audio_missing && !(await A.verifyRecording(r.id))) bad.push(r.filename);
  document.getElementById('vres').innerHTML = bad.length ? `<p class="b-bad">Non corrispondono: ${bad.map(esc).join(', ')}</p>` : `<p class="b-ok">Tutte integre (${recs.length}).</p>`;
};
FORM.deletePerson = async (f, d) => {
  if (!f.querySelector('.dp-chk')?.checked) return toast('Spunta la casella dopo aver fatto il backup'); const c = await A.deletePerson(d.id, { confirmName: d.confirm }); toast(`Cancellati: ${Object.entries(c).map(([k, n]) => `${n} ${k}`).join(', ')}`); location.hash = 'home'; };

// ---------- settings ----------
async function settingsView() {
  app.innerHTML = `
  <h1>Impostazioni</h1>
  <div class="card"><h2>Suggerimenti guida</h2><p class="small muted">Le strisce in basso che spiegano cosa fare. Se le hai spente o chiuse, qui le riattivi.</p><button data-act="tipsReset">Riattiva i suggerimenti</button></div>
  <form class="card" data-form="settings">
    ${field('actor', 'Il tuo nome (compare nel registro e nelle revisioni)', settings.actor)}
    <h2>Servizi AI facoltativi</h2>
    <p class="small muted">Non servono: estrazione e domande funzionano copiando la richiesta nell'app Claude. Le chiavi restano solo in questo browser e i dati vengono inviati al fornitore solo quando premi il pulsante, e solo con il consenso «strumenti AI» della persona.</p>
    ${field('anthropicKey', 'Chiave API Anthropic (estrazione e domande)', settings.anthropicKey, 'password', 'autocomplete="off"')}
    ${field('claudeModel', 'Modello Claude', settings.claudeModel || DEFAULT_CLAUDE_MODEL)}
    ${field('openaiKey', 'Chiave API OpenAI (trascrizione)', settings.openaiKey, 'password', 'autocomplete="off"')}
    <label for="f-tm">Modello di trascrizione</label><select id="f-tm" name="transcribeModel">${opt({ 'gpt-4o-mini-transcribe': 'gpt-4o-mini-transcribe (economico)', 'gpt-4o-transcribe': 'gpt-4o-transcribe', 'whisper-1': 'whisper-1 (con tempi per segmento)' }, settings.transcribeModel || DEFAULT_TRANSCRIBE_MODEL)}</select>
    <p><button class="primary">Salva</button> <button type="button" data-act="clearKeys">Cancella chiavi</button></p>
  </form>`;
}
FORM.settings = async (f, d) => { Object.assign(settings, d); saveSettings(); A.actor = d.actor || 'intervistatore'; toast('Impostazioni salvate'); };
ACT.clearKeys = async () => { delete settings.anthropicKey; delete settings.openaiKey; saveSettings(); toast('Chiavi cancellate'); await rerender(); };

// ---------- guide ----------
async function guide() {
  const chip = (t) => `<span class="badge" style="font-size:.9em">${esc(t)}</span>`;
  const step = (n, title, where, body, extra = '') => `<div class="q"><h3>${n}. ${title}</h3><p class="small muted">Dove: ${where}</p><p>${body}</p>${extra}</div>`;
  app.innerHTML = `
  <h1>Guida</h1>
  <p class="row"><button data-act="guideGo" data-to="guide-path">Come si usa l'app (9 passi)</button><button data-act="guideGo" data-to="guide-rules">Come condurre l'intervista (8 regole)</button></p>
  <div class="card" id="guide-path"><h2>Come si usa l'app, passo per passo</h2>
    <p class="small muted">Segui l'ordine. La pagina della sessione ha in cima «<b>Cosa fare ora</b>» con un solo pulsante, e due modalità: <b>Intervista</b> (una domanda per volta, a una mano, anche da telefono) e <b>Dopo l'intervista</b> (elenco numerato: trascrivi, correggi, rivedi, estrai, libro). «Vista completa» mostra tutto in una pagina. In basso compaiono suggerimenti brevi («Ho capito»); «Sono perso?» dice cosa fare e riapre il suggerimento. Dopo ogni risposta registrata compaiono <b>Aggiungi</b> (un'altra registrazione, la prima resta), <b>Rifai</b> (nuova versione: la precedente diventa «prova», con «Annulla») e, sotto «Altro…», <b>Elimina</b>.</p>
    ${step(1, 'Crea la persona e il profilo', '<a href="#home">Persone</a> → Nuova persona → Profilo', 'Compila il profilo <b>prima</b> di registrare: luogo di nascita, luoghi, mestieri e soprattutto <b>«Nomi da riconoscere»</b> (familiari, animali, paesi, soprannomi). Servono a correggere i nomi che il motore sbaglia.', chip('Salva profilo'))}
    ${step(2, 'Registra i consensi', 'Persone → persona → «Registra il consenso» (schermata dedicata, interruttori grandi, «Salva e continua»)', 'Registrare, trascrivere, elaborazione AI, condivisione. Senza il consenso l\'app blocca il passo corrispondente.', chip('Salva consenso'))}
    ${step(3, 'Apri la sessione e rispondi alle domande', 'Sessione → «1 · Intervista» (o «Vista completa» → colonna «1. Intervista»)', 'Ogni domanda ha i pulsanti qui sotto. Sotto la domanda compaiono le sue risposte con l\'anteprima del testo.', `${chip('● Rispondi')} registra la risposta e la collega alla domanda<br>${chip('● Seconda versione')} rifà la risposta senza cancellare la prima<br>${chip('Fatta')} ${chip('Salta')} segnano la domanda; ${chip('Riapri')} annulla un tocco sbagliato`)}
    ${step(4, 'Registra o importa l\'audio', 'Sessione → «1 · Intervista» (registra) o «2 · Dopo l\'intervista» → Trascrivi (importa un file)', 'Meglio con cuffie o telefono a 15–20 cm: un microfono basso peggiora la trascrizione. Una conversazione libera, senza domande, o un file importato seguono lo stesso percorso. Le prove vanno segnate: restano fuori dal testo per l\'AI.', `${chip('● Registra')} ${chip('■ Ferma e salva')} ${chip('Importa file audio')}<br>${chip('Prova: non includere nel testo per l\'AI')} ${chip('Elimina registrazione…')} (3 passaggi, toglie audio e trascrizioni)`)}
    ${step(5, 'Trascrivi tutto', 'Sessione → «2 · Dopo l\'intervista» → 1. Trascrivi', 'Scegli il modello <b>small (consigliato)</b>, tieni lo schermo acceso e attendi: circa 1,6 volte la durata dell\'audio. Funziona sul dispositivo, gratis. Il risultato è una <b>bozza</b>: nomi e dialetto avranno errori.', `${chip('Trascrivi tutto (N)')} ${chip('Correggi')} su ogni frase se vuoi sistemarla a mano`)}
    ${step(6, 'Fai correggere il testo a un\'AI', 'Sessione → «2 · Dopo l\'intervista» → 2. Correggi con l\'AI', 'Premi «Copia tutto per l\'AI», poi «Copia». Apri ChatGPT, Gemini o Claude, incolla e invia: risponde con <b>un solo blocco di codice</b>. Copialo, torna qui e incollalo in «Testo corretto dall\'AI».', `${chip('Copia tutto per l\'AI')} → ${chip('Copia')} → (nell\'AI: incolla) → ${chip('Importa testo corretto')}`)}
    ${step(7, 'Rivedi dubbi e nomi', 'Sessione → «2 · Dopo l\'intervista» → 3. Rivedi dubbi e nomi (per ogni riga: «Sì, è…», «No, si dice…» e scrivi tu la parola giusta, oppure «Da chiedere al narratore»)', 'Per ogni riga scegli lo stato. Il testo corretto è una <i>interpretazione AI</i>: la trascrizione originale non cambia mai. Ogni nuovo incollo è una nuova versione.', `${chip('✓ Giusto')} ${chip('Correggi')} ${chip('Chiedi')} (da chiedere al narratore) · ${chip('Conferma tutti')}`)}
    ${step(8, 'Estrai la conoscenza e rivedila', 'Sessione → «2 · Dopo l\'intervista» → 4. Estrai la conoscenza, poi <a href="#knowledge">Revisione</a>', 'Copia la richiesta in Claude, incolla la risposta, poi controlla ogni elemento: fedele a ciò che ha detto, correggi, contesta, rifiuta.', `${chip('Prepara richiesta per Claude e copia')} → ${chip('Importa risposta')}`)}
    ${step(9, 'Libro e backup', 'Scheda della persona → Libro · <a href="#archive">Archivio</a>', 'Il Libro raccoglie gli elementi rivisti, da leggere e stampare. I dati sono solo in questo dispositivo: fai il backup spesso.', `${chip('Stampa / PDF')} ${chip('Esporta archivio')}`)}
  </div>
  <div class="card" id="guide-rules"><h2>Come condurre l'intervista (8 regole)</h2><ol>
    <li><b>Consenso prima di tutto.</b> Spiega cosa fai e perché; registra il sì a voce all'inizio. La persona può fermarsi, saltare o chiedere di non conservare qualcosa in ogni momento.</li>
    <li><b>Registra con Memo Vocali</b> (qualità «Senza perdita») e, se puoi, anche con questa app. Modalità aereo, telefono a 30–50 cm su un panno.</li>
    <li><b>Sessioni corte</b>: 30–45 minuti. Meglio tante piccole che una lunga.</li>
    <li><b>Domande aperte</b> («Mi racconti…», «Com'era…»), una alla volta, poi <b>silenzio</b>.</li>
    <li><b>Approfondisci</b> ciò che emerge: chi era? com'era? come si faceva, passo per passo? cosa ha imparato?</li>
    <li><b>Non correggere e non suggerire</b>: annota i dubbi e torna sull'argomento un'altra volta.</li>
    <li><b>Chiudi sempre</b> con: «C'è qualcosa che non le ho chiesto?» e «C'è qualcosa che preferisce non conservare?».</li>
    <li><b>Subito dopo</b>: rinomina il file, fai due copie, importalo qui, scrivi le note di sessione.</li>
  </ol></div>
  <div class="card"><h2>Kit completo</h2><p>Protocollo, banca domande, guida per la prima intervista, moduli di consenso e schede: <a href="${KIT_URL}">cartella kit del progetto</a>.</p></div>`;
}

// ---------- start ----------
if (persistent) IDBStore.persist();
window.__kpReady = true;
route();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  // A page opened before an update keeps running the old code: tell the person and offer one tap to reload.
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!had || document.getElementById('updbar')) return;
    const b = document.createElement('div'); b.id = 'updbar'; b.setAttribute('role', 'status');
    b.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:50;background:#1E3A2F;color:#fff;padding:12px 16px;text-align:center';
    b.innerHTML = 'Nuova versione disponibile. <button class="primary">Aggiorna ora</button>';
    b.querySelector('button').addEventListener('click', () => location.reload());
    document.body.appendChild(b);
  });
  navigator.serviceWorker.register('sw.js').then((r) => r.update()).catch(() => {});
  // Show which version is running (the cache name is the version): lets two people compare what they see.
  caches?.keys().then((ks) => { const v = ks.find((k) => k.startsWith('kp-')); const el = document.getElementById('ver'); if (v && el) el.textContent = ` · versione ${v.slice(3)}`; }).catch(() => {});
}
