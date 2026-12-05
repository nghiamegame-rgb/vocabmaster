// Browser test: spelling highlight (tô nổi bật) also shows in Smart Quiz, Ghép cặp and Listening,
// and still NOT in Dictation / Grammar / Dashboard. Run like the other *-browser tests.
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const tempDir = mkdtempSync(join(tmpdir(), 'vocab-hl-everywhere-vite-'));
const server = await createServer({ cacheDir: join(tempDir, 'cache'), server: { host: '127.0.0.1', port: 0, hmr: false } });
const mk = (id, english, vietnamese, extra = {}) => ({ id, english, vietnamese, annotation: '', wordType: 'Word', level: 2, currentStreak: 0, createdAt: Number(id.slice(1)) + 1, ...extra });
const WORDS = [mk('h1', 'harbour', 'bến cảng', { highlight: '4-7', annotation: 'n' }), mk('h2', 'fare', 'tiền vé'), mk('h3', 'cardboard', 'bìa cứng'), mk('h4', 'folk', 'dân gian')];
const CSS = ['rgb(216, 90, 48)', '900', 'underline', '2px'];
let browser;
try {
  await server.listen();
  const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/503/.test(m.text())) errors.push(m.text()); });
  let snapshot = { protocol: 1, generation: 'hl-all', revision: 0, words: structuredClone(WORDS), tombstones: [], paused: false, ok: true };
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/api/vocab-sync') {
      if (route.request().method() === 'POST') {
        const p = route.request().postDataJSON();
        snapshot = { ...snapshot, words: p.words, tombstones: p.tombstones, requestId: p.requestId, revision: snapshot.revision + 1 };
      }
      return route.fulfill({ json: snapshot });
    }
    if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { ok: false } });
    return route.continue();
  });
  await page.goto(origin);
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('vocabmaster_vocab_sync_v1') || '{}').base?.generation === 'hl-all');

  const style = loc => loc.evaluate(el => { const c = getComputedStyle(el); return [c.color, c.fontWeight, c.textDecorationLine, c.textDecorationThickness]; });
  const only = async (loc, text = 'our') => {
    assert.deepEqual(await loc.locator('.vm-hl').allTextContents(), [text]);
    assert.deepEqual(await style(loc.locator('.vm-hl').first()), CSS);
  };
  const noOverflow = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

  console.log('step: Listening: hint, feedback, fallback image text');
  await page.locator('#nav-tab-listening').click();
  await page.locator('#replay-audio-btn').waitFor();
  let found = false;
  for (let round = 0; round < 40 && !found; round++) {
    for (let i = 0; i < 5; i++) await page.locator('#replay-audio-btn').dispatchEvent('click');
    const hint = page.getByText('💡 Hint:');
    await hint.waitFor();
    const text = await hint.textContent();
    if (text.includes('harbour')) {
      found = true;
      assert.match(text.replace('💡 Hint:', '').trim(), /^harbour\s*\(n\)$/);
      await only(hint);
      // inline-block drops the parent underline run so only the orange 2px line shows
      assert.equal(await hint.locator('.vm-hl').evaluate(el => getComputedStyle(el).display), 'inline-block');
      assert.equal(await page.locator('#listening-type-answer').count(), 1);
      await page.locator('#listening-type-answer').fill('harbour');
      await page.getByText('Excellent!').waitFor();
      await only(page.locator('div:has(> * > span.underline) >> text=Excellent!').locator('..'));
    } else await page.locator('#listening-next-btn').click();
  }
  assert.ok(found, 'harbour came up in Listening');
  // Cards: Vietnamese meaning is behind the eye as before (dots until revealed)
  assert.ok(await page.getByText('• • • • •').count() >= 1 || await page.locator('[id^="listening-card-"]').count() === 4);
  assert.equal(await noOverflow(), true);

  console.log('step: Smart Quiz: options (before/after choosing), answer text; plain words untouched');
  const q = (opts, i, w) => ({ question: 'Từ nào có nghĩa là "bến cảng"?', options: opts, answerIndex: i, explanation: 'x', wordEnglish: w });
  const quiz = [q(['harbour', 'fare', 'cardboard', 'folk'], 0, 'harbour'), q(['fare', 'harbour', 'folk', 'cardboard'], 0, 'fare')];
  await page.locator('#nav-tab-quiz').click();
  await page.locator('#json-paste-textarea').fill(JSON.stringify(quiz));
  await page.locator('#start-quiz-btn').click();
  if (await page.getByText('AI chỉ trả về', { exact: false }).isVisible().catch(() => false)) await page.locator('#start-quiz-btn').click();
  await page.locator('#option-0').waitFor();
  const harbourIdx = await page.locator('[id^="option-"]').evaluateAll(els => els.findIndex(e => e.textContent.includes('harbour')));
  assert.ok(harbourIdx >= 0);
  const opt = page.locator(`#option-${harbourIdx}`);
  await only(opt);
  assert.equal(await page.locator('[id^="option-"] .vm-hl').count(), 1, 'only harbour is marked');
  const labels = await page.locator('[id^="option-"]').evaluateAll(els => els.map(e => e.textContent));
  await opt.click(); // choose (correct or not, whichever the shuffle gives)
  await only(opt);
  assert.equal(await page.locator('[id^="option-"] .vm-hl').count(), 1);
  assert.ok(labels.some(t => t.includes('harbour')), 'text content unchanged');
  await page.waitForTimeout(500);
  // wrong-choice state: next question is "fare"; pick a wrong option; the harbour option must keep the mark
  await page.waitForFunction(() => document.querySelector('#option-0')?.disabled === false, null, { timeout: 12000 });
  assert.equal(await page.locator('[id^="option-"] .vm-hl').count(), 1);
  const wrongIdx = await page.locator('[id^="option-"]').evaluateAll(els => els.findIndex(e => e.textContent.includes('harbour')));
  await page.locator(`#option-${wrongIdx}`).click(); // wrong (answer is fare)
  await only(page.locator(`#option-${wrongIdx}`));
  assert.equal(await page.locator('#quiz-mc-image-slot .vm-hl').count(), 0, 'fare has no mark');

  console.log('step: Ghép cặp: quick (matched card) and flip (face-up card)');
  await page.locator('#nav-tab-match').click();
  await page.locator('#match-start').waitFor();
  await page.locator('#match-pairtype-word-meaning').click();
  await page.locator('#match-pairs-4').click();
  await page.locator('#match-start').click();
  const left = page.locator('[id^="match-card-L-"]');
  await left.first().waitFor();
  const hCard = page.locator('#match-card-L-h1');
  await only(hCard);
  assert.equal(await page.locator('[id^="match-card-"] .vm-hl').count(), 1);
  assert.equal(await hCard.textContent(), 'harbour');
  await hCard.click();
  await page.locator('#match-card-R-h1').click();
  await page.waitForFunction(() => document.querySelector('#match-card-L-h1').dataset.state === 'matched');
  await only(hCard);
  assert.equal(await noOverflow(), true);
  await page.locator('#match-quit').click();
  await page.locator('#match-quit-yes').click();
  await page.locator('#match-start').waitFor();
  await page.locator('#match-mode-flip').click();
  await page.locator('#match-start').click();
  await page.locator('[id^="match-card-"]').first().waitFor();
  const cards = page.locator('[id^="match-card-"]');
  for (let i = 0; i < 8; i++) { await cards.nth(i).click(); if (i % 2) await page.waitForTimeout(1300); }
  // every harbour card that is face up shows the mark; never anything else
  const marks = await page.locator('[id^="match-card-"] .vm-hl').allTextContents();
  assert.ok(marks.every(t => t === 'our'));

  console.log('step: Untouched tabs never show the mark');
  for (const tab of ['dashboard', 'dictation', 'grammar']) {
    await page.locator(`#nav-tab-${tab}`).click();
    await page.waitForTimeout(400);
    assert.equal(await page.locator('.vm-hl').count(), 0, `no highlight in ${tab}`);
  }

  console.log('step: Phone 390px');
  const phone = await browser.newContext({ viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true });
  await phone.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/api/vocab-sync') return route.fulfill({ json: snapshot });
    if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { ok: false } });
    return route.continue();
  });
  const m = await phone.newPage();
  await m.goto(origin);
  await m.waitForFunction(() => JSON.parse(localStorage.getItem('vocabmaster_vocab_sync_v1') || '{}').base?.generation === 'hl-all');
  await m.locator('#nav-tab-quiz').click();
  await m.locator('#json-paste-textarea').fill(JSON.stringify(quiz));
  await m.locator('#start-quiz-btn').click();
  if (await m.getByText('AI chỉ trả về', { exact: false }).isVisible().catch(() => false)) await m.locator('#start-quiz-btn').click();
  await m.locator('#option-0').waitFor();
  assert.equal(await m.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  await m.screenshot({ path: join(tempDir, 'phone-quiz.png') });
  assert.deepEqual(errors, []);
  console.log('vocab-highlight-everywhere browser test: OK');
} finally {
  await browser?.close();
  await server.close();
}
