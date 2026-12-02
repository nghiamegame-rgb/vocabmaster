// Browser test: Listening multi-voice (same panel/settings as Dictation): tick 3 voices,
// auto-play = voice 1, Replay 1 -> 2 -> 3 -> 1, new word back to voice 1, preview does not shift
// the order, exam mode keeps one voice on Replay, single voice never rotates, reload keeps the
// order, voices missing on this machine are skipped, "Từ chép chính tả" source rotates too, mobile rows >= 44px.
// Run: node test/listening-multi-voice-browser.test.js
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';
import { emptyDictationData, saveWord } from '../src/utils/dictationModel.js';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');

const KEY = 'vocabmaster_voice_prefs';
const VOICES = [
  ['Google US English', 'en-US'],
  ['Google UK English Female', 'en-GB'],
  ['Google UK English Male', 'en-GB'],
  ['Microsoft Zira - English (United States)', 'en-US'],
];
const [V_US, V_UK_F, V_UK_M, V_ZIRA] = VOICES.map(v => v[0]);

const WORDS = ['resilient', 'collaborate', 'sustainable', 'initiate', 'accessible', 'community'].map((english, i) => ({
  id: `w${i + 1}`, english, vietnamese: `nghĩa ${i + 1}`, annotation: '', wordType: 'Word', level: 1, currentStreak: 0, createdAt: 1000 + i,
}));

let dict = emptyDictationData();
['weather', 'boarding', 'tomorrow', 'station'].forEach((w, i) => { dict = saveWord(dict, w, 2000 + i).data; });
const DICT_SEED = { schema: 1, sentences: dict.sentences, words: dict.words };

const server = await createServer({
  cacheDir: mkdtempSync(join(tmpdir(), 'listening-multi-voice-')),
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
      return route.fulfill({ json: { protocol: 1, generation: 'lmv-gen', revision: 0, words: WORDS, tombstones: [], paused: false, ok: true } });
    }
    if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { ok: false, error: 'unconfigured' } });
    return route.continue();
  });

  await context.addInitScript(({ voicesList, dictSeed, key }) => {
    if (!sessionStorage.getItem('lmv_seeded')) {
      localStorage.setItem('vocabmaster_dictation_data', JSON.stringify(dictSeed));
      // Legacy 1-voice setting (backward compatibility): Google US English
      localStorage.setItem(key, JSON.stringify({ voiceURI: 'Google US English', name: 'Google US English', rate: 1, examMode: false }));
      sessionStorage.setItem('lmv_seeded', '1');
    }
    const wanted = voicesList.map(([name, lang]) => ({ name, lang, voiceURI: name, localService: true }));
    let voices = [];
    window.__spoken = [];
    const synth = {
      getVoices: () => voices,
      speak(u) {
        window.__spoken.push({ text: u.text, voice: u.voice?.name });
        setTimeout(() => u.onend?.(), 15);
      },
      cancel() {},
    };
    window.__loadVoices = () => { voices = wanted; synth.onvoiceschanged?.(); };
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: synth });
    window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  }, { voicesList: VOICES, dictSeed: DICT_SEED, key: KEY });

  const page = await context.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', msg => {
    if (msg.type() !== 'error') return;
    if (/Failed to load resource:.*(503|ERR_FAILED)/.test(msg.text())) return;
    consoleErrors.push(msg.text());
  });

  const lastSpoken = () => page.evaluate(() => window.__spoken.at(-1));
  async function speech(action) {
    const before = await page.evaluate(() => window.__spoken.length);
    await action();
    await page.waitForFunction(n => window.__spoken.length > n, before);
    return lastSpoken();
  }
  const row = name => page.locator(`[data-voice-row][data-voice-name="${name}"]`);
  const status = () => page.locator('#listening-voice-status').innerText();
  const replay = () => speech(() => page.locator('#replay-audio-btn').click());
  const nextWord = () => speech(() => page.locator('#listening-next-btn').click());

  async function openListening() {
    await page.goto(origin);
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('vocabmaster_vocab_sync_v1') || '{}').base?.generation === 'lmv-gen');
    await page.locator('#nav-tab-listening').click();
    await page.locator('#replay-audio-btn').waitFor();
    await page.evaluate(() => window.__loadVoices());
  }

  // ── 1. Panel looks like Dictation's; legacy 1-voice pref is migrated (voice 1, cannot untick) ──
  await openListening();
  await page.locator('#voice-settings-toggle').click();
  await page.locator('#voice-checklist').waitFor();
  assert.equal(await page.locator('#voice-select').count(), 0, 'no single <select> any more');
  assert.equal(await row(V_US).locator('input[type="checkbox"]').isChecked(), true);
  assert.equal(await row(V_US).locator('input[type="checkbox"]').isDisabled(), true, 'last voice cannot be unticked');

  // ── 2. Tick 2 more → "Giọng đọc (3 giọng)", order US(1) UK_F(2) UK_M(3) ──
  await row(V_UK_F).locator('input[type="checkbox"]').check();
  await row(V_UK_M).locator('input[type="checkbox"]').check();
  assert.equal(await row(V_UK_F).locator('[data-voice-priority]').inputValue(), '2');
  assert.equal(await row(V_UK_M).locator('[data-voice-priority]').inputValue(), '3');
  assert.match(await page.locator('#voice-settings-toggle').innerText(), /Giọng đọc \(3 giọng\)/);
  assert.match(await page.locator('#voice-order-summary').innerText(), /Thứ tự xoay vòng/);
  assert.equal(await page.locator('#voice-exam-toggle').count(), 1);
  assert.equal(await page.locator('#voice-rate').count(), 1);

  // ── 3. New word → voice 1; Replay → 2 → 3 → 1 with labels ──
  const w1 = await nextWord();
  assert.equal(w1.voice, V_US, 'new word starts at voice 1 (auto-play)');
  assert.match(await status(), /Giọng 1\/3 · Google US English/);
  assert.equal((await replay()).voice, V_UK_F);
  assert.match(await status(), /Giọng 2\/3 · Google UK English Female/);
  assert.equal((await replay()).voice, V_UK_M);
  assert.match(await status(), /Giọng 3\/3 · Google UK English Male/);
  assert.equal((await replay()).voice, V_US, 'wraps back to voice 1');
  assert.match(await status(), /Giọng 1\/3/);

  // ── 4. Previews do not shift the order; "Nghe thử" uses priority 1 ──
  assert.equal((await replay()).voice, V_UK_F); // now at voice 2
  assert.equal((await speech(() => row(V_ZIRA).locator('[data-voice-preview]').click())).voice, V_ZIRA);
  assert.equal((await speech(() => page.locator('#voice-preview').click())).voice, V_US);
  assert.equal((await replay()).voice, V_UK_M, 'preview did not move the rotation');

  // ── 5. Next word from voice 3 → back to voice 1 ──
  assert.equal((await nextWord()).voice, V_US);
  assert.match(await status(), /Giọng 1\/3/);

  // ── 6. Exam mode on top of rotation: one random voice per word, Replay keeps it ──
  await page.locator('#voice-exam-toggle').click();
  await nextWord();
  const examFirst = await lastSpoken();
  assert.match(await status(), /Chế độ thi/);
  const examVoices = [(await replay()).voice, (await replay()).voice];
  assert.deepEqual(examVoices, [examFirst.voice, examFirst.voice], 'exam mode keeps the voice on Replay');
  await page.locator('#voice-exam-toggle').click(); // back to rotation
  await nextWord();
  assert.match(await status(), /Giọng 1\/3/);

  // ── 7. "Từ chép chính tả" source rotates with the same order ──
  await page.locator('#lr-source-dictation').click();
  await page.locator('#lr-dictation-replay').waitFor();
  await page.waitForFunction(() => document.getElementById('lr-dictation-voice-status')?.innerText?.includes('Giọng 1/3'));
  assert.equal((await lastSpoken()).voice, V_US);
  assert.equal((await speech(() => page.locator('#lr-dictation-replay').click())).voice, V_UK_F);
  assert.match(await page.locator('#lr-dictation-voice-status').innerText(), /Giọng 2\/3/);
  assert.equal((await speech(() => page.locator('#lr-dictation-replay').click())).voice, V_UK_M);
  assert.equal((await speech(() => page.locator('#lr-dictation-replay').click())).voice, V_US);
  await page.locator('#lr-source-main').click();
  await page.locator('#replay-audio-btn').waitFor();

  // ── 8. Mobile: rows >= 44px, no horizontal overflow ──
  for (const width of [375, 320]) {
    await page.setViewportSize({ width, height: 800 });
    const m = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      minRow: Math.min(...[...document.querySelectorAll('[data-voice-row]')].map(r => r.getBoundingClientRect().height)),
    }));
    assert.ok(m.overflow <= 0, `${width}px overflow ${m.overflow}`);
    assert.ok(m.minRow >= 44, `${width}px voice row height ${m.minRow}`);
  }
  await page.setViewportSize({ width: 1280, height: 900 });

  // ── 9. Reload keeps the order (shared key with Dictation) ──
  const saved = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY);
  assert.deepEqual(saved.voices.map(v => v.name), [V_US, V_UK_F, V_UK_M]);
  await openListening();
  await page.locator('#voice-settings-toggle').click();
  await page.locator('#voice-checklist').waitFor();
  assert.equal(await row(V_UK_F).locator('[data-voice-priority]').inputValue(), '2');
  assert.equal((await nextWord()).voice, V_US);
  assert.equal((await replay()).voice, V_UK_F);
  assert.equal((await replay()).voice, V_UK_M);

  // ── 10. One voice ticked: Replay never changes voice ──
  await row(V_UK_F).locator('input[type="checkbox"]').uncheck();
  await row(V_UK_M).locator('input[type="checkbox"]').uncheck();
  assert.match(await page.locator('#voice-settings-toggle').innerText(), /^\s*Giọng đọc\s*$/);
  await nextWord();
  assert.deepEqual([(await replay()).voice, (await replay()).voice], [V_US, V_US]);

  // ── 11. Saved voice this machine lacks is skipped; none valid → default voice ──
  await page.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify({
    voices: [{ voiceURI: 'Ghost Voice', name: 'Ghost Voice' }, { voiceURI: v, name: v }], rate: 1, examMode: false,
  })), [KEY, V_UK_M]);
  await openListening();
  await nextWord();
  assert.deepEqual([(await replay()).voice, (await replay()).voice], [V_UK_M, V_UK_M], 'ghost voice skipped');
  await page.evaluate(k => localStorage.setItem(k, JSON.stringify({
    voices: [{ voiceURI: 'Ghost Voice', name: 'Ghost Voice' }], rate: 1, examMode: false,
  })), KEY);
  await openListening();
  await nextWord();
  assert.ok((await replay()).text, 'still speaks with the default voice when nothing valid is saved');

  assert.deepEqual(errors, []);
  assert.deepEqual(consoleErrors, []);
  await context.close();
  console.log('PASS: Listening multi-voice panel, auto-play voice 1, Replay 1→2→3→1, new word resets, previews, exam mode, Từ chép chính tả source, mobile rows >= 44px, reload persistence, single voice, missing voices skipped.');
} finally {
  await browser?.close();
  await server.close();
}
