// End-to-end test of the first-use-case workflow in real Chromium (fake microphone).
// Run: npm run test:e2e
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve } from '../../scripts/serve.mjs';
import { readZip } from '../../app/js/zip.js';

const PORT = 8765; const BASE = `http://localhost:${PORT}/`;
const server = await serve(PORT);
const dir = mkdtempSync(join(tmpdir(), 'kp-e2e-'));
const wav = join(dir, 'Nuova registrazione 3.wav');
const wav2 = join(dir, 'Prova da eliminare.wav');
execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2', wav]);
execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=660:duration=1', wav2]);

const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
const ctx = await browser.newContext({ acceptDownloads: true, permissions: ['microphone', 'clipboard-read', 'clipboard-write'] });
const page = await ctx.newPage();
await page.addInitScript(() => { if (!localStorage.getItem('kp.tips.test')) localStorage.setItem('kp.tips.off', '1'); }); // guide strips off, except in their own test
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const step = (s) => console.log('·', s);
const toast = () => page.locator('#toast').textContent();

try {
  await page.goto(BASE);
  step('service worker makes the app cross-origin isolated (needed by the local speech engine)');
  await page.waitForFunction(() => navigator.serviceWorker?.controller, null, { timeout: 15000 });
  await page.reload();
  assert.equal(await page.evaluate(() => self.crossOriginIsolated), true);
  step('create person');
  await page.fill('#f-name', 'Giuseppe Rossi');
  await page.fill('#f-birth_year', '1938');
  await page.fill('#f-birthplace', 'Cerreto');
  await page.click('form[data-form=newPerson] button');
  await page.waitForSelector('h1:has-text("Giuseppe Rossi")');

  step('no consent: session recording disabled');
  await page.click('[data-act=newSession]');
  await page.waitForSelector('h1:has-text("Sessione 1")');
  assert.equal(await page.locator('.nextbox').textContent().then((t) => t.includes('Manca il consenso a registrare')), true);
  await page.evaluate(() => { location.hash += '/all'; }); // full view
  await page.waitForSelector('[data-act=recStart]');
  assert.equal(await page.isDisabled('[data-act=recStart]'), true);
  await page.goBack(); await page.goBack();
  await page.waitForSelector('.statuslines');
  assert.match(await page.locator('.statuslines').textContent(), /Consenso: nessuno/);
  assert.equal(await page.locator('form').count(), 0); // slim page: no forms, only status, next step, sessions and links

  step('consent');
  await page.click('a.btn:has-text("Consenso")');
  await page.click('form[data-form=consentGo] summary:has-text("Video e condivisione")');
  for (const s of ['record_audio', 'transcribe', 'ai_processing', 'share_family']) await page.check(`form[data-form=consentGo] input[name=${s}]`);
  await page.click('form[data-form=consentGo] .actionbar button');
  await page.waitForSelector('.statuslines >> text=Registrare audio'); // back on the slim person page

  step('profile personalizes plan');
  await page.click('a.btn:has-text("Profilo")');
  await page.fill('form[data-form=profile] input[name=professions]', 'muratore');
  await page.fill('form[data-form=profile] input[name=skills]', 'fare il vino');
  await page.click('form[data-form=profile] button.primary');
  await page.waitForSelector('.statuslines');
  await page.click('a.btn:has-text("Piano e domande")');
  await page.waitForSelector('text=Mi spiega, passo per passo, come si fa fare il vino?', { state: 'attached' });
  assert.ok(await page.locator('text=Seconda guerra mondiale').count() > 0);

  step('session: questions and follow-ups');
  await page.click('p.small a:has-text("Giuseppe Rossi")'); // back from the plan screen to the person page
  await page.click('a.card[href^="#session/"]');
  await page.waitForSelector('h1:has-text("Sessione 1")');
  await page.evaluate(() => { location.hash += '/all'; });
  await page.waitForSelector('[data-act=recStart]');
  await page.locator('[data-act=ask][data-s=asked]').first().click();
  await page.waitForSelector('.q.done');
  assert.equal(await page.isVisible('#livenotes'), false); // dock collapsed: closing and notes live in the bottom bar
  await page.click('[data-act=dockToggle]');
  await page.fill('#livenotes', 'Mio zio Peppino lavorava a Torino. Prima si metteva il mosto nella botte.');
  await page.click('[data-act=followups]');
  await page.waitForSelector('#fups >> text=passo per passo');
  await page.locator('[data-act=keepFollowup]').first().click();
  await page.click('[data-act=dockToggle]'); // collapse the dock again

  step('record with microphone');
  await page.click('[data-act=recStart]');
  await page.waitForTimeout(2500);
  await page.click('[data-act=recStop]');
  await page.waitForSelector('text=registrato nell\'app');

  step('import audio file');
  await page.setInputFiles('#audiofile', wav);
  await page.waitForSelector('text=importato da «Nuova registrazione 3.wav»');
  await page.locator('[data-act=verify]').last().click();
  await page.waitForFunction(() => document.querySelector('#toast').textContent.includes('Integro'));
  assert.equal(await page.locator('audio').count(), 2);
  assert.match(await page.locator('[data-act=asrRun]').textContent(), /Trascrivi tutto \(2\)/); // local Whisper button (not clicked: needs CDN + model)

  step('answer one question with its own recording; re-render must not lose the stop button');
  const row = page.locator('.q.row:not(.done)').filter({ has: page.locator('[data-act=qRecStart]') }).first();
  const qid = await row.locator('[data-act=qRecStart]').getAttribute('data-q');
  await row.locator('[data-act=qRecStart]').click();
  await page.waitForSelector(`[data-act=qRecStop][data-q="${qid}"]`);
  await page.waitForTimeout(2000);
  await page.locator('[data-act=ask][data-s=skipped]').nth(1).click(); // forces a re-render mid-recording
  await page.waitForSelector(`[data-act=qRecStop][data-q="${qid}"]`);
  await page.click(`[data-act=qRecStop][data-q="${qid}"]`);
  await page.waitForSelector('text=risposta a «');
  await page.waitForSelector('text=Risposta salvata');
  await page.waitForSelector('text=Seconda versione'); // an answered question can be answered again, never overwritten
  assert.equal(await page.locator('audio').count(), 3);

  step('transcript');
  await page.selectOption('#f-rec', { index: 2 });
  await page.fill('#ttext', `[00:00:00] INT: Mi racconta dove è nato?
[00:00:01] NAR: Sono nato a Cerreto nel 1938, in una casa di pietra.
[00:00:01.5] NAR: L'uva era pronta quando il chicco si staccava da solo.`);
  await page.click('form[data-form=addTranscript] button.primary');
  await page.waitForSelector('text=3 segmenti');

  step('delete a transcript: three deliberate steps, audio stays');
  await page.selectOption('#f-rec', { index: 1 });
  await page.fill('#ttext', '[00:00:00] NAR: Prova da eliminare.');
  await page.click('form[data-form=addTranscript] button.primary');
  await page.waitForSelector('text=1 segmenti');
  const det = page.locator('details.q').filter({ hasText: '1 segmenti' });
  await det.locator('summary').click();
  await det.locator('[data-act=delTrStart]').click();
  assert.equal(await det.locator('.dt-go').isDisabled(), true);
  await det.locator('.dt-chk').check();
  assert.equal(await det.locator('.dt-go').isDisabled(), true); // still needs the word
  await det.locator('.dt-txt').fill('ELIMINA');
  await det.locator('.dt-go').click();
  await page.waitForSelector('text=audio è intatto');
  assert.equal(await page.locator('text=1 segmenti').count(), 0);
  assert.equal(await page.locator('audio').count(), 3);

  step('paste AI-corrected text: doubts and names are reviewed');
  assert.equal(await page.locator('.explain').count(), 1);
  assert.equal(await page.locator('a.aibtn').count(), 3);
  assert.match(await page.locator('a.aibtn').first().getAttribute('href'), /chatgpt\.com/);
  await page.click('[data-act=cleanPrompt]');
  await page.click('[data-act=cleanCopy]'); // box starts closed: the copy must really reach the clipboard
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  const ptxt = await page.inputValue('#cleantext');
  assert.equal(copied, ptxt);
  assert.match(ptxt, /valgono solo le regole/); assert.doesNotMatch(ptxt, /COMPITO UNICO/); assert.match(ptxt, /TESTO CORRETTO/);
  await page.fill('#cleanans', "```text\nTESTO CORRETTO\n[R1-s1] Sono nato a Cerreto.\n\nDUBBI\n| Bozza | Ipotesi | Perché |\n|---|---|---|\n| Cereto | Cerreto | nome noto |\n\nNOMI DA VERIFICARE\nCerreto, Stoccarda\n```");
  await page.click('[data-act=clImport]');
  await page.waitForSelector('text=1 dubbi, 2 nomi');
  // the review: closed corrected text, one clear row per item, the user's own word, no jump to the top
  assert.equal(await page.locator('#cleanreview details').nth(2).evaluate((d) => d.open), false); // «Testo corretto» is closed
  assert.match(await page.locator('.rv').first().textContent(), /Whisper ha sentito: Cereto → l'AI propone: Cerreto/);
  assert.ok(await page.locator('.rv .ctx').count() >= 1);
  await page.evaluate(() => window.scrollTo(0, document.querySelector('#cleanreview').offsetTop - 80));
  const y0 = await page.evaluate(() => window.scrollY);
  await page.locator('.rv [data-act=clFixOpen]').first().click();
  await page.locator('.rv .rvin').first().fill('Cerreto Vecchio');
  await page.locator('.rv [data-act=clFixSave]').first().click();
  await page.waitForSelector('.rv .badge:text("Corretto da te")');
  assert.ok(await page.locator('.rv b:text("Cerreto Vecchio")').count() >= 1);
  assert.ok(Math.abs((await page.evaluate(() => window.scrollY)) - y0) < 5); // same position, not back on top
  assert.equal(await page.locator('#cleanreview details').first().evaluate((d) => d.open), true);
  await page.locator('.rv [data-act=clRev][data-s=confirmed]').nth(1).click(); // names: first one «Scritto bene»
  await page.waitForSelector('.rv .badge:text("Confermato")');
  const all = page.locator('[data-act=clAll][data-k=names]');
  await all.click(); assert.match(await all.textContent(), /Sicuro/); // two taps for «Tutti giusti»
  await all.click();
  await page.waitForFunction(() => !document.querySelector('[data-act=clAll]'));
  assert.equal(await page.locator('.rv[data-state=open]').count(), 0);
  if (process.env.KP_SHOTS) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('#cleanreview').scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(process.env.KP_SHOTS, 'phone-review.png') });
    await page.locator('.explain').scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(process.env.KP_SHOTS, 'phone-ai-step.png') });
    await page.setViewportSize({ width: 1280, height: 800 });
  }

  step('test recording: excluded from the AI text, then deleted in three steps');
  await page.setInputFiles('#audiofile', wav2);
  await page.waitForSelector('text=importato da «Prova da eliminare.wav»');
  assert.equal(await page.locator('audio').count(), 4);
  const prova = page.locator('.q').filter({ hasText: 'Prova da eliminare.wav' }).first();
  await prova.locator('[data-change=aiExclude]').check();
  await page.waitForSelector('text=Esclusa dal testo per l\'AI');
  await prova.locator('[data-act=delRecStart]').click();
  assert.equal(await prova.locator('.dt-go').isDisabled(), true);
  await prova.locator('.dt-chk').check();
  await prova.locator('.dt-txt').fill('ELIMINA');
  await prova.locator('.dt-go').click();
  await page.waitForSelector('text=Registrazione eliminata');
  await page.waitForFunction(() => document.querySelectorAll('audio').length === 3);

  step('correct a segment');
  await page.locator('details.q summary').first().click();
  await page.locator('[data-act=editSeg]').nth(1).click();
  await page.fill('.txt-edit', 'Sono nato a Cerreto Guidi nel 1938, in una casa di pietra.');
  await page.click('[data-act=saveSeg]');
  await page.waitForSelector('.badge:has-text("corretto")', { state: 'attached' });

  step('extraction via copy/paste');
  await page.locator('[data-act=exPrompt]').click();
  await page.waitForSelector('pre[id^=exprompt-]:not([hidden])');
  const clip = await page.locator('pre[id^=exprompt-]').textContent();
  assert.match(clip, /\[s3 00:00:01\] NAR: L'uva era pronta/);
  const answer = JSON.stringify({ items: [
    { type: 'procedure', title: 'Uva pronta', statement: 'Il narratore racconta che l\'uva era pronta quando il chicco si staccava da solo.', quote: 'L\'uva era pronta quando il chicco si staccava da solo', segment_ids: ['s3'], tags: ['vino'] },
    { type: 'place', title: 'Casa natale', statement: 'È nato in una casa di pietra a Cerreto Guidi.', segment_ids: ['s2'], places: ['Cerreto Guidi'], period: '1938' },
  ], follow_up_questions: ['Chi le insegnò a fare il vino?'] });
  await page.locator('textarea[id^=exans-]').fill(answer);
  await page.click('[data-act=exImport]');
  await page.waitForFunction(() => document.querySelector('#toast').textContent.includes('2 elementi importati'));

  step('review: confirm, correct, share');
  await page.goto(`${BASE}#knowledge`);
  await page.waitForSelector('text=Uva pronta');
  assert.equal(await page.locator('.badge.b-ai:has-text("Interpretazione AI")').count(), 2);
  const card1 = page.locator('.card:has(h3:has-text("Uva pronta"))');
  await card1.locator('[data-act=review][data-s=confirmed]').click(); // button label: «Fedele»
  await page.waitForSelector('h3:has-text("Uva pronta")', { state: 'detached' });
  const card2 = page.locator('.card:has(h3:has-text("Casa natale"))');
  await card2.locator('[data-act=correctForm]').click();
  await card2.locator('input[name=title]').fill('La casa natale di pietra');
  await card2.locator('input[name=note]').fill('titolo più preciso');
  await card2.locator('form[data-form=correct] button').click();
  await page.selectOption('#kr', 'confirmed');
  await page.waitForSelector('h3:has-text("Uva pronta")');
  await page.locator('.card:has(h3:has-text("Uva pronta")) select[data-change=visibility]').selectOption('family');
  await page.waitForFunction(() => document.querySelector('#toast').textContent.includes('Famiglia'));

  step('family book from reviewed knowledge');
  await page.click('.top nav a[href="#home"]');
  await page.click('a.card:has-text("Giuseppe Rossi")');
  await page.click('a.btn:has-text("Altro")');
  await page.click('a.btn:has-text("Libro")');
  await page.waitForSelector('.book h2:has-text("1.")');
  assert.ok(await page.locator('.book blockquote, .book .bk-item').count() > 0);
  assert.ok((await page.locator('.book').textContent()).includes('Giuseppe Rossi'));
  step('search');
  await page.goto(`${BASE}#search`);
  await page.fill('#sq', 'chicco');
  await page.click('form[data-form=search] button');
  await page.waitForSelector('#results >> text=Uva pronta');
  assert.ok(await page.locator('#results >> text=Trascrizione').count() >= 1);

  step('persistence after reload');
  await page.reload();
  await page.goto(`${BASE}#home`);
  await page.waitForSelector('text=Giuseppe Rossi');

  step('export full backup');
  step('guide: app path and interview rules');
  await page.goto(`${BASE}#guide`);
  await page.waitForSelector('#guide-path');
  assert.equal(await page.locator('#guide-path .q').count(), 9);
  assert.equal(await page.locator('#guide-rules li').count(), 8);
  await page.goto(`${BASE}#archive`);
  await page.waitForSelector('form[data-form=export]');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('form[data-form=export] button')]);
  const zipPath = join(dir, dl.suggestedFilename());
  await dl.saveAs(zipPath);
  const entries = await readZip(readFileSync(zipPath));
  const data = JSON.parse(new TextDecoder().decode(entries.get('archive.json')));
  assert.equal(data.recordings.length, 3);
  assert.equal(data.knowledge.length, 2);
  assert.ok(data.knowledge.some((k) => k.review.status === 'corrected' && k.versions.length === 1));
  assert.ok([...entries.keys()].some((n) => /^audio\/\d{4}-\d{2}-\d{2}_rossi-giuseppe_s01_p02\.wav$/.test(n)));
  assert.deepEqual(new Uint8Array(entries.get([...entries.keys()].find((n) => n.endsWith('p02.wav')))), new Uint8Array(readFileSync(wav)), 'original bytes preserved');

  step('encrypted export + import into a fresh browser profile');
  await page.fill('form[data-form=export] input[name=pass]', 'una-passphrase-lunga');
  const [dl2] = await Promise.all([page.waitForEvent('download'), page.click('form[data-form=export] button')]);
  const kpa = join(dir, dl2.suggestedFilename());
  await dl2.saveAs(kpa);
  assert.ok(kpa.endsWith('.kpa'));
  const ctx2 = await browser.newContext();
  const p2 = await ctx2.newPage();
  p2.on('pageerror', (e) => errors.push(e.message));
  await p2.goto(`${BASE}#archive`);
  await p2.waitForSelector('form[data-form=import]');
  await p2.setInputFiles('form[data-form=import] input[type=file]', kpa);
  await p2.fill('form[data-form=import] input[name=pass]', 'una-passphrase-lunga');
  await p2.click('form[data-form=import] button');
  await p2.waitForFunction(() => document.querySelector('#toast').textContent.includes('Importato'));
  await p2.click('[data-act=verifyAll]');
  await p2.waitForSelector('text=Tutte integre (3)');
  await p2.goto(`${BASE}#home`);
  await p2.waitForSelector('text=Giuseppe Rossi');

  step('family export filters');
  await page.selectOption('#aud', 'family');
  await page.fill('form[data-form=export] input[name=pass]', '');
  const [dl3] = await Promise.all([page.waitForEvent('download'), page.click('form[data-form=export] button')]);
  const fam = join(dir, dl3.suggestedFilename()); await dl3.saveAs(fam);
  const famData = JSON.parse(new TextDecoder().decode((await readZip(readFileSync(fam))).get('archive.json')));
  assert.deepEqual(famData.knowledge.map((k) => k.title), ['Uva pronta']);
  assert.equal(famData.recordings.length, 0);


  step('guided path on a phone (390x844): hub, live interview one question at a time, after-interview list');
  const shot = (name) => process.env.KP_SHOTS && page.screenshot({ path: join(process.env.KP_SHOTS, name) });
  const noOverflow = async () => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}#home`);
  await page.waitForSelector('.nexthint');
  await shot('phone-home.png'); await noOverflow();
  await page.click('a.card[href^="#person/"]');
  await page.waitForSelector('.nextbox');
  await shot('phone-person.png'); await noOverflow();
  await page.click('[data-act=newSession]');
  await page.waitForSelector('.nextbox >> text=Intervista da fare');
  await shot('phone-hub.png'); await noOverflow();
  await page.click('.nextbox a');
  await page.waitForSelector('[data-act=liveStart]');
  await shot('phone-live-start.png'); await noOverflow();
  await page.click('[data-act=liveStart]');
  await page.waitForSelector('.livequestion');
  const q1 = await page.locator('.livequestion').textContent();
  assert.match(await page.locator('.livecard').textContent(), /Domanda 1 di/);
  for (const b of await page.locator('.actionbar button').all()) assert.ok((await b.boundingBox()).height >= 44);
  await shot('phone-live-question.png'); await noOverflow();
  await page.click('.actionbar [data-act=qRecStart]');
  await page.waitForSelector('.actionbar [data-act=qRecStop]');
  await page.waitForTimeout(1500);
  await shot('phone-live-recording.png');
  await page.click('.actionbar [data-act=qRecStop]');
  await page.waitForSelector('.savedcard'); // saved screen: the answered question on top, actions, then «Avanti»
  assert.match(await page.locator('.savedcard').textContent(), /Domanda 1 di .*Risposta salvata ✓/);
  assert.equal(await page.locator('.savedcard audio').count(), 1);
  assert.match(await page.locator('.actionbar [data-act=liveNext]').textContent(), /Avanti: domanda 2/);
  await shot('phone-saved.png'); await noOverflow();
  // Rifai: new version, the previous one is marked as test (kept) and the mark can be undone
  await page.click('.savedcard [data-redo]');
  await page.waitForSelector('.actionbar [data-act=qRecStop]');
  await page.waitForTimeout(1200);
  await page.click('.actionbar [data-act=qRecStop]');
  await page.waitForSelector('.savedcard >> text=segnata come «prova»');
  assert.match(await page.locator('.savedcard').textContent(), /2 registrazioni/);
  await page.click('.savedcard [data-act=redoUndo]');
  await page.waitForFunction(() => !document.querySelector('.savedcard')?.textContent.includes('segnata come «prova»'));
  // Aggiungi: one more recording, the others stay
  await page.click('.savedcard button:has-text("Aggiungi")');
  await page.waitForSelector('.actionbar [data-act=qRecStop]');
  await page.waitForTimeout(1200);
  await page.click('.actionbar [data-act=qRecStop]');
  await page.waitForSelector('.savedcard >> text=3 registrazioni');
  // Elimina: three deliberate steps
  await page.click('.savedcard summary:has-text("Altro")');
  await page.click('.savedcard [data-act=delRecStart]');
  assert.equal(await page.locator('.savedcard .dt-go').isDisabled(), true);
  await page.check('.savedcard .dt-chk');
  await page.fill('.savedcard .dt-txt', 'ELIMINA');
  await page.click('.savedcard .dt-go');
  await page.waitForSelector('.savedcard >> text=2 registrazioni');
  await page.click('.actionbar [data-act=liveNext]');
  await page.waitForSelector('text=Domanda 2 di');
  assert.notEqual(await page.locator('.livequestion').textContent(), q1);
  await page.click('.actionbar [data-act=ask][data-s=skipped]');
  await page.waitForSelector('text=Domanda 3 di');
  await page.click('text=Tutte le domande');
  assert.ok(await page.locator('details.card .q.done').count() >= 2);
  await page.evaluate(() => { location.hash = location.hash.replace('/live', '/after'); });
  await page.waitForSelector('details.step');
  assert.equal(await page.locator('details.step').count(), 6);
  await shot('phone-after.png'); await noOverflow();
  await page.evaluate(() => { location.hash = location.hash.replace('/after', ''); });
  await page.waitForSelector('.nextbox >> text=Intervista iniziata');
  await page.setViewportSize({ width: 1194, height: 834 });
  await shot('ipad-hub.png');
  await page.evaluate(() => { location.hash += '/live'; });
  await page.waitForSelector('.livequestion'); await shot('ipad-live.png');


  step('live: pick another open question; jumps are disabled while recording; side column on wide screens');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => { location.hash = location.hash.replace(/\/live$/, '') + '/live'; });
  await page.waitForSelector('.sugg .pick');
  assert.equal(await page.locator('.sugg .pick').count(), 3);
  assert.match(await page.locator('.sugg .pick').first().textContent(), /Prossima/);
  const target = (await page.locator('.sugg .pick').nth(1).textContent()).trim();
  const skippedBefore = await page.locator('.q.done').count();
  await page.locator('.sugg .pick').nth(1).click();
  await page.waitForFunction((t) => document.querySelector('.livequestion')?.textContent.trim() === t, target);
  assert.equal(await page.locator('.q.done').count(), skippedBefore); // the question left behind is not marked skipped
  await page.click('.actionbar [data-act=qRecStart]');
  await page.waitForSelector('.actionbar [data-act=qRecStop]');
  assert.equal(await page.locator('.sugg .pick').first().isDisabled(), true);
  await page.click('.actionbar [data-act=qRecStop]');
  await page.waitForSelector('.savedcard');
  await page.click('.actionbar [data-act=liveNext]');
  await page.waitForSelector('.livequestion');
  await page.setViewportSize({ width: 1194, height: 834 });
  await page.waitForSelector('.sidecol');
  assert.equal(await page.locator('.sidecol').isVisible(), true);
  assert.equal(await page.locator('.sugg').first().isVisible(), false);
  await shot('ipad-live-side.png');

  step('top bar: Altro menu on phone, all voices on wide screens');
  await page.goto(`${BASE}#home`);
  await page.waitForSelector('.top');
  assert.equal(await page.locator('.top nav a.wide').first().isVisible(), true);
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.locator('.top nav a.wide').first().isVisible(), false);
  await page.click('details.more summary');
  await shot('phone-menu.png');
  await page.click('details.more a[href="#guide"]');
  await page.waitForSelector('#guide-path');
  assert.equal(await page.locator('details.more').evaluate((d) => d.open), false);

  step('consent screen: from the banner, saves a new version, returns; blocks and unblocks transcription');
  await page.goto(`${BASE}#home`);
  await page.fill('#f-name', 'Maria Bianchi');
  await page.click('form[data-form=newPerson] button');
  await page.waitForSelector('.nextbox >> text=Manca il consenso a registrare');
  await page.click('.nextbox a');
  await page.waitForSelector('form[data-form=consentGo]');
  assert.equal(await page.locator('form[data-form=consentGo] .bigcheck').count(), 7);
  await shot('phone-consent.png');
  await page.check('form[data-form=consentGo] input[name=record_audio]');
  await page.click('form[data-form=consentGo] .actionbar button');
  await page.waitForSelector('.nextbox >> text=Nessuna sessione ancora'); // back on the person page
  await page.click('[data-act=newSession]');
  await page.waitForSelector('.nextbox >> text=Intervista da fare');
  await page.evaluate(() => { location.hash += '/all'; });
  await page.waitForSelector('text=Manca il consenso a trascrivere');
  await page.click('p:has-text("consenso a trascrivere") a');
  await page.waitForSelector('form[data-form=consentGo]');
  await page.check('form[data-form=consentGo] input[name=transcribe]');
  await page.click('form[data-form=consentGo] .actionbar button');
  await page.waitForSelector('[data-act=recStart]'); // returned to the full session view
  assert.equal(await page.locator('text=Manca il consenso a trascrivere').count(), 0);

  step('delete a person: in the person page, behind a closed panel, backup tick and exact name');
  await page.goto(`${BASE}#home`);
  await page.click('a.card:has-text("Maria Bianchi")');
  await page.click('a.btn:has-text("Altro")');
  await page.waitForSelector('details:has-text("Azioni delicate")');
  await page.locator('details:has-text("Azioni delicate") > summary').click();
  await page.fill('form[data-form=deletePerson] input[name=confirm]', 'Maria Bianchi');
  await page.click('form[data-form=deletePerson] button.danger');
  await page.waitForFunction(() => document.querySelector('#toast').textContent.includes('Spunta'));
  await page.check('.dp-chk');
  await page.click('form[data-form=deletePerson] button.danger');
  await page.waitForSelector('h1:has-text("Persone")');
  assert.equal(await page.locator('a.card:has-text("Maria Bianchi")').count(), 0);


  step('round 2 from the reviewed text: prompt built from the corrected text, import links back to the transcript, steps show who acts');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}#home`);
  await page.click('a.card:has-text("Giuseppe Rossi")');
  await page.click('a.card[href^="#session/"]');
  await page.waitForSelector('h1:has-text("Sessione 1")');
  await page.evaluate(() => { location.hash = location.hash + '/after/extract'; });
  await page.waitForSelector('#exrans');
  assert.equal(await page.locator('.who').count(), 6);
  assert.ok((await page.locator('.who-ai').count()) === 2 && (await page.locator('.who-you').count()) === 2);
  if (await page.locator('[data-act=exrShow]').count()) await page.click('[data-act=exrShow]'); // open doubts: «Estrai comunque»
  await page.click('[data-act=exrPrompt]');
  await page.click('#exrbox summary');
  const exr = await page.inputValue('#exrtext');
  assert.match(exr, /testo rivisto/i); assert.match(exr, /TESTO RIVISTO/); assert.match(exr, /Cerreto/); assert.match(exr, /UN SOLO blocco di codice/);
  await page.fill('#exrans', '```json\n{"items":[{"type":"story","title":"Casa di pietra","statement":"Il narratore racconta della casa di pietra.","quote":"","segment_ids":["R2-s1"],"confidence":"medium"}],"follow_up_questions":[]}\n```');
  await page.click('[data-act=exrImport]');
  await page.waitForFunction(() => /importati/.test(document.querySelector('#toast').textContent));
  assert.match(await page.locator('#toast').textContent(), /1 elementi importati, 0 scartati/);

  step('interview focus mode and guide strips: menu hidden during the interview, strip remembered, «Sono perso?» sheet, off and back on');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => { localStorage.setItem('kp.tips.test', '1'); localStorage.removeItem('kp.tips.off'); localStorage.removeItem('kp.tips'); });
  await page.goto(`${BASE}#home`);
  await page.click('a.card:has-text("Giuseppe Rossi")');
  await page.click('a.card[href^="#session/"]');
  await page.waitForSelector('h1:has-text("Sessione 1")');
  assert.equal(await page.locator('.top').isVisible(), true); // the hub keeps the menu
  await page.evaluate(() => { location.hash = location.hash + '/live'; });
  await page.waitForSelector('.tipbar');
  assert.equal(await page.locator('.top').isVisible(), false); // focus mode
  assert.equal(await page.locator('.statusbar').isVisible(), false);
  assert.match(await page.locator('.tipbar .tiptext').textContent(), /Rispondi|Inizia/);
  await page.click('.tipbar [data-act=tipOk]');
  assert.equal(await page.locator('.tipbar .tiptext').isVisible(), false);
  await page.reload(); await page.waitForSelector('.tipbar.min', { state: 'attached' }); // remembered
  await page.click('.tipbar .lost');
  assert.match(await page.locator('.lostsheet').textContent(), /Cosa fare ora/);
  await page.click('.lostsheet [data-act=tipShow]');
  assert.equal(await page.locator('.tipbar .tiptext').isVisible(), true);
  await shot('phone-tipbar.png');
  await page.click('.tipbar [data-act=tipOff]');
  assert.equal(await page.locator('.tipbar').count(), 0);
  await page.goto(`${BASE}#settings`);
  await page.click('[data-act=tipsReset]');
  await page.evaluate(() => { location.hash = location.hash.replace('settings', 'home'); });
  await page.evaluate(() => { localStorage.setItem('kp.tips.off', '1'); });

  step('after-interview page: «N da rivedere» and «Cosa fare ora» follow each review tap without leaving the page');
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${BASE}#home`);
  await page.click('a.card:has-text("Giuseppe Rossi")');
  await page.click('a.card[href^="#session/"]');
  await page.waitForSelector('h1:has-text("Sessione 1")');
  await page.evaluate(() => { location.hash = location.hash.replace(/\/after.*$/, '') + '/after/clean'; });
  await page.waitForSelector('#cleanans');
  await page.fill('#cleanans', "```text\nTESTO CORRETTO\n[R1-s1] Sono nato a Cerreto.\n\nDUBBI\n| Bozza | Ipotesi | Perché |\n|---|---|---|\n| Cereto | Cerreto | nome noto |\n\nNOMI DA VERIFICARE\nCerreto\n```");
  await page.click('[data-act=clImport]');
  await page.waitForFunction(() => /1 dubbi, 1 nomi/.test(document.querySelector('#toast').textContent));
  await page.evaluate(() => { location.hash = location.hash.replace(/\/after.*$/, '') + '/after/review'; });
  await page.waitForSelector('#cleanreview');
  const revNote = () => page.locator('.step:has(.steptitle:has-text("Rivedi dubbi")) .steptitle').textContent();
  assert.match(await revNote(), /2 da rivedere/);
  await page.locator('.rv[data-state=open] [data-act=clRev][data-s=confirmed]').first().click();
  await page.waitForFunction(() => /1 da rivedere/.test([...document.querySelectorAll('.step .steptitle')].find((e) => /Rivedi dubbi/.test(e.textContent)).textContent));
  await page.locator('.rv[data-state=open] [data-act=clRev][data-s=confirmed]').first().click();
  await page.waitForFunction(() => /Niente da rivedere/.test([...document.querySelectorAll('.step .steptitle')].find((e) => /Rivedi dubbi/.test(e.textContent)).textContent));
  assert.ok(await page.locator('#cleanreview').count() === 1); // review block still there

  step('load failure: a broken code file shows a way out, not an endless «Caricamento…»');
  const ctxBad = await browser.newContext({ serviceWorkers: 'block' });
  const bad = await ctxBad.newPage();
  await bad.route('**/js/ui.js', (r) => r.fulfill({ contentType: 'text/javascript', body: "import { nothingHere } from './cleanup.js';" }));
  await bad.goto(BASE);
  await bad.waitForSelector('#kpwhy:not(:empty)');
  assert.match(await bad.locator('#kpwhy').textContent(), /SyntaxError/);
  assert.equal(await bad.locator('button:has-text("Ripristina l\'app")').count(), 1);
  await ctxBad.close();
  assert.deepEqual(errors.filter((e) => !/favicon/.test(e)), []);
  console.log('E2E OK');
} catch (e) {
  await page.screenshot({ path: join(dir, 'failure.png'), fullPage: true });
  console.error('E2E FAILED:', e.message, '\nscreenshot:', join(dir, 'failure.png'), '\ntoast:', await toast().catch(() => ''), '\nerrors:', errors);
  process.exitCode = 1;
} finally {
  await browser.close();
  server.close();
}
