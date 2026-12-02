// Browser test: Dictation → "Từ đã lưu": L1–L5 chips, "Chỉ từ khó ⭐" switch, level up after
// enough right answers, star in the list and in practice, kept after reload.
// Real App in disposable Edge contexts; speech faked; no external network (sync answered 503).
// A pass does not prove the real Google Sheet or a real phone.
// Run: node test/dictation-level-star-browser.test.js (PLAYWRIGHT_MODULE as in docs/HANDOFF.md §7)
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';
import { emptyDictationData, saveWord } from '../src/utils/dictationModel.js';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const server = await createServer({
  cacheDir: mkdtempSync(join(tmpdir(), 'level-star-vite-')),
  server: { host: '127.0.0.1', port: 0, hmr: false },
});

/** words: [[word, { level, currentStreak, hardMarked }]] */
function seed(words) {
  let data = emptyDictationData();
  words.forEach(([w], i) => { data = saveWord(data, w, 2000 + i).data; });
  data.words = data.words.map((w, i) => ({ ...w, ...words[i][1], ...(words[i][1].level ? { levelAt: 3000 } : {}), ...('hardMarked' in words[i][1] ? { hardAt: 3000 } : {}) }));
  return { schema: 1, sentences: [], words: data.words };
}

let browser;
try {
  await server.listen();
  const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
  browser = await chromium.launch({ channel: 'msedge', headless: true });

  async function open(data, viewport = { width: 1280, height: 900 }) {
    const context = await browser.newContext({ viewport });
    const errors = [];
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { ok: false, error: 'unconfigured' } });
      return route.continue();
    });
    await context.addInitScript(json => {
      if (!sessionStorage.getItem('seeded')) {
        localStorage.setItem('vocabmaster_dictation_data', json);
        sessionStorage.setItem('seeded', '1');
      }
      window.__spoken = [];
      Object.defineProperty(window, 'speechSynthesis', {
        configurable: true,
        value: {
          getVoices: () => [{ name: 'Test US', lang: 'en-US', voiceURI: 'us' }],
          speak(u) { window.__spoken.push(u.text); setTimeout(() => u.onend?.(), 20); },
          cancel() {},
        },
      });
      window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
    }, JSON.stringify(data));
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(origin);
    await gotoWords(page);
    return { context, page, errors };
  }
  async function gotoWords(page) {
    await page.locator('#nav-tab-dictation').click();
    await page.locator('#dictation-section-words').click();
    await page.evaluate(() => { window.__spoken.length = 0; });
  }
  const stored = page => page.evaluate(() => Object.fromEntries(JSON.parse(localStorage.getItem('vocabmaster_dictation_data')).words
    .map(w => [w.id, { level: w.level ?? 1, streak: w.currentStreak ?? 0, hard: w.hardMarked === true }])));
  const choose = (page, word) => page.getByRole('button', { name: `Choose ${word}`, exact: true });
  /** Waits for a new question after `since` utterances and returns the word read. */
  async function nextWord(page, since) {
    await page.waitForFunction(n => !document.getElementById('dictation-practice-feedback') && window.__spoken.length > n, since);
    return page.evaluate(() => window.__spoken.at(-1));
  }
  const spoken = page => page.evaluate(() => window.__spoken.length);

  // ── Chips and star switch filter the pool ──
  {
    const { context, page, errors } = await open(seed([
      ['apple', {}], ['banana', { level: 2, hardMarked: true }], ['cherry', { level: 3, currentStreak: 1 }], ['date', { hardMarked: false }],
    ]));
    await page.waitForFunction(() => window.__spoken.length >= 1);
    const chip = v => page.locator(`#dictation-practice-level-${v}`);
    assert.match(await chip('all').innerText(), /All Levels\s*\(4\)/);
    assert.match(await chip(1).innerText(), /L1 New\s*\(2\)/);
    assert.match(await chip(2).innerText(), /L2 Familiar\s*\(1\)/);
    assert.match(await chip(3).innerText(), /L3 Learning\s*\(1\)/);
    assert.match(await chip(5).innerText(), /L5 Mastered\s*\(0\)/);
    assert.match(await page.locator('#dictation-practice-filters').innerText(), /Chỉ từ khó ⭐\s*1 từ/);

    let since = await spoken(page);
    await chip(2).click();
    assert.equal(await chip(2).getAttribute('aria-pressed'), 'true');
    assert.equal(await nextWord(page, since), 'banana');
    for (let i = 0; i < 3; i++) {
      since = await spoken(page);
      await page.locator('#dictation-practice-next').click();
      assert.equal(await nextWord(page, since), 'banana', 'only L2 words are asked');
    }
    since = await spoken(page);
    await chip(1).click();
    for (let i = 0; i < 4; i++) {
      assert.ok(['apple', 'date'].includes(await nextWord(page, since)), 'only L1 words (missing level = L1)');
      since = await spoken(page);
      await page.locator('#dictation-practice-next').click();
    }
    // L1 + hard: no word matches → message; clearing restores everything.
    await page.locator('#dictation-practice-hard').click();
    await page.locator('#dictation-practice-nomatch').waitFor();
    await chip('all').click();
    since = await spoken(page);
    for (let i = 0; i < 3; i++) {
      assert.equal(await nextWord(page, since), 'banana', 'star switch: only starred words');
      since = await spoken(page);
      await page.locator('#dictation-practice-next').click();
    }
    // Phone: chips and switch are at least 44 px tall.
    await page.setViewportSize({ width: 375, height: 800 });
    for (const sel of ['#dictation-practice-level-all', '#dictation-practice-level-3', '#dictation-practice-hard']) {
      const box = await page.locator(sel).boundingBox();
      assert.ok(box.height >= 44, `${sel} is ${box.height}px tall`);
    }
    assert.deepEqual(errors, []);
    await context.close();
    console.log('  ✓ level chips and star switch filter the pool');
  }

  // ── Right answers move L1 → L2; star in practice and in the list; reload keeps both ──
  {
    const { context, page, errors } = await open(seed([['apple', {}], ['banana', { level: 3 }]]));
    await page.waitForFunction(() => window.__spoken.length >= 1);
    let since = await spoken(page);
    await page.locator('#dictation-practice-level-1').click();
    assert.equal(await nextWord(page, since), 'apple');
    assert.equal(await page.locator('#dictation-practice-star').count(), 0, 'no star before answering (would reveal the word)');
    assert.equal(await page.locator('#dictation-practice-level-badge').count(), 0);
    await choose(page, 'apple').click();
    await page.locator('#dictation-practice-feedback').waitFor();
    assert.equal(await page.locator('#dictation-practice-level-badge').innerText(), 'L1');
    assert.deepEqual((await stored(page)).apple, { level: 1, streak: 1, hard: false });
    // Star the word being heard.
    const star = page.locator('#dictation-practice-star');
    assert.equal(await star.getAttribute('aria-pressed'), 'false');
    assert.equal(await star.getAttribute('aria-label'), 'Đánh dấu từ khó: apple');
    await star.click();
    assert.equal(await star.getAttribute('aria-pressed'), 'true');
    assert.equal((await stored(page)).apple.hard, true);
    since = await spoken(page);
    await page.locator('#dictation-practice-next').click();
    assert.equal(await nextWord(page, since), 'apple');
    await choose(page, 'apple').click();
    await page.locator('#dictation-practice-feedback').waitFor();
    assert.equal(await page.locator('#dictation-practice-level-badge').innerText(), 'L2', 'threshold 2 reached');
    assert.deepEqual((await stored(page)).apple, { level: 2, streak: 0, hard: true });
    await page.locator('#dictation-practice-nomatch').waitFor(); // no L1 word left
    assert.match(await page.locator('#dictation-practice-level-2').innerText(), /\(1\)/);

    // A wrong answer drops a level.
    await page.locator('#dictation-practice-clear').click();
    since = await spoken(page);
    await page.locator('#dictation-practice-level-3').click();
    assert.equal(await nextWord(page, since), 'banana');
    await choose(page, 'apple').click();
    await page.locator('#dictation-practice-feedback').waitFor();
    assert.equal(await page.locator('#dictation-practice-level-badge').innerText(), 'L2');
    assert.deepEqual((await stored(page)).banana, { level: 2, streak: 0, hard: false });

    // List: badge and star per card.
    await page.locator('#dictation-words-view-list').click();
    const bananaStar = page.getByRole('button', { name: 'Đánh dấu từ khó: banana', exact: true });
    await bananaStar.click();
    await page.getByRole('button', { name: 'Bỏ đánh dấu từ khó: banana', exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Bỏ đánh dấu từ khó: banana' }).getAttribute('aria-pressed'), 'true');
    const appleOff = page.getByRole('button', { name: 'Bỏ đánh dấu từ khó: apple', exact: true });
    await appleOff.click();
    await page.getByRole('button', { name: 'Đánh dấu từ khó: apple', exact: true }).waitFor();
    assert.match(await page.locator('#dictation-word-apple').innerText(), /L2/);
    const raw = await page.evaluate(() => JSON.parse(localStorage.getItem('vocabmaster_dictation_data')).words.find(w => w.id === 'apple'));
    assert.equal(raw.hardMarked, false, 'unstar is stored as false, not removed');
    assert.ok(raw.hardAt > 0);

    await page.reload();
    await gotoWords(page);
    assert.deepEqual(await stored(page), { apple: { level: 2, streak: 0, hard: false }, banana: { level: 2, streak: 0, hard: true } });
    await page.locator('#dictation-words-view-list').click();
    assert.equal(await page.getByRole('button', { name: 'Bỏ đánh dấu từ khó: banana' }).getAttribute('aria-pressed'), 'true');
    assert.equal(await page.getByRole('button', { name: 'Đánh dấu từ khó: apple' }).getAttribute('aria-pressed'), 'false');
    assert.match(await page.locator('#dictation-word-banana').innerText(), /L2/);
    await page.locator('#dictation-words-view-listen').click();
    assert.match(await page.locator('#dictation-practice-level-2').innerText(), /\(2\)/);
    assert.match(await page.locator('#dictation-practice-filters').innerText(), /Chỉ từ khó ⭐\s*1 từ/);
    assert.equal(await page.evaluate(() => localStorage.getItem('vocabmaster_words') ?? '[]'), '[]', 'main vocabulary untouched');
    assert.deepEqual(errors, []);
    await context.close();
    console.log('  ✓ level up, level down, star in practice and list, kept after reload');
  }
  console.log('PASS: Dictation level + star.');
} finally {
  await browser?.close();
  await server.close();
}
