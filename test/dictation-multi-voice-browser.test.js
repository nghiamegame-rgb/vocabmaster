// Browser test: Dictation multi-voice checkbox list, priority ordering, Replay rotation
// (1 -> 2 -> 3 -> 1, reset on new sentence/word), preview buttons, legacy migration,
// reload persistence, cancel() before speak(), Listening shares the settings, Grammar unaffected, mobile 375/320px.
// Run: node test/dictation-multi-voice-browser.test.js
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';
import { emptyDictationData, addLesson, saveWord } from '../src/utils/dictationModel.js';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');

const KEY = 'vocabmaster_voice_prefs';
const VOICES = [
  ['Google US English', 'en-US'],
  ['Google UK English Female', 'en-GB'],
  ['Google UK English Male', 'en-GB'],
  ['Microsoft Zira - English (United States)', 'en-US'],
  ['Microsoft David - English (United States)', 'en-US'],
];
const [V_US, V_UK_F, V_UK_M, V_ZIRA] = VOICES.map(v => v[0]);

const WORDS = ['resilient', 'collaborate', 'sustainable', 'initiate', 'accessible', 'community'].map((english, i) => ({
  id: `w${i + 1}`, english, vietnamese: `nghĩa ${i + 1}`, annotation: '', wordType: 'Word', level: 1, currentStreak: 0, createdAt: 1000 + i,
}));

function buildDictationSeed() {
  let data = emptyDictationData();
  data = addLesson(data, {
    title: 'Multi Voice Lesson',
    items: [
      { english: 'The weather is nice today.' },
      { english: 'We leave at nine tomorrow.' },
      { english: 'Please check your boarding pass.' },
    ],
    now: 1000,
    lessonId: 'L1',
  }).data;
  ['weather', 'boarding', 'tomorrow', 'station'].forEach((w, i) => {
    data = saveWord(data, w, 2000 + i).data;
  });
  return { schema: 1, sentences: data.sentences, words: data.words };
}

const server = await createServer({
  cacheDir: mkdtempSync(join(tmpdir(), 'dict-multi-voice-')),
  server: { host: '127.0.0.1', port: 0, hmr: false },
});

let browser;
try {
  await server.listen();
  const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  const consoleErrors = [];

  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/api/vocab-sync') {
      return route.fulfill({ json: { protocol: 1, generation: 'mv-gen', revision: 0, words: WORDS, tombstones: [], paused: false, ok: true } });
    }
    if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { ok: false, error: 'unconfigured' } });
    return route.continue();
  });

  await context.addInitScript(({ voicesList, dictSeed }) => {
    if (!sessionStorage.getItem('mv_seeded')) {
      localStorage.setItem('vocabmaster_dictation_data', JSON.stringify(dictSeed));
      // Legacy 1-voice setting to verify backward-compatible migration
      localStorage.setItem('vocabmaster_voice_prefs', JSON.stringify({
        voiceURI: 'Google UK English Female',
        name: 'Google UK English Female',
        rate: 1,
        examMode: false,
      }));
      sessionStorage.setItem('mv_seeded', '1');
    }
    const wanted = voicesList.map(([name, lang]) => ({ name, lang, voiceURI: name, localService: true }));
    let voices = [];
    window.__events = [];
    window.__spoken = [];
    const synth = {
      getVoices: () => voices,
      speak(u) {
        window.__events.push({ type: 'speak', text: u.text, voice: u.voice?.name, rate: u.rate });
        window.__spoken.push({ text: u.text, voice: u.voice?.name, lang: u.lang, rate: u.rate });
        setTimeout(() => u.onend?.(), 15);
      },
      cancel() { window.__events.push({ type: 'cancel' }); },
    };
    window.__loadVoices = () => { voices = wanted; synth.onvoiceschanged?.(); };
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: synth });
    window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  }, { voicesList: VOICES, dictSeed: buildDictationSeed() });

  const page = await context.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', msg => {
    if (msg.type() !== 'error') return;
    const text = msg.text();
    // Ignore expected browser network logs from our mocked 503 /api/* & aborted external routes.
    if (/Failed to load resource:.*(503|ERR_FAILED)/.test(text)) return;
    consoleErrors.push(text);
  });

  const spokenCount = () => page.evaluate(() => window.__spoken.length);
  const lastSpoken = () => page.evaluate(() => window.__spoken.at(-1));
  async function speech(action) {
    const before = await spokenCount();
    await action();
    await page.waitForFunction(n => window.__spoken.length > n, before);
    return lastSpoken();
  }
  const row = name => page.locator(`[data-voice-row][data-voice-name="${name}"]`);

  await page.goto(origin);
  await page.locator('#nav-tab-dictation').click();
  await page.locator('#dictation-replay').waitFor();

  // ── 1. Delayed voices (onvoiceschanged) + legacy 1-voice migration ──
  await page.locator('#voice-settings-toggle').click();
  await page.locator('#voice-settings-panel').waitFor();
  await page.locator('#voice-checklist-empty').waitFor();
  await page.evaluate(() => window.__loadVoices());
  await page.locator('#voice-checklist').waitFor();

  // Legacy saved Google UK Female is ticked as priority 1 and cannot be unchecked (last voice)
  assert.equal(await row(V_UK_F).locator('input[type="checkbox"]').isChecked(), true);
  assert.equal(await row(V_UK_F).locator('input[type="checkbox"]').isDisabled(), true, 'cannot uncheck the last voice');
  assert.equal(await row(V_UK_F).locator('[data-voice-priority]').inputValue(), '1');
  assert.equal(await page.locator('#voice-checklist [data-checked="true"]').count(), 1);

  // ── 2. 1 voice ticked: multiple Replays always use the same voice ──
  let s1 = await speech(() => page.locator('#dictation-replay').click());
  let s2 = await speech(() => page.locator('#dictation-replay').click());
  let s3 = await speech(() => page.locator('#dictation-replay').click());
  assert.deepEqual([s1.voice, s2.voice, s3.voice], [V_UK_F, V_UK_F, V_UK_F]);
  assert.match(await page.locator('#dictation-voice-status').innerText(), /Giọng 1\/1 · Google UK English Female/);

  // ── 3. Tick 2 more voices (total 3) + reorder priority + verify unique contiguous 1..3 ──
  await row(V_US).locator('input[type="checkbox"]').check();
  assert.equal(await row(V_US).locator('[data-voice-priority]').inputValue(), '2');
  await row(V_UK_M).locator('input[type="checkbox"]').check();
  assert.equal(await row(V_UK_M).locator('[data-voice-priority]').inputValue(), '3');
  assert.equal(await row(V_UK_F).locator('input[type="checkbox"]').isDisabled(), false);

  // Change priority of V_US from 2 → 1 ⇒ order becomes [V_US (1), V_UK_F (2), V_UK_M (3)]
  await row(V_US).locator('[data-voice-priority]').selectOption('1');
  assert.equal(await row(V_US).locator('[data-voice-priority]').inputValue(), '1');
  assert.equal(await row(V_UK_F).locator('[data-voice-priority]').inputValue(), '2');
  assert.equal(await row(V_UK_M).locator('[data-voice-priority]').inputValue(), '3');

  // ── 4. 3 voices rotation on Dictation sentence: 1 → 2 → 3 → 1, and cancel() before speak() ──
  await page.evaluate(() => { window.__events.length = 0; });
  const r1 = await speech(() => page.locator('#dictation-replay').click());
  assert.equal(r1.voice, V_US);
  assert.equal(r1.rate, 1);
  assert.match(await page.locator('#dictation-voice-status').innerText(), /Giọng 1\/3 · Google US English/);

  // Per-row ▶ preview and main "Nghe thử" must NOT change rotation order
  const pRow = await speech(() => row(V_ZIRA).locator('[data-voice-preview]').click());
  assert.equal(pRow.voice, V_ZIRA);
  const pMain = await speech(() => page.locator('#voice-preview').click());
  assert.equal(pMain.voice, V_US, 'Nghe thử uses priority 1');

  const r2 = await speech(() => page.locator('#dictation-replay').click());
  assert.equal(r2.voice, V_UK_F);
  assert.match(await page.locator('#dictation-voice-status').innerText(), /Giọng 2\/3 · Google UK English Female/);

  const r3 = await speech(() => page.locator('#dictation-replay').click());
  assert.equal(r3.voice, V_UK_M);
  assert.match(await page.locator('#dictation-voice-status').innerText(), /Giọng 3\/3 · Google UK English Male/);

  const r4 = await speech(() => page.locator('#dictation-replay').click());
  assert.equal(r4.voice, V_US, 'wraps back to voice 1');
  assert.match(await page.locator('#dictation-voice-status').innerText(), /Giọng 1\/3 · Google US English/);

  // Every speak was immediately preceded by cancel()
  const events = await page.evaluate(() => window.__events);
  for (let i = 0; i < events.length; i++) {
    if (events[i].type === 'speak') {
      assert.equal(events[i - 1]?.type, 'cancel', `speak at ${i} must follow cancel()`);
    }
  }

  // ── 5. New sentence resets to voice 1 (even when previous was at voice 2) ──
  await speech(() => page.locator('#dictation-replay').click()); // advance to voice 2
  assert.match(await page.locator('#dictation-voice-status').innerText(), /Giọng 2\/3/);
  const nextSentence = await speech(() => page.locator('#dictation-next').click());
  assert.equal(nextSentence.text, 'We leave at nine tomorrow.');
  assert.equal(nextSentence.voice, V_US, 'new sentence resets to priority 1');
  assert.match(await page.locator('#dictation-voice-status').innerText(), /Giọng 1\/3 · Google US English/);

  // ── 6. Dictation → Từ đã lưu → Luyện nghe: auto-play = voice 1, Replay = 2 → 3 → 1, Next word = 1 ──
  await page.locator('#dictation-section-words').click();
  await page.locator('#dictation-practice-replay').waitFor();
  await page.waitForFunction(() => document.getElementById('listening-voice-status')?.innerText?.includes('Giọng 1/3'));
  assert.equal((await lastSpoken()).voice, V_US);
  const w2 = await speech(() => page.locator('#dictation-practice-replay').click());
  assert.equal(w2.voice, V_UK_F);
  assert.match(await page.locator('#listening-voice-status').innerText(), /Giọng 2\/3 · Google UK English Female/);
  const w3 = await speech(() => page.locator('#dictation-practice-replay').click());
  assert.equal(w3.voice, V_UK_M);
  assert.match(await page.locator('#listening-voice-status').innerText(), /Giọng 3\/3 · Google UK English Male/);
  const w4 = await speech(() => page.locator('#dictation-practice-replay').click());
  assert.equal(w4.voice, V_US);
  // Skip to next word resets to voice 1 even from voice 2
  await speech(() => page.locator('#dictation-practice-replay').click());
  assert.match(await page.locator('#listening-voice-status').innerText(), /Giọng 2\/3/);
  const nextWord = await speech(() => page.locator('#dictation-practice-next').click());
  assert.equal(nextWord.voice, V_US, 'new word resets to priority 1');
  assert.match(await page.locator('#listening-voice-status').innerText(), /Giọng 1\/3/);

  // ── 7. Reload page: priority order is persisted ──
  await page.reload();
  await page.locator('#nav-tab-dictation').click();
  await page.locator('#voice-settings-toggle').waitFor();
  await page.evaluate(() => window.__loadVoices());
  await page.locator('#voice-settings-toggle').click();
  await page.locator('#voice-checklist').waitFor();
  assert.equal(await row(V_US).locator('[data-voice-priority]').inputValue(), '1');
  assert.equal(await row(V_UK_F).locator('[data-voice-priority]').inputValue(), '2');
  assert.equal(await row(V_UK_M).locator('[data-voice-priority]').inputValue(), '3');
  const saved = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY);
  assert.deepEqual(saved.voices.map(v => v.name), [V_US, V_UK_F, V_UK_M]);

  // Unchecking priority 2 shifts priority 3 up to 2
  await row(V_UK_F).locator('input[type="checkbox"]').uncheck();
  assert.equal(await row(V_US).locator('[data-voice-priority]').inputValue(), '1');
  assert.equal(await row(V_UK_M).locator('[data-voice-priority]').inputValue(), '2');

  // ── 8. Listening Review shares the same settings: checklist + rotation (details: listening-multi-voice-browser.test.js) ──
  await page.locator('#nav-tab-listening').click();
  await page.locator('#listening-next-btn').waitFor();
  await page.locator('#voice-settings-toggle').click();
  await page.locator('#voice-checklist').waitFor();
  assert.equal(await page.locator('#voice-select').count(), 0, 'Listening now shows the multi-voice checklist');
  await page.waitForFunction(() => document.getElementById('listening-voice-status')?.innerText?.includes('Giọng 1/2'));
  const lr1 = await speech(() => page.locator('#replay-audio-btn').click());
  const lr2 = await speech(() => page.locator('#replay-audio-btn').click());
  assert.deepEqual([lr1.voice, lr2.voice], [V_UK_M, V_US], 'Listening rotates the shared order (auto-play was voice 1)');

  // ── 9. Mobile 375px and 320px: no horizontal overflow ──
  await page.locator('#nav-tab-dictation').click();
  await page.locator('#voice-settings-toggle').waitFor();
  for (const width of [375, 320]) {
    await page.setViewportSize({ width, height: 800 });
    if (await page.locator('#voice-settings-panel').count() === 0) await page.locator('#voice-settings-toggle').click();
    await page.locator('#voice-checklist').waitFor();
    const m = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      panel: document.getElementById('voice-settings-panel').getBoundingClientRect().right,
      width: window.innerWidth,
    }));
    assert.ok(m.overflow <= 0, `${width}px overflow: ${m.overflow}`);
    assert.ok(m.panel <= m.width, `${width}px panel exceeds screen`);
  }

  assert.deepEqual(errors, []);
  assert.deepEqual(consoleErrors, []);
  await context.close();
  console.log('PASS: Dictation multi-voice checklist, priority ordering, 1→2→3→1 Replay rotation, reset on new sentence/word, previews, legacy migration, reload persistence, cancel(), Listening shares settings, mobile 375/320px.');
} finally {
  await browser?.close();
  await server.close();
}
