// Real App + Edge: the Claude (~6.0) copy buttons sit beside the old ones; the old buttons keep copying the old prompt.
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');

const fixture = {
  vocabmaster_words: JSON.stringify(['purchase', 'take into account'].map((english, i) => ({ id: `w${i}`, english, annotation: '', vietnamese: 'PRIVATE', level: 1, currentStreak: 0 }))),
  vocabmaster_grammar_saved: JSON.stringify([{ schemaVersion: 2, type: 'sentence-analysis', savedId: 's-1', sentence: 'They purchase books.', topic: 'Tenses',
    vietnameseSentence: 'Họ mua sách.', grammarPoints: [{ category: 'Tenses', phrase: 'purchase', explanation: 'Giải thích.' }], readingItems: [] }]),
};
const server = await createServer({ cacheDir: mkdtempSync(join(tmpdir(), 'grammar-claude-vite-')), server: { host: '127.0.0.1', port: 0, hmr: false } });
let browser;
try {
  await server.listen();
  const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
  browser = await chromium.launch(process.env.PLAYWRIGHT_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH, headless: true } : { channel: 'msedge', headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 1000 }, acceptDownloads: true });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { ok: false } });
    return route.continue();
  });
  await page.addInitScript(data => {
    for (const [key, value] of Object.entries(data)) localStorage.setItem(key, value);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async text => { window.copied = text; } } });
  }, fixture);
  await page.goto(origin);
  await page.locator('#nav-tab-grammar').click();
  await page.locator('#grammar-topic-picker').click();
  await page.locator('[data-topic="Subject-Verb Agreement"] button').click();
  const before = await page.evaluate(() => JSON.stringify(localStorage));

  const oldBtn = page.getByRole('button', { name: 'Copy Prompt', exact: true });
  const claudeBtn = page.getByRole('button', { name: 'Sao chép prompt cho Claude (~6 điểm)', exact: true });
  await oldBtn.click();
  const oldPrompt = await page.evaluate(() => window.copied);
  await page.getByRole('button', { name: 'Đã copy!', exact: true }).waitFor();
  await claudeBtn.click();
  const claudePrompt = await page.evaluate(() => window.copied);
  await page.getByRole('button', { name: 'Đã copy prompt Claude!', exact: true }).waitFor();
  assert.ok(oldPrompt.startsWith('TOPIC: Subject-Verb Agreement\nCOUNT: 10\n'));
  assert.ok(oldPrompt.includes('about 5.0–5.5') && oldPrompt.includes("'Từ mới B1:'"), 'old prompt unchanged');
  assert.ok(claudePrompt.includes('VSTEP about 6.0, lower B2') && claudePrompt.includes("'Từ mới B2:'"));
  assert.equal(claudePrompt.split('\n').slice(0, 3).join('\n'), oldPrompt.split('\n').slice(0, 3).join('\n'), 'same topic/count/batch');
  assert.ok(claudePrompt.includes('["take into account",0]') && !claudePrompt.includes('PRIVATE'));
  assert.ok(claudePrompt.includes('Read both lists.') && !claudePrompt.includes('Open and read both sheets'));
  await page.getByRole('button', { name: 'Xem prompt', exact: true }).click();
  assert.equal(await page.locator('pre').innerText(), oldPrompt, 'Xem prompt still shows old prompt');

  // Excel package: Claude button copies the workbook variant for the same file.
  const panel = page.getByTestId('grammar-export');
  await panel.getByRole('checkbox').check();
  const [file] = await Promise.all([page.waitForEvent('download'), panel.getByRole('button', { name: 'Xuất Excel + Prompt', exact: true }).click()]);
  await panel.getByRole('button', { name: 'Copy Prompt Excel', exact: true }).click();
  assert.equal(await page.evaluate(() => window.copied), await panel.locator('#grammar-excel-prompt').inputValue());
  await panel.getByRole('button', { name: 'Sao chép prompt cho Claude (~6 điểm)', exact: true }).click();
  await panel.getByText('Đã copy prompt Claude (~6 điểm)', { exact: false }).waitFor();
  const excelClaude = await page.evaluate(() => window.copied);
  assert.ok(excelClaude.includes(`ATTACHED WORKBOOK: ${file.suggestedFilename()}`) && excelClaude.includes('Open and read both sheets'));
  assert.ok(excelClaude.startsWith('TOPIC: Subject-Verb Agreement\nCOUNT: 10\n') && excelClaude.includes("'Từ mới B2:'"));

  assert.equal(await page.evaluate(() => JSON.stringify(localStorage)), before, 'copy buttons write nothing to localStorage');
  for (const width of [1280, 375, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `no overflow at ${width}`);
  }
  assert.deepEqual(errors, []);
  console.log('grammar-claude-prompt-browser: all checks passed');
} finally {
  await browser?.close();
  await server.close();
}
