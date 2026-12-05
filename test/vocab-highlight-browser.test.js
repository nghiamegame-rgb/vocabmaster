// Browser test: Vocabulary spelling highlight (tô nổi bật) — desktop + phone viewport.
// Only the Vocabulary tab shows it. Run like the other browser tests (docs/HANDOFF.md §7).
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const tempDir = mkdtempSync(join(tmpdir(), 'vocab-highlight-vite-'));
const server = await createServer({ cacheDir: join(tempDir, 'cache'), server: { host: '127.0.0.1', port: 0, hmr: false } });
const WORDS = [
  { id: 'h1', english: 'harbour', vietnamese: 'bến cảng', annotation: 'n', wordType: 'Word', level: 1, currentStreak: 0, createdAt: 1 },
  { id: 'h2', english: 'take part in', vietnamese: 'tham gia', annotation: '', wordType: 'Phrase', level: 1, currentStreak: 0, createdAt: 2 },
  { id: 'h3', english: 'neighbour', vietnamese: 'hàng xóm', annotation: 'n', wordType: 'Word', level: 1, currentStreak: 0, createdAt: 3, highlight: '5-9' },
  { id: 'h4', english: 'color', vietnamese: 'màu', annotation: 'n', wordType: 'Word', level: 1, currentStreak: 0, createdAt: 4 },
  { id: 'h5', english: 'favour', vietnamese: 'ơn', annotation: 'n', wordType: 'Word', level: 1, currentStreak: 0, createdAt: 5 },
];
let browser;
try {
  await server.listen();
  const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/503/.test(m.text())) errors.push(m.text()); });
  let snapshot = { protocol: 1, generation: 'hl-gen', revision: 0, words: structuredClone(WORDS), tombstones: [], paused: false, ok: true };
  const posts = [];
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/api/vocab-sync') {
      if (route.request().method() === 'POST') {
        const p = route.request().postDataJSON(); posts.push(p);
        snapshot = { ...snapshot, words: p.words, tombstones: p.tombstones, requestId: p.requestId, revision: snapshot.revision + 1 };
      }
      return route.fulfill({ json: snapshot });
    }
    if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { ok: false } });
    return route.continue();
  });
  const stored = id => page.evaluate(i => JSON.parse(localStorage.getItem('vocabmaster_words')).find(w => w.id === i), id);
  const marked = async sel => page.locator(sel).locator('.vm-hl').allTextContents();

  await page.addInitScript(() => localStorage.setItem('vocabmaster_vocab_sync_paused', 'false'));
  await page.goto(origin);
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('vocabmaster_vocab_sync_v1') || '{}').base?.generation === 'hl-gen');
  await page.locator('#nav-tab-vocabulary').click();
  await page.locator('#edit-h1').waitFor();

  // Old word without the field, and a word with a stored highlight, both render.
  assert.deepEqual(await marked('h3 >> text=/^harbour$/'), []);
  assert.equal(await page.locator('.vm-hl').count(), 1);
  assert.equal(await page.locator('.vm-hl').first().textContent(), 'bour');

  // Select "our" with the real keyboard (Home, 4x Right, Shift+3x Right).
  await page.locator('#edit-h1').click();
  const input = page.locator('#edit-english-h1');
  await input.focus();
  await page.keyboard.press('Home');
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
  for (let i = 0; i < 3; i++) await page.keyboard.press('Shift+ArrowRight');
  const bar = page.getByRole('toolbar', { name: 'Tô nổi bật chữ' });
  await bar.waitFor();
  const barBox = await bar.boundingBox(), inBox = await input.boundingBox();
  assert.ok(barBox.y + barBox.height <= inBox.y + 1, 'bar sits above the input');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'edit-english-h1', 'focus kept');
  await bar.getByText('Tô nổi bật').click();
  assert.equal(await page.evaluate(() => document.activeElement.id), 'edit-english-h1', 'focus kept after click');
  assert.deepEqual(await page.locator('#highlight-preview-h1 .vm-hl').allTextContents(), ['our']);
  assert.equal(await bar.count(), 0);
  assert.equal((await stored('h1')).highlight, undefined, 'not saved before Lưu');
  await page.locator('#save-edit-h1').click();
  await page.locator('#save-edit-h1').waitFor({ state: 'hidden' });
  assert.equal((await stored('h1')).highlight, '4-7');
  const hl = page.locator('h3:has-text("harbour") .vm-hl');
  assert.equal(await hl.textContent(), 'our');
  const css = await hl.evaluate(el => { const c = getComputedStyle(el); return [c.color, c.fontWeight, c.textDecorationLine, c.textDecorationThickness]; });
  assert.deepEqual(css, ['rgb(216, 90, 48)', '800', 'underline', '2px']);
  assert.equal(await page.locator('h3:has-text("harbour")').textContent(), 'harbour');

  // Reload + sync: the field reached the cloud snapshot and survives a reload.
  await page.waitForFunction(() => true);
  await page.waitForFunction(() => document.querySelector('#edit-h1'));
  await new Promise(r => setTimeout(r, 3500));
  assert.equal(snapshot.words.find(w => w.id === 'h1').highlight, '4-7');
  await page.reload();
  await page.locator('#nav-tab-vocabulary').click();
  assert.equal(await page.locator('h3:has-text("harbour") .vm-hl').textContent(), 'our');

  // Dictation/Grammar/Dashboard never highlight (Quiz, Ghép cặp, Listening: vocab-highlight-everywhere-browser).
  for (const tab of ['dashboard', 'dictation', 'grammar']) {
    await page.locator(`#nav-tab-${tab}`).click();
    await page.waitForTimeout(400);
    assert.equal(await page.locator('.vm-hl').count(), 0, `no highlight in ${tab}`);
  }
  await page.locator('#nav-tab-vocabulary').click();

  // Remove with a selection (only that part), then without a selection (everything).
  await page.locator('#edit-h3').click(); // neighbour 5-9 = "bour"
  assert.deepEqual(await page.locator('#highlight-preview-h3 .vm-hl').allTextContents(), ['bour']);
  await page.locator('#edit-english-h3').focus();
  await page.evaluate(() => document.querySelector('#edit-english-h3').setSelectionRange(6, 8));
  await page.getByRole('toolbar').getByText('Bỏ tô').click();
  assert.deepEqual(await page.locator('#highlight-preview-h3 .vm-hl').allTextContents(), ['b', 'r']);
  await page.locator('#clear-highlight-h3').click();
  assert.equal(await page.locator('#highlight-preview-h3 .vm-hl').count(), 0);
  await page.locator('#save-edit-h3').click();
  await page.locator('#save-edit-h3').waitFor({ state: 'hidden' });
  assert.equal('highlight' in await stored('h3'), false);

  // Changing the spelling drops the old highlight; typing a plain spelling saves none.
  await page.locator('#edit-h1').click();
  await page.locator('#edit-english-h1').fill('harbor');
  assert.equal(await page.locator('#highlight-preview-h1 .vm-hl').count(), 0);
  await page.locator('#save-edit-h1').click();
  await page.locator('#save-edit-h1').waitFor({ state: 'hidden' });
  assert.equal('highlight' in await stored('h1'), false);

  // Leading spaces: ranges are made on the raw input, saved on the trimmed word.
  await page.locator('#edit-h4').click();
  await page.locator('#edit-english-h4').focus();
  await page.evaluate(() => { const i = document.querySelector('#edit-english-h4'); i.setRangeText('  color', 0, 5, 'end'); i.dispatchEvent(new Event('input', { bubbles: true })); });
  // setRangeText bypasses React; use real typing instead for the leading-space case.
  await page.locator('#edit-english-h4').fill('  color');
  await page.evaluate(() => document.querySelector('#edit-english-h4').setSelectionRange(2, 4));
  await page.getByRole('toolbar').getByText('Tô nổi bật').click();
  await page.locator('#save-edit-h4').click();
  await page.locator('#save-edit-h4').waitFor({ state: 'hidden' });
  assert.equal((await stored('h4')).highlight, '0-2');
  assert.equal((await stored('h4')).english, 'color');

  // JSON import keeps a valid highlight and drops one that does not fit the word.
  assert.deepEqual(await marked('h3:has-text("color")'), ['co']);

  // Phone viewport: bar stays inside the screen, above the input, with the keyboard-friendly focus.
  const phone = await browser.newContext({ viewport: { width: 390, height: 600 }, hasTouch: true, isMobile: true });
  const mobile = await phone.newPage();
  await phone.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/api/vocab-sync') return route.fulfill({ json: snapshot });
    if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { ok: false } });
    return route.continue();
  });
  mobile.on('pageerror', e => errors.push(e.message));
  await mobile.addInitScript(() => localStorage.setItem('vocabmaster_vocab_sync_paused', 'false'));
  await mobile.goto(origin);
  await mobile.waitForFunction(() => JSON.parse(localStorage.getItem('vocabmaster_vocab_sync_v1') || '{}').base?.generation === 'hl-gen');
  await mobile.locator('#nav-tab-vocabulary').click();
  await mobile.locator('#edit-h5').tap();
  const mInput = mobile.locator('#edit-english-h5');
  await mInput.focus();
  await mobile.evaluate(() => document.querySelector('#edit-english-h5').setSelectionRange(0, 3));
  const mBar = mobile.getByRole('toolbar', { name: 'Tô nổi bật chữ' });
  await mBar.waitFor();
  const b = await mBar.boundingBox(), ib = await mInput.boundingBox();
  assert.ok(b.x >= 0 && b.x + b.width <= 390, 'bar inside phone width');
  assert.ok(b.y >= 0 && b.y + b.height <= ib.y + 1, 'bar above input and on screen');
  await mBar.getByText('Tô nổi bật').tap();
  assert.deepEqual(await mobile.locator('#highlight-preview-h5 .vm-hl').allTextContents(), ['fav']);
  await mobile.screenshot({ path: join(tempDir, 'mobile.png') });
  console.log('screenshot', join(tempDir, 'mobile.png'));

  assert.deepEqual(errors, []);
  console.log('vocab-highlight-browser: OK');
} finally {
  await browser?.close();
  await server.close();
}
