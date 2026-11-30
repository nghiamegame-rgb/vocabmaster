// Dictation → Từ đã lưu → "Nhập từ (JSON từ AI)". Run: node test/dictation-word-import.test.js
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseWordImport, MAX_IMPORT_WORDS } from '../src/utils/dictationWordImport.js';
import { emptyDictationData, saveWord, saveWords } from '../src/utils/dictationModel.js';

// Shape returned by the VSTEP Owl "AI Words" prompt.
const OWL = [
  { vocabulary: 'tip', typeOfWord: 'n', transcribed: '/tɪp/', viWord: 'mẹo', sentenceSample: 'Here is a useful tip.',
    quiz: { multipleChoice: { question: "What does 'tip' mean?", options: ['mẹo', 'a', 'b', 'c'], correctAnswer: 0 } },
    collocations: [{ vocabulary: 'useful tip', viWord: 'mẹo hữu ích' }] },
  { vocabulary: "Let's", typeOfWord: 'phrase', viWord: 'hãy cùng' },
  { vocabulary: "Don’t", typeOfWord: 'v', viWord: 'đừng' },
  { vocabulary: 'go to bed', typeOfWord: 'phrase', viWord: 'đi ngủ' },
];

test('keeps only the English word of each AI item, in order', () => {
  const r = parseWordImport(JSON.stringify(OWL, null, 2));
  assert.deepEqual(r.errors, []);
  assert.equal(r.format, 'json');
  assert.deepEqual(r.words, ['tip', "Let's", "Don't", 'go to bed']); // collocations are not imported
});

test('accepts chatbot extras: fences, text around the array, trailing commas, curly quotes', () => {
  assert.deepEqual(parseWordImport('Kết quả:\n```json\n' + JSON.stringify(OWL) + '\n```').words.length, 4);
  assert.deepEqual(parseWordImport('Here: ' + JSON.stringify(OWL.slice(0, 1)) + ' Done.').words, ['tip']);
  assert.deepEqual(parseWordImport('[ { "vocabulary": "start", }, ]').words, ['start']);
  assert.deepEqual(parseWordImport('[ { “vocabulary”: “start” } ]').words, ['start']);
});

test('accepts other shapes and plain lists; removes duplicates and punctuation', () => {
  assert.deepEqual(parseWordImport('["one.", "Tip", "tip", { "word": "with" }]').words, ['one', 'Tip', 'with']);
  assert.deepEqual(parseWordImport('{ "words": ["exam", "sleep"] }').words, ['exam', 'sleep']);
  const plain = parseWordImport('show, with\nstart; tip, Tip,  ');
  assert.equal(plain.format, 'text');
  assert.deepEqual(plain.words, ['show', 'with', 'start', 'tip']);
  assert.equal(plain.duplicates, 1);
});

test('reports broken or empty JSON instead of guessing', () => {
  assert.match(parseWordImport('[ { "vocabulary": "tip" ').errors[0], /JSON chưa hợp lệ/);
  assert.match(parseWordImport('[ { "viWord": "mẹo" } ]').errors[0], /"vocabulary"/);
  const many = JSON.stringify(Array.from({ length: MAX_IMPORT_WORDS + 1 }, (_, i) => `w${i}`));
  assert.match(parseWordImport(many).errors[0], /tối đa/);
  assert.deepEqual(parseWordImport('   ').words, []);
});

test('saveWords stores new words once and counts existing ones', () => {
  let data = saveWord(emptyDictationData(), 'sleep', 1).data;
  const r = saveWords(data, ['tip', 'Sleep', "Let's", '...'], 2);
  assert.deepEqual([r.saved, r.exists, r.invalid], [2, 1, 1]);
  assert.deepEqual(r.data.words.map(w => w.word), ['sleep', 'tip', "Let's"]);
  data = r.data;
  assert.equal(saveWords(data, ['tip'], 3).exists, 1);
});
