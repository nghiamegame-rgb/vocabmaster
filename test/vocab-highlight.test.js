// Pure logic of the Vocabulary spelling highlight. Run: node test/vocab-highlight.test.js
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizeHighlight, addHighlight, removeHighlight, highlightSegments } from '../src/utils/vocabHighlight.js';

test('add merges overlapping and touching ranges, clamps and drops junk', () => {
  assert.equal(addHighlight('', 7, 4, 7), '4-7');
  assert.equal(addHighlight('1-2,5-7', 7, 2, 5), '1-7');
  assert.equal(addHighlight('1-3', 7, 2, 6), '1-6');
  assert.equal(normalizeHighlight('5-7,1-2', 7), '1-2,5-7');
  assert.equal(normalizeHighlight('4-99', 7), '4-7');
  assert.equal(normalizeHighlight('abc,3-3,9-12,-1', 7), '');
  assert.equal(normalizeHighlight(undefined, 7), '');
});
test('remove: selection splits ranges, no selection clears all', () => {
  assert.equal(removeHighlight('1-7', 7, 3, 5), '1-3,5-7');
  assert.equal(removeHighlight('1-3,5-7', 7, 0, 7), '');
  assert.equal(removeHighlight('1-3,5-7', 7, 3, 5), '1-3,5-7');
  assert.equal(removeHighlight('1-3,5-7', 7, 4, 4), '');
});
test('segments cover the whole text exactly', () => {
  const segs = highlightSegments('harbour', '4-7');
  assert.deepEqual(segs, [{ text: 'harb', on: false }, { text: 'our', on: true }]);
  assert.equal(highlightSegments('a<b>&', '1-4').map(s => s.text).join(''), 'a<b>&');
  assert.deepEqual(highlightSegments('abc', ''), [{ text: 'abc', on: false }]);
});

import vm from 'node:vm';
import fs from 'node:fs';
import { normalizeWordInput } from '../src/utils/vocabWord.js';

test('import keeps a fitting highlight, drops a bad one, old rows unchanged', () => {
  const base = { english: 'harbour', vietnamese: 'x' };
  assert.equal(normalizeWordInput({ ...base, highlight: '4-7' }).word.highlight, '4-7');
  assert.equal(normalizeWordInput({ ...base, highlight: '4-99' }).word.highlight, '4-7');
  const bad = normalizeWordInput({ ...base, highlight: 5 });
  assert.equal('highlight' in bad.word, false);
  assert.deepEqual(bad.adjusted, ['highlight']);
  assert.equal('highlight' in normalizeWordInput(base).word, false);
});
test('Apps Script accepts a string highlight, old rows, and rejects other types', () => {
  const ctx = vm.createContext({ Set, JSON, Number, Object, Error });
  vm.runInContext(fs.readFileSync('google-apps-script.js', 'utf8'), ctx);
  const check = w => { try { ctx.vocabValidate({ protocol: 1, generation: 'g', revision: 0, words: [w], tombstones: [] }); return 'ok'; } catch (e) { return e.message; } };
  assert.equal(check({ id: 'a', english: 'x', vietnamese: 'y', highlight: '0-1' }), 'ok');
  assert.equal(check({ id: 'a', english: 'x', vietnamese: 'y' }), 'ok');
  assert.equal(check({ id: 'a', english: 'x', vietnamese: 'y', highlight: 5 }), 'invalid_field');
});
