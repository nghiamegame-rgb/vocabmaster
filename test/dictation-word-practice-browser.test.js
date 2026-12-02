// Browser test: Dictation → "Từ đã lưu" → listening practice with text cards, filters,
// counters saved and synced to the (simulated) Sheet, small word counts, phones.
// Real App in disposable Edge contexts; speech faked; no external network. A pass does
// not prove real voices or the real Google Sheet. Run: node test/dictation-word-practice-browser.test.js
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';
import { dictationBackend } from './helpers/dictation-backend.js';
import { emptyDictationData, addLesson, saveWord, recordWordListen } from '../src/utils/dictationModel.js';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const shots = process.env.WORD_PRACTICE_SCREENSHOT_DIR || '';
if (shots) mkdirSync(shots, { recursive: true });
const server = await createServer({
  cacheDir: mkdtempSync(join(tmpdir(), 'word-practice-vite-')),
  server: { host: '127.0.0.1', port: 0, hmr: false },
});

/** Saved-word data: lessons { title, words }, plus listen results to record. */
function seed(lessons, results = []) {
  let data = emptyDictationData();
  lessons.forEach(({ title, words }, i) => {
    data = addLesson(data, { title, items: [{ english: words.join(' ') }], now: 1000 + i, lessonId: `L${i}` }).data;
    words.forEach((word, j) => { data = saveWord(data, word, 2000 + i * 100 + j).data; });
  });
  for (const [id, ok] of results) data = recordWordListen(data, id, ok, 'dev_seeded');
  return { schema: 1, sentences: data.sentences, words: data.words };
}

let browser;
try {
  await server.listen();
  const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
  browser = await chromium.launch({ channel: 'msedge', headless: true });

  async function open(data, { viewport = { width: 1280, height: 900 }, backend = null, mobile = false } = {}) {
    const context = await browser.newContext({ viewport, ...(mobile ? { isMobile: true, hasTouch: true } : {}) });
    const errors = [];
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname === '/api/dictation-sync' && backend) {
        const request = route.request();
        const body = request.method() === 'POST'
          ? backend.context.doPost({ postData: { contents: JSON.stringify({ ...JSON.parse(request.postData()), secret: 'test-secret' }) } })
          : backend.get();
        return route.fulfill({ status: body.ok ? 200 : 409, json: JSON.parse(JSON.stringify(body)) });
      }
      if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { ok: false, error: 'unconfigured' } });
      return route.continue();
    });
    await context.addInitScript(json => {
      if (json && !sessionStorage.getItem('seeded')) {
        localStorage.setItem('vocabmaster_dictation_data', json);
        sessionStorage.setItem('seeded', '1');
      }
      window.__spoken = [];
      Object.defineProperty(window, 'speechSynthesis', {
        configurable: true,
        value: {
          getVoices: () => [{ name: 'Test US', lang: 'en-US', voiceURI: 'us' }, { name: 'Test UK', lang: 'en-GB', voiceURI: 'uk' }],
          speak(u) { window.__spoken.push({ text: u.text, rate: u.rate, voice: u.voice?.name }); setTimeout(() => u.onend?.(), 20); },
          cancel() {},
        },
      });
      window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
    }, data ? JSON.stringify(data) : '');
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(origin);
    await page.locator('#nav-tab-dictation').click();
    await page.locator('#dictation-section-words').click();
    // The sentence screen may have read a sentence before we left it; count from here.
    await page.evaluate(() => { window.__spoken.length = 0; });
    return { context, page, errors };
  }

  const cards = page => page.locator('[id^="dictation-card-"]:not([id^="dictation-card-star-"])');
  const stored = page => page.evaluate(() => Object.fromEntries(JSON.parse(localStorage.getItem('vocabmaster_dictation_data')).words.map(w => [
    w.id, Object.values(w.listen || {}).reduce((s, c) => [s[0] + (c.correct || 0), s[1] + (c.wrong || 0)], [0, 0]),
  ])));
  const spokenCount = page => page.evaluate(() => window.__spoken.length);
  const lastSpoken = page => page.evaluate(() => window.__spoken.at(-1));
  /** Waits for a new question (feedback gone, a new utterance after `since`). */
  async function nextQuestion(page, since) {
    await page.waitForFunction(n => !document.getElementById('dictation-practice-feedback') && window.__spoken.length > n, since);
    return (await lastSpoken(page)).text;
  }
  const choose = (page, word) => page.getByRole('button', { name: `Choose ${word}`, exact: true });
  /** Waits until the group line says the filtered pool has n words ("… · n từ tất cả"). */
  const poolSize = (page, n) => page.locator('#dictation-practice-group', { hasText: new RegExp(`· ${n} từ tất cả$`) }).waitFor();

  // ── 0 saved words: guidance only ──
  {
    const { context, page, errors } = await open(null);
    assert.equal(await page.locator('#dictation-words-view-listen').getAttribute('aria-selected'), 'true', 'opens in practice mode');
    assert.match(await page.locator('#dictation-practice-empty').innerText(), /Trong Luyện nghe, khi một từ mở, bấm biểu tượng lưu/);
    assert.equal(await page.locator('#dictation-practice-reminder').count(), 0, 'reminder hidden on empty state');
    assert.equal(await cards(page).count(), 0);
    await page.waitForTimeout(700);
    assert.equal(await spokenCount(page), 0);
    assert.deepEqual(errors, []);
    await context.close();
    console.log('  ✓ no saved words');
  }

  // ── Main flow: 6 words in two lessons, one already heard wrong ──
  {
    const data = seed(
      [{ title: 'Bài 1', words: ['weather', 'coffee', 'ticket'] }, { title: 'Bài 2', words: ['museum', 'airport', 'breakfast'] }],
      [['weather', false], ['coffee', true], ['ticket', true], ['museum', true]],
    );
    const backend = dictationBackend();
    const { context, page, errors } = await open(data, { backend });
    await page.waitForFunction(() => window.__spoken.length >= 1);
    let word = (await lastSpoken(page)).text;
    assert.equal((await lastSpoken(page)).rate, 0.9);
    assert.equal(await cards(page).count(), 4);
    assert.equal(await page.locator('#voice-settings-toggle').count(), 1, 'one voice button');
    assert.equal(await page.locator('#dictation-words-autofocus-toggle').count(), 1);
    await page.getByText('0 played', { exact: true }).waitFor();
    await page.getByText('Which word do you hear…').waitFor();
    assert.equal(await page.locator('#dictation-practice-input').getAttribute('placeholder'), 'Or type the word here…');
    // Text only: no image, level badge or eye button in the cards.
    for (let i = 0; i < 4; i++) {
      const card = cards(page).nth(i);
      assert.equal(await card.locator('img').count(), 0);
      assert.equal((await card.innerText()).trim(), (await card.getAttribute('aria-label')).slice('Choose '.length));
      assert.ok((await card.boundingBox()).height >= 96);
    }
    assert.equal(await page.locator('[id^="toggle-meaning-"]').count(), 0);
    assert.equal(await page.locator('#toggle-all-meanings-btn').count(), 0);
    if (shots) await page.screenshot({ path: join(shots, 'practice-1280.png'), fullPage: true });

    // Wrong choice: only the asked word gets a "wrong".
    let before = await stored(page);
    const wrongCard = page.locator(`[id^="dictation-card-"]:not([id^="dictation-card-star-"]):not([aria-label="Choose ${word}"])`).first();
    const wrongWord = (await wrongCard.getAttribute('aria-label')).slice(7);
    let since = await spokenCount(page);
    await wrongCard.click();
    assert.match(await page.locator('#dictation-practice-feedback').innerText(), new RegExp(`Wrong\\. The answer was\\s*${word}`));
    assert.equal(await choose(page, word).getAttribute('data-state'), 'correct');
    assert.equal(await choose(page, wrongWord).getAttribute('data-state'), 'wrong');
    assert.equal(await page.locator('#dictation-practice-replay').isDisabled(), true);
    assert.equal(await page.locator('#dictation-practice-input').count(), 0);
    let after = await stored(page);
    assert.deepEqual(after[word], [before[word][0], before[word][1] + 1]);
    assert.deepEqual(after[wrongWord], before[wrongWord]);
    await page.getByText('1 played', { exact: true }).waitFor();
    await page.getByText('0%', { exact: true }).waitFor();

    // Auto-advance, then a right choice with the keyboard (Enter on the card).
    const second = await nextQuestion(page, since);
    assert.notEqual(second, word, 'not the same word twice in a row');
    before = await stored(page);
    since = await spokenCount(page);
    await choose(page, second).focus();
    await page.keyboard.press('Enter');
    assert.match(await page.locator('#dictation-practice-feedback').innerText(), new RegExp(`Excellent! You heard\\s*${second}`));
    after = await stored(page);
    assert.deepEqual(after[second], [before[second][0] + 1, before[second][1]]);
    await page.getByText('50%', { exact: true }).waitFor();

    // Typing the word submits by itself; replay repeats the same voice; hint after 5.
    word = await nextQuestion(page, since);
    const first = await lastSpoken(page);
    for (let i = 0; i < 5; i++) await page.locator('#dictation-practice-replay').click();
    assert.deepEqual(await lastSpoken(page), first, 'replay: same word, voice and speed');
    await page.getByText('💡 Hint:', { exact: false }).waitFor();
    before = await stored(page);
    since = await spokenCount(page);
    await page.locator('#dictation-practice-input').pressSequentially(word.toUpperCase());
    await page.locator('#dictation-practice-feedback').waitFor();
    assert.deepEqual((await stored(page))[word], [before[word][0] + 1, before[word][1]]);

    // Keyboard toggle off: the next word does not take the focus.
    await nextQuestion(page, since);
    await page.waitForFunction(() => document.activeElement?.id === 'dictation-practice-input');
    await page.locator('#dictation-words-autofocus-toggle').click();
    assert.equal(await page.evaluate(() => localStorage.getItem('vocabmaster_listening_autofocus')), 'off');
    since = await spokenCount(page);
    await page.locator('#dictation-practice-next').click();
    await nextQuestion(page, since);
    await page.waitForTimeout(300);
    assert.notEqual(await page.evaluate(() => document.activeElement?.id), 'dictation-practice-input');

    // The same counters reach the Sheet through the existing sync.
    await page.locator('#dictation-sync-status[data-status="ok"]').waitFor({ timeout: 15000 });
    const sheet = backend.sheets.get('Từ vựng');
    const totals = await stored(page);
    for (let row = 2; row <= 7; row++) {
      const [shown, , , , right, wrong] = sheet.getRange(row, 1, 1, 6).getValues()[0];
      assert.deepEqual([right, wrong], totals[shown], `Sheet counters for ${shown}`);
    }

    // Lesson filter is removed (words are no longer tied to lessons).
    assert.equal(await page.locator('#dictation-practice-lesson').count(), 0);

    // "Chỉ từ hay nghe sai": only words with a wrong count are asked.
    await page.locator('#dictation-practice-wrong').click();
    const wrongIds = Object.entries(await stored(page)).filter(([, c]) => c[1] > 0).map(([id]) => id);
    await poolSize(page, wrongIds.length);
    since = await spokenCount(page);
    await page.locator('#dictation-practice-next').click();
    assert.ok(wrongIds.includes(await nextQuestion(page, since)));
    assert.equal(await cards(page).count(), 4, 'still 4 choices with a narrow filter');
    await page.locator('#dictation-practice-wrong').click();

    // The list keeps search and delete; leaving practice stops the questions.
    await page.locator('#dictation-words-view-list').click();
    await page.locator('#dictation-word-weather').waitFor();
    assert.equal(await page.locator('#voice-settings-toggle').count(), 1);
    const quiet = await spokenCount(page);
    await page.waitForTimeout(2200);
    assert.equal(await spokenCount(page), quiet);
    await page.locator('#dictation-word-search').fill('airp');
    // Search matches only the word itself (not source sentence or lesson title).
    assert.equal(await page.locator('li[id^="dictation-word-"]').count(), 1);
    await page.locator('#dictation-word-search').fill('');
    await page.getByRole('button', { name: 'Xoá từ airport' }).click();
    await page.locator('#dictation-word-airport').waitFor({ state: 'detached' });
    await page.locator('#dictation-words-view-listen').click();
    await poolSize(page, 5);
    for (let i = 0; i < 6; i++) {
      assert.equal(await choose(page, 'airport').count(), 0, 'removed word is neither asked nor offered');
      await page.locator('#dictation-practice-next').click();
    }
    assert.equal(await page.evaluate(() => localStorage.getItem('vocabmaster_words') ?? '[]'), '[]', 'main vocabulary untouched');
    assert.deepEqual(errors, []);
    await context.close();
    console.log('  ✓ practice, counters, Sheet sync, filters, list');
  }

  // ── "Chưa luyện": answering the last new word shows its result, then the empty message ──
  {
    const data = seed([{ title: 'Bài', words: ['river', 'bridge', 'garden', 'market', 'station'] }],
      [['river', true], ['bridge', true], ['garden', false], ['market', true]]);
    const { context, page, errors } = await open(data);
    await page.locator('#dictation-practice-new').click();
    await poolSize(page, 1);
    await page.waitForFunction(() => window.__spoken.at(-1)?.text === 'station');
    assert.equal(await cards(page).count(), 4, 'wrong choices come from the other saved words');
    await choose(page, 'station').click();
    await page.waitForTimeout(700);
    assert.match(await page.locator('#dictation-practice-feedback').innerText(), /Excellent/, 'result stays visible');
    await page.locator('#dictation-practice-nomatch').waitFor();
    assert.equal(await page.locator('#dictation-practice-new').getAttribute('aria-pressed'), 'true', 'still there to switch off');
    assert.deepEqual((await stored(page)).station, [1, 0]);
    const since = await spokenCount(page);
    await page.locator('#dictation-practice-clear').click();
    await page.waitForFunction(n => window.__spoken.length > n, since);
    assert.equal(await cards(page).count(), 4);
    assert.equal(await page.locator('#dictation-practice-new').count(), 0, 'filter hidden when nothing is new');
    await page.getByText('1 played', { exact: true }).waitFor();
    assert.deepEqual(errors, []);
    await context.close();
    console.log('  ✓ never-practised filter');
  }

  // ── Legacy words with sentence/lessonTitle still load, never show sentence/lesson in list, search by word only ──
  {
    const legacy = {
      schema: 1,
      sentences: [],
      words: [
        { id: 'lantern', word: 'lantern', sentenceId: 'L0_0', sentence: 'Carry a bright lantern tonight.', lessonTitle: 'Bài cũ 99', savedAt: 1000, updatedAt: 1000 },
        { id: 'harbor', word: 'harbor', sentenceId: '', sentence: '', lessonTitle: '', savedAt: 2000, updatedAt: 2000 },
      ],
    };
    const { context, page, errors } = await open(legacy);
    await page.locator('#dictation-words-view-list').click();
    await page.locator('#dictation-word-lantern').waitFor();
    const cardText = await page.locator('#dictation-word-lantern').innerText();
    assert.match(cardText, /lantern/);
    assert.ok(!cardText.includes('Carry a bright'), 'legacy sentence is hidden in list');
    assert.ok(!cardText.includes('Bài cũ 99'), 'legacy lesson title is hidden in list');
    await page.locator('#dictation-word-search').fill('Carry');
    await page.getByText('Không có từ khớp').waitFor();
    await page.locator('#dictation-word-search').fill('lant');
    assert.equal(await page.locator('li[id^="dictation-word-"]').count(), 1);
    assert.deepEqual(errors, []);
    await context.close();
    console.log('  ✓ legacy words with sentence/lesson hidden in list; search by word only');
  }

  // ── 1 and 2 words, nothing wrong yet ──
  for (const words of [['hello'], ['hello', 'world']]) {
    const data = seed([{ title: 'Bài', words }]);
    data.words.forEach(w => { w.lessonTitle = ''; });
    const { context, page, errors } = await open(data);
    await page.waitForFunction(() => window.__spoken.length >= 1);
    assert.equal(await cards(page).count(), words.length);
    assert.equal(await page.locator('#dictation-practice-lesson').count(), 0, 'no lesson names → filter hidden');
    assert.equal(await page.locator('#dictation-practice-wrong').count(), 0, 'nothing wrong yet → filter hidden');
    assert.equal(await page.locator('#dictation-practice-new').count(), 1);
    // Typing works, and a repeated single word is asked (and read) again.
    for (let round = 1; round <= 3; round++) {
      const asked = (await lastSpoken(page)).text;
      const since = await spokenCount(page);
      await page.locator('#dictation-practice-input').fill(asked);
      await page.getByText(`${round} played`, { exact: true }).waitFor();
      await nextQuestion(page, since);
    }
    assert.equal(Object.values(await stored(page)).reduce((s, c) => s + c[0], 0), 3);
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`  ✓ ${words.length} saved word(s)`);
  }

  // ── Mask toggle, star button on cards, and "Đã thuộc" (master) button ──
  {
    const data = seed([{ title: 'Bài 1', words: ['problem', 'customer', 'ice-cream', "don't", 'go'] }]);
    const { context, page, errors } = await open(data);
    const consoleErrors = [];
    page.on('console', msg => { if (msg.type() === 'error' && !/status of 503/.test(msg.text())) consoleErrors.push(msg.text()); });
    await page.waitForFunction(() => window.__spoken.length >= 1);

    // Mask default: OFF (full words shown, button says "Ẩn chữ").
    const maskBtn = page.locator('#dictation-practice-mask-toggle');
    assert.equal(await maskBtn.getAttribute('aria-pressed'), 'false');
    assert.equal((await maskBtn.innerText()).trim(), 'Ẩn chữ');
    const beforeMaskTexts = await cards(page).allInnerTexts();
    const beforeMaskSizes = await cards(page).evaluateAll(els => els.map(el => el.querySelector('span.relative').className));
    const expectedMask = w => w.replace(/\p{L}[\p{L}\p{M}]*/gu, run => {
      const ch = run.match(/\p{L}\p{M}*/gu);
      return !ch || ch.length <= 2 ? run : ch[0] + '•'.repeat(ch.length - 2) + ch[ch.length - 1];
    });

    // Turn mask ON: all 4 cards display masked text + masked aria-label, same size class, persisted in LocalStorage.
    await maskBtn.click();
    assert.equal(await maskBtn.getAttribute('aria-pressed'), 'true');
    assert.equal((await maskBtn.innerText()).trim(), 'Hiện chữ');
    assert.equal(await page.evaluate(() => localStorage.getItem('vocabmaster_dictation_words_masked')), 'on');
    for (let i = 0; i < 4; i++) {
      const card = cards(page).nth(i);
      const masked = expectedMask(beforeMaskTexts[i].trim());
      assert.equal((await card.innerText()).trim(), masked);
      assert.equal(await card.getAttribute('aria-label'), `Choose ${masked}`);
      assert.equal(await card.locator('span.relative').getAttribute('class'), beforeMaskSizes[i], 'font size class stays based on real word');
    }

    // Hint after 5 replays still reveals the real word; answering reveals all 4 cards in full.
    const askedWord = (await lastSpoken(page)).text;
    for (let i = 0; i < 5; i++) await page.locator('#dictation-practice-replay').click();
    await page.getByText(`💡 Hint: ${askedWord}`, { exact: false }).waitFor();
    let since = await spokenCount(page);
    await page.getByRole('button', { name: `Choose ${expectedMask(askedWord)}`, exact: true }).click();
    await page.locator('#dictation-practice-feedback').waitFor();
    for (let i = 0; i < 4; i++) {
      const card = cards(page).nth(i);
      assert.equal((await card.innerText()).trim(), beforeMaskTexts[i].trim(), 'all 4 cards reveal full word after answer');
    }

    // Next question re-masks while toggle remains ON; reload remembers mask ON.
    await nextQuestion(page, since);
    const nextReal = (await lastSpoken(page)).text;
    await page.getByRole('button', { name: `Choose ${expectedMask(nextReal)}`, exact: true }).waitFor();
    await page.reload();
    await page.locator('#nav-tab-dictation').click();
    await page.locator('#dictation-section-words').click();
    await page.waitForFunction(() => window.__spoken.length >= 1);
    assert.equal(await maskBtn.getAttribute('aria-pressed'), 'true', 'mask preference survives reload');
    assert.equal((await maskBtn.innerText()).trim(), 'Hiện chữ');
    await maskBtn.click();
    assert.equal(await maskBtn.getAttribute('aria-pressed'), 'false');
    assert.equal(await page.evaluate(() => localStorage.getItem('vocabmaster_dictation_words_masked')), 'off');

    // Star button on each card: sibling (not nested inside card button), does not pick answer, syncs with banner star.
    const star0 = page.locator('#dictation-card-star-0');
    assert.equal(await star0.evaluate(el => el.closest('[id^="dictation-card-"]:not([id^="dictation-card-star-"])')), null, 'star is not nested inside card button');
    assert.equal(await star0.getAttribute('aria-pressed'), 'false');
    await star0.click();
    assert.equal(await star0.getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('#dictation-practice-feedback').count(), 0, 'clicking star does not select answer');
    await page.getByText('0 played', { exact: true }).waitFor();

    // Answer the current word and check disabled card's star stays clickable & full opacity, and syncs with banner star.
    const currentWord = (await lastSpoken(page)).text;
    const currentIdx = await cards(page).evaluateAll((els, w) => els.findIndex(el => el.getAttribute('aria-label') === `Choose ${w}`), currentWord);
    const disabledIdx = currentIdx === 0 ? 1 : 0;
    await page.locator(`#dictation-card-${currentIdx}`).click();
    await page.locator('#dictation-practice-feedback').waitFor();
    const disabledStar = page.locator(`#dictation-card-star-${disabledIdx}`);
    assert.equal(await page.locator(`#dictation-card-${disabledIdx}`).getAttribute('data-state'), 'disabled');
    assert.equal(await disabledStar.evaluate(el => getComputedStyle(el).opacity), '1', 'star on disabled card is not dimmed');
    const wasStarred = (await disabledStar.getAttribute('aria-pressed')) === 'true';
    await disabledStar.click();
    assert.equal(await disabledStar.getAttribute('aria-pressed'), String(!wasStarred), 'star works after answering on disabled card');

    // Sync between card star and banner star for the answered word.
    const correctCardStar = page.locator(`#dictation-card-star-${currentIdx}`);
    const bannerStar = page.locator('#dictation-practice-star');
    const initialStar = (await correctCardStar.getAttribute('aria-pressed')) === 'true';
    assert.equal(await bannerStar.getAttribute('aria-pressed'), String(initialStar));
    await correctCardStar.click();
    assert.equal(await correctCardStar.getAttribute('aria-pressed'), String(!initialStar));
    assert.equal(await bannerStar.getAttribute('aria-pressed'), String(!initialStar), 'card star syncs with banner star');
    await bannerStar.click();
    assert.equal(await correctCardStar.getAttribute('aria-pressed'), String(initialStar), 'banner star syncs back to card star');

    // Unstarring the only starred word while "Chỉ từ khó ⭐" is ON: no error, current question stays until next, then nomatch.
    await page.evaluate(() => {
      const d = JSON.parse(localStorage.getItem('vocabmaster_dictation_data'));
      d.words.forEach((w, i) => { w.hardMarked = i === 0; w.hardAt = 5000; });
      localStorage.setItem('vocabmaster_dictation_data', JSON.stringify(d));
    });
    await page.reload();
    await page.locator('#nav-tab-dictation').click();
    await page.locator('#dictation-section-words').click();
    await page.locator('#dictation-practice-hard').click();
    await poolSize(page, 1);
    await page.waitForFunction(() => window.__spoken.at(-1)?.text === 'problem');
    const hardIdx = await cards(page).evaluateAll((els, w) => els.findIndex(el => el.getAttribute('aria-label') === `Choose ${w}`), 'problem');
    await page.locator(`#dictation-card-star-${hardIdx}`).click();
    assert.equal(await page.locator(`#dictation-card-star-${hardIdx}`).getAttribute('aria-pressed'), 'false');
    assert.equal(await page.locator('#dictation-practice-nomatch').count(), 0, 'current question stays until advancing');
    await page.locator('#dictation-practice-next').click();
    await page.locator('#dictation-practice-nomatch').waitFor();

    // Fresh reload for "Đã thuộc": clean 5-word group, updates counter, never repeats in group, never touches store.
    await page.reload();
    await page.locator('#nav-tab-dictation').click();
    await page.locator('#dictation-section-words').click();
    await page.evaluate(() => { window.__spoken.length = 0; });
    await page.waitForFunction(() => window.__spoken.length >= 1);
    const masterBtn = page.locator('#dictation-practice-master');
    assert.equal(await masterBtn.getAttribute('title'), 'Đã thuộc từ này: trong nhóm hiện tại chỉ xuất hiện 1 lần (→)');
    await page.locator('#dictation-practice-group', { hasText: 'xong 0/5 từ' }).waitFor();
    const beforeMasterRaw = await page.evaluate(() => localStorage.getItem('vocabmaster_dictation_data'));
    const masteredWord = (await lastSpoken(page)).text;
    since = await spokenCount(page);
    await masterBtn.click();
    const afterMasterWord = await nextQuestion(page, since);
    assert.notEqual(afterMasterWord, masteredWord);
    await page.locator('#dictation-practice-group', { hasText: 'xong 1/5 từ' }).waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem('vocabmaster_dictation_data')), beforeMasterRaw, 'Đã thuộc does not touch store');
    await page.getByText('0 played', { exact: true }).waitFor();

    // Finish the remaining 12 picks of group 1 (4 other words * 3 passes): masteredWord must not appear again in group 1.
    const seenRest = [afterMasterWord];
    for (let i = 0; i < 11; i++) {
      assert.notEqual(seenRest.at(-1), masteredWord, 'mastered word never returns in current group');
      since = await spokenCount(page);
      await page.locator('#dictation-practice-next').click();
      seenRest.push(await nextQuestion(page, since));
    }
    assert.ok(!seenRest.includes(masteredWord), 'Skip works and mastered word stayed out of group 1');
    assert.deepEqual(errors, []);
    assert.deepEqual(consoleErrors, []);
    await context.close();
    console.log('  ✓ mask toggle, card stars, hardOnly unstar, and Đã thuộc');
  }

  // ── Reminder banner, keep-typing focus, and customizable keyboard shortcuts ──
  {
    const data = seed([{ title: 'Bài 1', words: ['weather', 'coffee', 'ticket', 'museum', 'airport'] }]);
    const { context, page, errors } = await open(data);
    const consoleErrors = [];
    page.on('console', msg => { if (msg.type() === 'error' && !/status of 503/.test(msg.text())) consoleErrors.push(msg.text()); });
    await page.waitForFunction(() => window.__spoken.length >= 1);

    // (a) Reminder shows on mount, dismisses with "Đã nhớ" (not stored in LocalStorage), reappears after switching views or tabs.
    const reminder = page.locator('#dictation-practice-reminder');
    await reminder.waitFor();
    assert.equal(await reminder.getAttribute('role'), 'note');
    assert.match(await reminder.innerText(), /Nhớ làm: ① Nghe\s+② Gõ từ\s+③ Đọc to theo 1–2 lần/);
    const keysBeforeDismiss = await page.evaluate(() => Object.keys(localStorage).sort());
    await page.locator('#dictation-practice-reminder-dismiss').click();
    assert.equal(await reminder.count(), 0, 'reminder hidden after clicking Đã nhớ');
    assert.deepEqual(await page.evaluate(() => Object.keys(localStorage).sort()), keysBeforeDismiss, 'dismiss state not saved in LocalStorage');
    await page.locator('#dictation-words-view-list').click();
    await page.locator('#dictation-word-weather').waitFor();
    await page.locator('#dictation-words-view-listen').click();
    await reminder.waitFor();
    await page.locator('#dictation-practice-reminder-dismiss').click();
    assert.equal(await reminder.count(), 0);
    await page.locator('#nav-tab-vocabulary').click();
    await page.locator('#nav-tab-dictation').click();
    await page.locator('#dictation-section-words').click();
    await reminder.waitFor();

    // (b) Keep focus in typing input when clicking Replay / mask / star; do NOT force focus when input is not focused.
    await page.waitForFunction(() => window.__spoken.length >= 1);
    const input = page.locator('#dictation-practice-input');
    await input.focus();
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'dictation-practice-input');
    let since = await spokenCount(page);
    await page.locator('#dictation-practice-replay').click();
    await page.waitForFunction(n => window.__spoken.length > n, since);
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'dictation-practice-input', 'Replay keeps cursor in input');
    await page.locator('#dictation-practice-mask-toggle').click();
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'dictation-practice-input', 'Mask toggle keeps cursor in input');
    await page.locator('#dictation-practice-mask-toggle').click();
    await page.locator('#dictation-card-star-0').click();
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'dictation-practice-input', 'Card star keeps cursor in input');
    await page.locator('#dictation-card-star-0').click();

    // When input is NOT focused, clicking Replay must NOT focus the input.
    await input.evaluate(el => el.blur());
    assert.notEqual(await page.evaluate(() => document.activeElement?.id), 'dictation-practice-input');
    since = await spokenCount(page);
    await page.locator('#dictation-practice-replay').click();
    await page.waitForFunction(n => window.__spoken.length > n, since);
    assert.notEqual(await page.evaluate(() => document.activeElement?.id), 'dictation-practice-input', 'Replay does not steal/force focus when input was blurred');

    // VoiceSettings and filter buttons still receive focus normally.
    await input.focus();
    await page.locator('#dictation-practice-level-all').click();
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'dictation-practice-level-all', 'filter button receives focus normally');
    await input.focus();
    await page.locator('#voice-settings-toggle').click();
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'voice-settings-toggle', 'VoiceSettings toggle receives focus normally');
    await page.locator('#voice-settings-toggle').click();

    // Button titles include the new plain-key shortcut labels.
    assert.equal(await page.locator('#dictation-practice-replay').getAttribute('title'), 'Nghe lại (Enter)');
    assert.match(await page.locator('#dictation-card-star-0').getAttribute('title'), /\(1\)$/);
    assert.match(await page.locator('#dictation-practice-mask-toggle').getAttribute('title'), /\(↑\)$/);
    assert.match(await page.locator('#dictation-practice-master').getAttribute('title'), /\(→\)$/);
    assert.match(await page.locator('#dictation-practice-next').getAttribute('title'), /\(↓\)$/);

    // (c) All default plain-key shortcuts work while cursor stays in input, and normal typing is unobstructed.
    await input.focus();
    await input.pressSequentially('ab');
    assert.equal(await input.inputValue(), 'ab', 'plain letter typing works normally');
    await input.fill('');

    // Replay: Enter (keeps cursor in input, does not submit or alter input).
    since = await spokenCount(page);
    await page.keyboard.press('Enter');
    await page.waitForFunction(n => window.__spoken.length > n, since);
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'dictation-practice-input');
    assert.equal(await input.inputValue(), '');

    // Stars 1..4: plain digits 1..4 toggle aria-pressed on matching card star AND do NOT type digits into input.
    for (let i = 0; i < 4; i++) {
      const star = page.locator(`#dictation-card-star-${i}`);
      const before = await star.getAttribute('aria-pressed');
      await page.keyboard.press(`Digit${i + 1}`);
      assert.equal(await star.getAttribute('aria-pressed'), before === 'true' ? 'false' : 'true', `key ${i + 1} toggles star ${i}`);
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'dictation-practice-input');
      assert.equal(await input.inputValue(), '', `digit ${i + 1} is not typed into input`);
    }

    // Shift+1 ("!") must NOT match plain "1".
    {
      const star0 = page.locator('#dictation-card-star-0');
      const before = await star0.getAttribute('aria-pressed');
      await page.keyboard.press('Shift+Digit1');
      assert.equal(await star0.getAttribute('aria-pressed'), before, 'Shift+1 does not trigger star 1');
      await input.fill('');
    }

    // (d) Holding a key (repeat: true) does not toggle the star repeatedly.
    {
      const star0 = page.locator('#dictation-card-star-0');
      const before = await star0.getAttribute('aria-pressed');
      await page.evaluate(() => {
        const target = document.getElementById('dictation-practice-input');
        for (let k = 0; k < 3; k++) {
          target.dispatchEvent(new KeyboardEvent('keydown', {
            key: '1', code: 'Digit1', repeat: true, bubbles: true, cancelable: true,
          }));
        }
      });
      assert.equal(await star0.getAttribute('aria-pressed'), before, 'repeat keydown events are ignored');
    }

    // Mask toggle: ArrowUp (↑)
    const maskBtn = page.locator('#dictation-practice-mask-toggle');
    assert.equal(await maskBtn.getAttribute('aria-pressed'), 'false');
    await page.keyboard.press('ArrowUp');
    assert.equal(await maskBtn.getAttribute('aria-pressed'), 'true', 'ArrowUp turns mask on');
    await page.keyboard.press('ArrowUp');
    assert.equal(await maskBtn.getAttribute('aria-pressed'), 'false', 'ArrowUp turns mask off');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'dictation-practice-input');

    // Focusing a button and pressing Enter activates ONLY that button, NOT Replay.
    {
      const spokenBeforeBtnEnter = await spokenCount(page);
      await maskBtn.focus();
      await page.keyboard.press('Enter');
      await page.waitForTimeout(100);
      assert.equal(await maskBtn.getAttribute('aria-pressed'), 'true', 'Enter on focused button activates the button');
      assert.equal(await spokenCount(page), spokenBeforeBtnEnter, 'Enter on focused button does NOT trigger Replay');
      await page.keyboard.press('Enter');
      assert.equal(await maskBtn.getAttribute('aria-pressed'), 'false');
      await input.focus();
    }

    // Master: ArrowRight (→) marks word mastered (xong 1/5 từ) and advances.
    await page.locator('#dictation-practice-group', { hasText: 'xong 0/5 từ' }).waitFor();
    since = await spokenCount(page);
    await page.keyboard.press('ArrowRight');
    await nextQuestion(page, since);
    await page.locator('#dictation-practice-group', { hasText: 'xong 1/5 từ' }).waitFor();

    // Skip / Next: ArrowDown (↓) advances to next word.
    const wordBeforeSkip = (await lastSpoken(page)).text;
    since = await spokenCount(page);
    await page.keyboard.press('ArrowDown');
    const wordAfterSkip = await nextQuestion(page, since);
    assert.notEqual(wordAfterSkip, wordBeforeSkip, 'ArrowDown advances to next word');

    // Replay shortcut (Enter) does NOT fire after the question is answered.
    await choose(page, wordAfterSkip).click();
    await page.locator('#dictation-practice-feedback').waitFor();
    const spokenAfterAnswer = await spokenCount(page);
    await page.evaluate(() => document.activeElement?.blur?.());
    await page.keyboard.press('Enter');
    await page.waitForTimeout(150);
    assert.equal(await spokenCount(page), spokenAfterAnswer, 'Replay shortcut disabled after answering');
    // Wait for next round to start cleanly.
    await nextQuestion(page, spokenAfterAnswer);

    // (e) Customize shortcuts via <details> panel: reject letter/disallowed/duplicate/forbidden, Esc cancels,
    //     assign plain key ("/") and Ctrl/Alt combo ("Alt+W"), persist in v2 key across reload, Reset restores plain defaults.
    const details = page.locator('#dictation-word-shortcuts');
    assert.equal(await details.getAttribute('open'), null, 'shortcuts panel collapsed by default');
    await page.locator('#dictation-word-shortcuts-summary').click();
    assert.notEqual(await details.getAttribute('open'), null, 'shortcuts panel opens on click');

    // Start editing toggleMask, verify prompt, test Esc cancels cleanly.
    await page.locator('#dictation-shortcut-edit-toggleMask').click();
    await page.locator('#dictation-shortcut-prompt-toggleMask').waitFor();
    const promptText = await page.locator('#dictation-shortcut-prompt-toggleMask').innerText();
    assert.equal(promptText, 'Nhấn MỘT phím (số, mũi tên, Enter, / ; [ ] \\ = `) — không cần Ctrl/Alt. Esc để hủy.');
    assert.doesNotMatch(promptText, /tổ hợp/);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#dictation-shortcut-prompt-toggleMask').count(), 0);
    assert.equal(await page.locator('#dictation-shortcut-kbd-toggleMask').innerText(), '↑');

    // Reject plain letter, disallowed plain key (Space), duplicate (1), and browser-forbidden combos (Ctrl+T, F5).
    await page.locator('#dictation-shortcut-edit-toggleMask').click();
    await page.keyboard.press('KeyK');
    assert.equal(await page.locator('#dictation-shortcut-error').innerText(), 'Chữ cái sẽ bị gõ vào ô. Hãy chọn số, mũi tên hoặc Enter, hoặc bấm vào một phím bên dưới.');
    // The error sits inside the row being changed (not at the bottom of the panel), and the row stays in change mode.
    assert.equal(await page.locator('#dictation-shortcut-row-toggleMask #dictation-shortcut-error[role="alert"]').count(), 1);
    assert.equal(await page.locator('#dictation-shortcut-prompt-toggleMask').count(), 1, 'still changing after a refused key');
    await page.keyboard.press('Space');
    assert.match(await page.locator('#dictation-shortcut-row-toggleMask #dictation-shortcut-error').innerText(), /^Phím cách không dùng làm phím tắt được\./);
    assert.equal(await page.locator('#dictation-shortcut-prompt-toggleMask').count(), 1, 'Space (keyup) does not press the Hủy button');
    await page.keyboard.press('Digit1');
    assert.match(await page.locator('#dictation-shortcut-error').innerText(), /Sao ô 1/);
    await page.evaluate(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 't', code: 'KeyT', ctrlKey: true, bubbles: true, cancelable: true }));
    });
    assert.equal(await page.locator('#dictation-shortcut-error').innerText(), 'Phím này trình duyệt đã dùng');
    await page.evaluate(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F5', code: 'F5', bubbles: true, cancelable: true }));
    });
    assert.equal(await page.locator('#dictation-shortcut-error').innerText(), 'Phím này trình duyệt đã dùng');

    // Assign valid new plain key "/" to toggleMask.
    await page.keyboard.press('Slash');
    assert.equal(await page.locator('#dictation-shortcut-error').count(), 0);
    assert.equal(await page.locator('#dictation-shortcut-kbd-toggleMask').innerText(), '/');
    assert.match(await maskBtn.getAttribute('title'), /\(\/\)$/);

    // Also verify Ctrl/Alt combos (Alt+W) are still assignable.
    await page.locator('#dictation-shortcut-edit-master').click();
    await page.keyboard.press('Alt+KeyW');
    assert.equal(await page.locator('#dictation-shortcut-error').count(), 0);
    assert.equal(await page.locator('#dictation-shortcut-kbd-master').innerText(), 'Alt + W');

    // Old plain key ArrowUp does nothing; new plain key "/" toggles mask without typing "/" into input.
    await input.focus();
    assert.equal(await maskBtn.getAttribute('aria-pressed'), 'false');
    await page.keyboard.press('ArrowUp');
    assert.equal(await maskBtn.getAttribute('aria-pressed'), 'false', 'old shortcut no longer triggers');
    await page.keyboard.press('Slash');
    assert.equal(await maskBtn.getAttribute('aria-pressed'), 'true', 'new plain shortcut triggers');
    assert.equal(await input.inputValue(), '', 'custom plain shortcut is not typed into input');
    await page.keyboard.press('Slash');
    assert.equal(await maskBtn.getAttribute('aria-pressed'), 'false');

    // Verify stored under v2 key and survives reload; legacy v1 key is ignored.
    assert.ok(await page.evaluate(() => Boolean(localStorage.getItem('vocabmaster_dictation_word_keys_v2'))));
    await page.evaluate(() => {
      localStorage.setItem('vocabmaster_dictation_word_keys', JSON.stringify({ toggleMask: 'Alt+H' }));
    });
    await page.reload();
    await page.locator('#nav-tab-dictation').click();
    await page.locator('#dictation-section-words').click();
    await page.waitForFunction(() => window.__spoken.length >= 1);
    assert.match(await page.locator('#dictation-practice-mask-toggle').getAttribute('title'), /\(\/\)$/);
    await page.locator('#dictation-practice-input').focus();
    await page.keyboard.press('Slash');
    assert.equal(await page.locator('#dictation-practice-mask-toggle').getAttribute('aria-pressed'), 'true', 'custom shortcut survives reload');
    await page.keyboard.press('Slash');

    // (f) Shortcuts do NOT run when focused inside another input/select field.
    await page.locator('#voice-settings-toggle').click();
    await page.locator('#voice-settings-panel').waitFor();
    const rateInput = page.locator('#voice-settings-panel input[type="range"]').first();
    await rateInput.focus();
    await page.keyboard.press('Slash');
    assert.equal(await page.locator('#dictation-practice-mask-toggle').getAttribute('aria-pressed'), 'false', 'plain shortcut ignored inside another field');
    await page.keyboard.press('Alt+KeyW');
    assert.equal(await page.locator('#dictation-practice-group').innerText().then(t => t.includes('xong 0/5')), true, 'Ctrl/Alt shortcut ignored inside another field');
    await page.locator('#voice-settings-toggle').click();

    // (g) One plain key changes a shortcut at once: real keys, the on-screen key row, input-method events.
    {
      const rowKbd = id => page.locator(`#dictation-shortcut-kbd-${id}`).innerText();
      const choice = (id, key) => page.locator(`#dictation-shortcut-choices-${id} [data-shortcut-choice="${key}"]`);
      if (await details.getAttribute('open') === null) await page.locator('#dictation-word-shortcuts-summary').click();

      // Real key "5" → assigned, change mode closes, <kbd> updates.
      await page.locator('#dictation-shortcut-edit-next').click();
      await page.keyboard.press('Digit5');
      assert.equal(await page.locator('#dictation-shortcut-prompt-next').count(), 0);
      assert.equal(await rowKbd('next'), '5');
      // Real ArrowLeft.
      await page.locator('#dictation-shortcut-edit-next').click();
      await page.keyboard.press('ArrowLeft');
      assert.equal(await rowKbd('next'), '←');

      // On-screen key row: keys used by another action are disabled with a note; a click assigns at once.
      await page.locator('#dictation-shortcut-edit-next').click();
      const keyRow = page.locator('#dictation-shortcut-choices-next');
      assert.equal(await keyRow.locator('[data-shortcut-choice]').count(), 22, '0–9, Enter, 4 arrows, / ; [ ] \\ = `');
      assert.equal(await choice('next', '1').isDisabled(), true, '1 is "Sao ô 1"');
      assert.match(await choice('next', '1').innerText(), /đang dùng cho Sao ô 1/);
      assert.equal(await choice('next', 'Enter').isDisabled(), true);
      assert.equal(await choice('next', 'ArrowLeft').isDisabled(), false, 'its own key stays selectable');
      for (const b of await keyRow.locator('[data-shortcut-choice]').all()) assert.ok((await b.boundingBox()).height >= 44);
      await choice('next', '7').click();
      assert.equal(await page.locator('#dictation-shortcut-prompt-next').count(), 0);
      assert.equal(await rowKbd('next'), '7');

      // New key runs "Bỏ qua", the old ones do not.
      await input.focus();
      let since = await spokenCount(page);
      await page.keyboard.press('ArrowLeft');
      await page.keyboard.press('ArrowDown');
      await page.waitForTimeout(400);
      assert.equal(await spokenCount(page), since, 'old keys ← / ↓ no longer skip');
      await page.keyboard.press('Digit7');
      await nextQuestion(page, since);
      assert.equal(await input.inputValue(), '', '7 is not typed into the box');

      // Input-method (Telex/VNI) events while changing: key "Process" read from code.
      const ime = init => page.evaluate(i => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...i })), init);
      await page.locator('#dictation-shortcut-edit-star3').click();
      await ime({ key: 'Process', code: 'KeyH', keyCode: 229 });
      assert.match(await page.locator('#dictation-shortcut-row-star3 #dictation-shortcut-error').innerText(), /^Chữ cái sẽ bị gõ vào ô/);
      await ime({ key: 'Process', code: '', keyCode: 229 });
      assert.equal(await page.locator('#dictation-shortcut-row-star3 #dictation-shortcut-error').innerText(),
        'Không đọc được phím này. Hãy chuyển bộ gõ sang tiếng Anh hoặc bấm vào một phím bên dưới.');
      await ime({ key: 'Process', code: 'Digit5', keyCode: 229 });
      assert.equal(await page.locator('#dictation-shortcut-prompt-star3').count(), 0);
      assert.equal(await rowKbd('star3'), '5');
      await page.locator('#dictation-shortcut-edit-toggleMask').click();
      await ime({ key: 'Process', code: 'Enter', keyCode: 229 });
      assert.match(await page.locator('#dictation-shortcut-row-toggleMask #dictation-shortcut-error').innerText(), /Nghe lại/, 'Enter read from code (taken by Nghe lại)');
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('#dictation-shortcut-prompt-toggleMask').count(), 0, 'Esc cancels');
      assert.equal(await rowKbd('toggleMask'), '/');

      // Main shortcuts under an input method: not composing → runs by code; composing → never.
      await input.focus();
      const star3 = () => page.evaluate(() => {
        const id = document.getElementById('dictation-card-3')?.getAttribute('aria-label')?.replace('Choose ', '').toLowerCase();
        return JSON.parse(localStorage.getItem('vocabmaster_dictation_data')).words.find(w => w.id === id)?.hardMarked === true;
      });
      const before = await star3();
      await ime({ key: 'Process', code: 'Digit5', keyCode: 229, isComposing: true });
      assert.equal(await star3(), before, 'composing: no shortcut');
      since = await spokenCount(page);
      await ime({ key: 'Process', code: 'Digit7', keyCode: 229, isComposing: true });
      await page.waitForTimeout(400);
      assert.equal(await spokenCount(page), since, 'composing: no skip');
      await ime({ key: 'Process', code: 'Digit5', keyCode: 229 });
      assert.equal(await star3(), !before, 'Process + Digit5 (not composing) runs "Sao ô 4"');
      await ime({ key: 'Process', code: 'Digit5', keyCode: 229 });
      assert.equal(await star3(), before);

      // Kept after reload.
      await page.reload();
      await page.locator('#nav-tab-dictation').click();
      await page.locator('#dictation-section-words').click();
      await page.waitForFunction(() => window.__spoken.length >= 1);
      assert.equal(await page.locator('#dictation-shortcut-kbd-next').textContent(), '7');
      assert.equal(await page.locator('#dictation-shortcut-kbd-star3').textContent(), '5');
    }

    // Reset to defaults restores plain-key defaults (ArrowUp, ArrowRight, etc.) and clears legacy key.
    await page.locator('#dictation-word-shortcuts-summary').click();
    await page.locator('#dictation-shortcuts-reset').click();
    assert.equal(await page.locator('#dictation-shortcut-kbd-toggleMask').innerText(), '↑');
    assert.equal(await page.locator('#dictation-shortcut-kbd-master').innerText(), '→');
    assert.equal(await page.locator('#dictation-shortcut-kbd-replay').innerText(), 'Enter');
    assert.match(await page.locator('#dictation-practice-mask-toggle').getAttribute('title'), /\(↑\)$/);
    assert.equal(await page.evaluate(() => localStorage.getItem('vocabmaster_dictation_word_keys')), null, 'legacy key cleaned up on write');
    await page.locator('#dictation-practice-input').focus();
    await page.keyboard.press('Slash');
    assert.equal(await page.locator('#dictation-practice-mask-toggle').getAttribute('aria-pressed'), 'false');
    await page.keyboard.press('ArrowUp');
    assert.equal(await page.locator('#dictation-practice-mask-toggle').getAttribute('aria-pressed'), 'true');
    await page.keyboard.press('ArrowUp');

    assert.deepEqual(errors, []);
    assert.deepEqual(consoleErrors, []);
    await context.close();
    console.log('  ✓ reminder, keep-typing focus, and customizable shortcuts');
  }

  // ── Phones ──
  for (const width of [375, 320]) {
    const data = seed([{ title: 'Bài rất dài để thử trên màn hình nhỏ của điện thoại', words: ['internationalisation', 'responsibilities', 'a', 'environmentally-friendly'] }]);
    const { context, page, errors } = await open(data, { viewport: { width, height: 780 }, mobile: true });
    const consoleErrors = [];
    page.on('console', msg => { if (msg.type() === 'error' && !/status of 503/.test(msg.text())) consoleErrors.push(msg.text()); });
    await cards(page).first().waitFor();
    await page.locator('#voice-settings-toggle').click();
    await page.locator('#voice-settings-panel').waitFor();
    await page.locator('#voice-settings-toggle').click();
    await page.locator('#dictation-word-shortcuts-summary').click();
    const m = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      cards: [...document.querySelectorAll('[id^="dictation-card-"]:not([id^="dictation-card-star-"])')].map(c => {
        const box = c.getBoundingClientRect(); const text = c.querySelector('span.relative').getBoundingClientRect();
        return { fits: text.left >= box.left && text.right <= box.right, height: box.height, width: box.width };
      }),
      targets: [
        '#dictation-practice-reminder-dismiss',
        '#dictation-practice-master',
        '#dictation-practice-mask-toggle',
        '#dictation-card-star-0',
        '#dictation-shortcut-edit-replay',
        '#dictation-shortcuts-reset',
      ].map(sel => {
        const r = document.querySelector(sel).getBoundingClientRect();
        return { sel, h: r.height, w: r.width };
      }),
      focused: document.activeElement?.id,
    }));
    assert.ok(m.overflow <= 0, `${width}px: page overflows by ${m.overflow}px`);
    assert.equal(m.cards.length, 4);
    for (const c of m.cards) assert.ok(c.fits && c.height >= 96 && c.width >= 110, `${width}px: ${JSON.stringify(c)}`);
    for (const t of m.targets) assert.ok(t.h >= 44, `${width}px: ${t.sel} height ${t.h}px < 44px`);
    assert.notEqual(m.focused, 'dictation-practice-input', 'phone default: keyboard stays closed');
    // Change mode with the on-screen key row and an error open: still no sideways scrolling, keys ≥ 44 px.
    await page.locator('#dictation-shortcut-edit-master').click();
    await page.locator('#dictation-shortcut-choices-master [data-shortcut-choice="Enter"]').waitFor();
    await page.locator('#dictation-shortcut-edit-master').press('h');
    await page.locator('#dictation-shortcut-row-master #dictation-shortcut-error').waitFor();
    const picker = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      keys: [...document.querySelectorAll('#dictation-shortcut-choices-master [data-shortcut-choice]')].map(b => {
        const r = b.getBoundingClientRect(); return { h: r.height, w: r.width, right: r.right };
      }),
    }));
    assert.ok(picker.overflow <= 0, `${width}px: change mode overflows by ${picker.overflow}px`);
    for (const k of picker.keys) assert.ok(k.h >= 44 && k.w >= 44 && k.right <= width, `${width}px key ${JSON.stringify(k)}`);
    await page.locator('#dictation-shortcut-choices-master [data-shortcut-choice="9"]').tap();
    assert.equal(await page.locator('#dictation-shortcut-kbd-master').innerText(), '9', 'tap on a key assigns it');
    if (shots) { await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(300); await page.screenshot({ path: join(shots, `practice-${width}.png`), fullPage: true }); }
    assert.deepEqual(errors, []);
    assert.deepEqual(consoleErrors, []);
    await context.close();
    console.log(`  ✓ ${width}px`);
  }
  console.log('PASS: Dictation saved-word listening practice.');
} finally { await browser?.close(); await server.close(); }
