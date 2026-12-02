// Browser test for "Ghép cặp" (Edge + Playwright, zero external network).
// Run: node test/match-game-browser.test.js  (PLAYWRIGHT_MODULE like the other *-browser tests)
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const tempDir = mkdtempSync(join(tmpdir(), 'match-game-vite-'));
const server = await createServer({ cacheDir: join(tempDir, 'cache'), server: { host: '127.0.0.1', port: 0, hmr: false } });

const WORDS = [
  ['resilient', 'kiên cường'], ['collaborate', 'hợp tác'], ['sustainable', 'bền vững'], ['initiate', 'khởi xướng'],
  ['accessible', 'dễ tiếp cận'], ['persevere', 'kiên trì'], ['abundant', 'dồi dào, phong phú và có rất nhiều thứ để dùng trong mọi hoàn cảnh khác nhau của cuộc sống hằng ngày'], ['negligible', 'không đáng kể'],
].map(([english, vietnamese], i) => ({
  id: `w${i}`, english, vietnamese, annotation: '', wordType: 'Word', level: 2, currentStreak: 0, createdAt: 1000 + i,
}));

let browser;
try {
  await server.listen();
  const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));

  let snapshot = { protocol: 1, generation: 'match-gen', revision: 0, words: structuredClone(WORDS), tombstones: [], paused: false, ok: true };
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
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('vocabmaster_vocab_sync_v1') || '{}').base?.generation === 'match-gen');
  const levels = () => page.evaluate(() => Object.fromEntries(JSON.parse(localStorage.getItem('vocabmaster_words')).map(w => [w.english, { level: w.level, streak: w.currentStreak }])));
  const noOverflow = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  const snapshotCards = () => page.locator('[id^="match-card-"]').evaluateAll(els => els.map(e => e.id).join('|'));

  // ── Setup screen ──
  await page.locator('#nav-tab-match').click();
  await page.locator('#match-start').waitFor();
  assert.equal(await page.locator('#nav-tab-flashcard').count(), 0);
  assert.equal(await page.locator('#match-mode-quick').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('#match-pairs-6').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('#match-pairtype-image-word').isDisabled(), true, 'no images -> Hình ↔ Từ disabled');
  await page.locator('#match-image-note').waitFor();
  // Preference persists
  await page.locator('#match-pairs-4').click();
  const prefs = await page.evaluate(() => JSON.parse(localStorage.getItem('vocabmaster_match_prefs')));
  assert.equal(prefs.pairs, 4);

  // ── Quick game: 4 pairs, exactly one wrong pick ──
  await page.locator('#match-start').click();
  await page.locator('#match-left').waitFor();
  assert.equal(await page.locator('[id^="match-card-L-"]').count(), 4);
  const layoutBefore = await snapshotCards();
  const pairs = await page.locator('[id^="match-card-L-"]').evaluateAll(els => els.map(e => e.getAttribute('data-pair')));
  const [a, b] = pairs;
  const before = await levels();
  const wordNames = await page.evaluate(ids => ids.map(id => JSON.parse(localStorage.getItem('vocabmaster_words')).find(w => w.id === id).english), pairs);

  // Wrong pick: left of a with right of b
  await page.locator(`#match-card-L-${a}`).click();
  assert.equal(await page.locator(`#match-card-L-${a}`).getAttribute('aria-pressed'), 'true');
  await page.locator(`#match-card-R-${b}`).click();
  assert.equal(await page.locator('#match-mistakes').textContent(), '1');
  assert.equal(await page.locator(`#match-card-L-${a}`).getAttribute('aria-pressed'), 'false');
  await page.waitForFunction(() => /Chưa đúng/.test(document.querySelector('#match-live').textContent));

  // Right-first order also works; match all 4 pairs
  for (const p of pairs) {
    await page.locator(`#match-card-R-${p}`).click();
    await page.locator(`#match-card-L-${p}`).click();
    // The round must never reshuffle while levels change underneath it
    assert.equal(await snapshotCards(), layoutBefore);
  }
  assert.equal(await page.locator('#match-left').textContent(), '0');

  // Result screen
  await page.locator('#match-retry').waitFor({ timeout: 5000 });
  await page.locator('#match-result-words li').first().waitFor();
  assert.equal(await page.locator('#match-result-words li').count(), 4);
  assert.equal(await page.locator('#match-result-words li[data-wrong="true"]').count(), 2); // a and b
  assert.equal(await page.locator('#match-record-note').count(), 0, 'first game only stores a record');

  // Level writes: a,b once with "wrong" (level down), the others once with "correct" (streak up). L2 -> a,b become L1.
  await page.waitForFunction(({ names }) => {
    const ws = JSON.parse(localStorage.getItem('vocabmaster_words'));
    return ws.filter(w => names.includes(w.english) && w.level === 1).length === 2;
  }, { names: wordNames });
  const after = await levels();
  for (const [i, name] of wordNames.entries()) {
    if (i < 2) assert.equal(after[name].level, 1, `${name} should drop one level`);
    else { assert.equal(after[name].level, before[name].level); assert.equal(after[name].streak, before[name].streak + 1, `${name} streak +1 exactly once`); }
  }
  assert.match(await page.locator('#match-result-words').textContent(), /Xuống cấp/);

  // Retry only the wrong words
  await page.locator('#match-retry').click();
  await page.locator('#match-left').waitFor();
  const retryPairs = await page.locator('[id^="match-card-L-"]').evaluateAll(els => els.map(e => e.getAttribute('data-pair')));
  assert.deepEqual([...retryPairs].sort(), [a, b].sort());
  await page.locator('#match-quit').click();
  await page.locator('#match-quit-yes').click();
  await page.locator('#match-start').waitFor();
  assert.equal((await levels())[wordNames[0]].level, 1, 'abandoning writes nothing');

  // Records stored
  const records = await page.evaluate(() => JSON.parse(localStorage.getItem('vocabmaster_match_records')));
  assert.ok(records['quick-4'].bestScore > 0);

  // ── Flip game does not touch levels ──
  const beforeFlip = await levels();
  await page.locator('#match-mode-flip').click();
  await page.locator('#match-start').click();
  await page.locator('[id^="match-card-"]').first().waitFor();
  assert.equal(await page.locator('[id^="match-card-"]').count(), 8);
  await page.getByText('Chế độ giải trí – không thay đổi cấp độ từ').first().waitFor();
  // one mismatch first (find two cards of different pairs)
  const cards = await page.locator('[id^="match-card-"]').evaluateAll(els => els.map(e => ({ id: e.id, pair: e.getAttribute('data-pair') })));
  const x = cards[0], y = cards.find(c => c.pair !== x.pair);
  await page.locator(`#${x.id}`).click();
  await page.locator(`#${y.id}`).click();
  assert.equal(await page.locator('#match-turns').textContent(), '1');
  await page.waitForFunction(id => document.getElementById(id).getAttribute('data-state') === 'idle', y.id);
  for (const pair of [...new Set(cards.map(c => c.pair))]) {
    const ids = cards.filter(c => c.pair === pair).map(c => c.id);
    await page.locator(`#${ids[0]}`).click();
    await page.locator(`#${ids[1]}`).click();
    await page.waitForTimeout(400);
  }
  await page.locator('#match-setup').waitFor({ timeout: 5000 });
  assert.equal(await page.locator('#match-retry').count(), 0, 'flip has no wrong words');
  assert.deepEqual(await levels(), beforeFlip);
  await page.locator('#match-setup').click();

  // ── Layout 375 / 320: no horizontal scroll, tiles >= 44px, long meaning clamped ──
  await page.locator('#match-mode-quick').click();
  await page.locator('#match-pairs-8').click();
  for (const width of [375, 320]) {
    await page.setViewportSize({ width, height: 700 });
    assert.equal(await noOverflow(), true, `setup overflow at ${width}`);
    await page.locator('#match-mode-quick').click();
    await page.locator('#match-start').click();
    await page.locator('#match-left').waitFor();
    assert.equal(await page.locator('[id^="match-card-L-"]').count(), 8);
    assert.equal(await noOverflow(), true, `quick overflow at ${width}`);
    const heights = await page.locator('[id^="match-card-"]').evaluateAll(els => els.map(e => e.getBoundingClientRect().height));
    assert.ok(Math.min(...heights) >= 44, `tile height ${Math.min(...heights)} at ${width}`);
    assert.equal(await page.locator('[id^="match-card-"][title^="dồi dào"]').count() <= 1, true);
    await page.locator('#match-quit').click();
    await page.locator('#match-quit-yes').click();

    await page.locator('#match-mode-flip').click();
    await page.locator('#match-start').click();
    await page.locator('[id^="match-card-"]').first().waitFor();
    assert.equal(await page.locator('[id^="match-card-"]').count(), 16);
    assert.equal(await noOverflow(), true, `flip overflow at ${width}`);
    const box = await page.locator('ul.grid').boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= width, 'flip grid inside viewport');
    const fh = await page.locator('[id^="match-card-"]').evaluateAll(els => els.map(e => { const r = e.getBoundingClientRect(); return [r.width, r.height]; }));
    assert.ok(fh.every(([w, h]) => w >= 44 && h >= 44), `flip tile size at ${width}`);
    await page.locator('#match-quit').click();
    await page.locator('#match-quit-yes').click();
  }

  assert.deepEqual(errors, []);
  console.log('PASS: Ghép cặp — setup, Nối nhanh level rules, retry, Lật thẻ (no level change), 375/320px layout.');
  await context.close();
} finally {
  await browser?.close();
  await server.close();
}
