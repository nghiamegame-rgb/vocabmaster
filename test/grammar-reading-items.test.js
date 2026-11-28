import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildReadingDraft, getReadingDestinations, saveReadingDraft, validateReadingItems,
} from '../src/utils/grammarReadingItems.js';
import { validateGrammarJSON, buildGrammarPrompt } from '../src/utils/grammarPrompt.js';
import { validateQuestion, mergeSavedQuestions } from '../src/utils/grammarSyncMerge.js';

test('quick-add awaits Vocabulary durable persistence and reports storage failure', async () => {
  const draft = { english: 'community', vietnamese: 'cộng đồng' };
  assert.equal((await saveReadingDraft('vocab', draft, { addWord: async () => false })).ok, false);
  assert.equal((await saveReadingDraft('vocab', draft, { addWord: async () => true })).ok, true);
});

const question = {
  schemaVersion: 2, type: 'sentence-analysis', savedId: 's1',
  sentence: 'Despite the rain, the students continued to work together.',
  vietnameseSentence: 'Mặc dù trời mưa, các sinh viên vẫn tiếp tục làm việc cùng nhau.',
  topic: 'Prepositions',
  grammarPoints: [{ category: 'Prepositions', phrase: 'Despite the rain', explanation: 'Despite + cụm danh từ chỉ sự nhượng bộ.' }],
  readingNotes: ['Các sinh viên vẫn làm việc dù trời mưa.'],
  readingItems: [
    { category: 'preposition', text: 'Despite the rain', explanation: 'Despite đứng trước cụm danh từ, chỉ sự nhượng bộ.', meaning: 'mặc dù trời mưa', usefulness: 'Giúp nhận ra hai ý trái ngược.', pattern: 'despite + noun phrase' },
    { category: 'collocation', text: 'work together', explanation: 'Cụm động từ chỉ việc cùng hợp tác.', meaning: 'cùng làm việc' },
    { category: 'structure', text: 'continued to work', pattern: 'continue + to-infinitive', explanation: 'Tiếp tục làm một việc.' },
  ],
};

test('new notes are validated on import, while old string notes remain supported', () => {
  assert.equal(validateGrammarJSON([question]).valid, true);
  assert.equal(validateReadingItems({ ...question, readingItems: undefined }), null);
  assert.equal(validateQuestion(question), null);
  for (const readingItems of [null, {}, ['old text'], [{ category: 'vocabulary', text: 'invented', explanation: 'x' }], [{ category: 'random', text: 'rain', explanation: 'x' }], [{ category: 'phrase', text: 'work together', explanation: '' }], [{ ...question.readingItems[0], pattern: 1 }]]) {
    assert.equal(validateGrammarJSON([{ ...question, readingItems }]).valid, false);
  }
  assert.equal(validateGrammarJSON([{ ...question, readingItems: [] }]).valid, true);
  const copy = structuredClone(question);
  const merged = mergeSavedQuestions([question], [{ ...question, userNotes: 'keep notes' }]);
  assert.deepEqual(merged[0].readingItems, copy.readingItems);
  assert.deepEqual(merged[0].readingNotes, copy.readingNotes);
  assert.deepEqual(question, copy);
  const prompt = buildGrammarPrompt({ count: 10 });
  assert.ok(prompt.includes('LEVEL (fixed: VSTEP B1, target score about 5.0–5.5)'));
  assert.ok(prompt.includes('No "options", "answer" or "optionLabels".'));
  assert.ok(prompt.includes('readingItems'));
});

test('destinations and prefills keep English separate from notes and seed structure examples', () => {
  const [prep, collocation, structure] = question.readingItems;
  assert.deepEqual(getReadingDestinations(prep), ['vocab', 'structure']);
  assert.deepEqual(getReadingDestinations(collocation), ['vocab']);
  assert.deepEqual(getReadingDestinations(structure), ['structure']);
  for (const category of ['vocabulary', 'word-form', 'preposition', 'phrase', 'collocation']) assert.deepEqual(getReadingDestinations({ category }), ['vocab']);
  const vocab = buildReadingDraft(prep, question, 'vocab');
  assert.equal(vocab.english, prep.text);
  assert.equal(vocab.vietnamese, prep.meaning);
  assert.equal(vocab.wordType, 'Preposition');
  assert.ok(vocab.annotation.includes(prep.explanation));
  assert.ok(vocab.annotation.includes(prep.usefulness));
  const pattern = buildReadingDraft(structure, question, 'structure');
  assert.equal(pattern.english, structure.pattern);
  assert.equal(pattern.vietnamese, ''); // Missing meaning must be supplied, not replaced with technical commentary.
  assert.ok(pattern.notes.includes(structure.explanation));
  assert.equal(pattern.example, question.sentence);
  assert.equal(pattern.topic, question.topic);
});

test('structure meaning describes the expression, while grammar explanation remains in editable notes', () => {
  const item = {
    category: 'structure', text: 'throw plastic bottles into', pattern: 'throw something into somewhere',
    meaning: 'Vứt/bỏ cái gì vào trong một nơi nào đó.',
    explanation: 'Giới từ into chỉ sự chuyển động vào bên trong một địa điểm hoặc vật chứa.',
  };
  const source = { sentence: 'People should not throw plastic bottles into the river.', topic: 'Prepositions' };
  const draft = buildReadingDraft(item, source, 'structure');
  assert.equal(draft.english, item.pattern);
  assert.equal(draft.vietnamese, item.meaning);
  assert.ok(draft.notes.includes(item.explanation));
  assert.equal(draft.topic, 'Prepositions');
  assert.equal(draft.example, source.sentence);
  let saved;
  const result = saveReadingDraft('structure', { ...draft, english: 'throw something into a place', vietnamese: 'Nghĩa đã sửa', notes: 'Ghi chú đã sửa', topic: 'Chủ đề đã sửa', example: 'Ví dụ đã sửa' }, {
    addStructure: input => { saved = input; return { ok: true }; },
  });
  assert.equal(result.ok, true);
  assert.deepEqual(saved, { english: 'throw something into a place', vietnamese: 'Nghĩa đã sửa', notes: 'Ghi chú đã sửa', topic: 'Chủ đề đã sửa', example: 'Ví dụ đã sửa' });
  assert.equal(saveReadingDraft('structure', buildReadingDraft({ ...item, meaning: undefined }, source, 'structure'), { addStructure() { assert.fail('Missing meaning must not save'); } }).ok, false);
});

test('quick-add routes only new editable content into the correct store without overwrites', () => {
  const words = [{ id: 'w-old', english: ' WORK   TOGETHER ', annotation: 'keep', level: 5, currentStreak: 10 }];
  const structures = [{ id: 'gs-old', english: 'DESPITE + noun phrase', level: 4, notes: 'keep' }];
  const before = JSON.stringify({ words, structures });
  const addedWords = [], addedStructures = [];
  const stores = {
    words, structures,
    addWord: item => { addedWords.push(item); return true; },
    addStructure: item => { addedStructures.push(item); return { ok: true }; },
  };
  const duplicateWord = buildReadingDraft(question.readingItems[1], question, 'vocab');
  const duplicatePattern = buildReadingDraft(question.readingItems[0], question, 'structure');
  assert.equal(saveReadingDraft('vocab', duplicateWord, stores).ok, false);
  assert.equal(saveReadingDraft('structure', duplicatePattern, stores).ok, false);
  assert.equal(addedWords.length, 0); assert.equal(addedStructures.length, 0);
  const draft = buildReadingDraft(question.readingItems[0], question, 'vocab');
  assert.equal(saveReadingDraft('vocab', { ...draft, vietnamese: 'Nghĩa đã chỉnh' }, stores).ok, true);
  assert.equal(addedWords[0].vietnamese, 'Nghĩa đã chỉnh');
  assert.equal(addedWords[0].english, draft.english);
  assert.equal(addedWords[0].annotation, draft.annotation);
  assert.equal(addedStructures.length, 0);
  const pattern = buildReadingDraft({ ...question.readingItems[2], meaning: 'tiếp tục làm một việc' }, question, 'structure');
  assert.equal(saveReadingDraft('structure', pattern, stores).ok, true);
  assert.equal(addedStructures[0].example, question.sentence);
  assert.ok(!('level' in addedStructures[0])); // Progress is initialized by the target store.
  assert.equal(JSON.stringify({ words, structures }), before);
  assert.equal(saveReadingDraft('vocab', { english: '', vietnamese: 'x' }, stores).ok, false);
  assert.equal(saveReadingDraft('unknown', draft, stores).ok, false);
  assert.equal(saveReadingDraft('vocab', draft, { addWord: () => false }).ok, false);
  assert.equal(saveReadingDraft('structure', pattern, { addStructure: () => ({ ok: false, error: 'duplicate' }) }).error, 'duplicate');
});
