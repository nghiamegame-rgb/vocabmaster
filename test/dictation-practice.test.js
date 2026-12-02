// Dictation "Từ đã lưu" listening practice: choices, filters, counters.
// Run: node test/dictation-practice.test.js
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  practiceFilterOptions, filterPracticeWords, createWordPicker, buildWordRound, isTypedWord,
  maskWord, DICTATION_WORDS_MASKED_KEY, parseDictationWordsMasked, readDictationWordsMasked, writeDictationWordsMasked,
  MAX_CHOICES, GROUP_SIZE, GROUP_PASSES, MAX_APPEARANCES,
} from '../src/utils/dictationPractice.js';
import { emptyDictationData, addLesson, saveWord, unsaveWord, recordWordListen } from '../src/utils/dictationModel.js';
import { liveRecords, listenTotals, mergeDictationData, validateDictationData } from '../src/utils/dictationSyncMerge.js';
import { normalizeWord } from '../src/utils/dictationCheck.js';

function dataWith(words, lessonTitle = 'Bài 1') {
  let data = addLesson(emptyDictationData(), { title: lessonTitle, items: [{ english: words.join(' ') || 'x' }], now: 1000, lessonId: 'L1' }).data;
  words.forEach((word, i) => { data = saveWord(data, word, 2000 + i).data; });
  return data;
}
const live = data => liveRecords(data.words);
const word = (id, extra = {}) => ({ id, word: id, lessonTitle: '', savedAt: 1, updatedAt: 1, ...extra });
const ids = list => list.map(w => w.id).sort();

function checkRound(round, pool, words) {
  assert.ok(pool.some(w => w.id === round.correct.id), 'answer comes from the filtered pool');
  assert.equal(round.cards.length, Math.min(MAX_CHOICES, words.length));
  assert.equal(round.cards.filter(c => c.id === round.correct.id).length, 1, 'answer shown exactly once');
  assert.equal(new Set(round.cards.map(c => c.id)).size, round.cards.length, 'no repeated card');
  assert.equal(new Set(round.cards.map(c => normalizeWord(c.word))).size, round.cards.length, 'no two cards read the same');
}

test('rounds: answer from the pool, 3 wrong choices that differ from it and from each other', () => {
  const words = live(dataWith(['alpha', 'bravo', 'charlie', 'delta', 'echo', 'foxtrot', 'golf']));
  const picker = createWordPicker();
  let previous = null;
  const positions = new Set();
  for (let i = 0; i < 500; i++) {
    const round = buildWordRound({ pool: words, words, previousId: previous, picker });
    checkRound(round, words, words);
    assert.notEqual(round.correct.id, previous, 'never the same word twice in a row');
    positions.add(round.cards.findIndex(c => c.id === round.correct.id));
    previous = round.correct.id;
  }
  assert.equal(positions.size, 4, 'the answer moves between all four places');
});

test('every pool word is asked once before any repeats', () => {
  const words = ['a1', 'b2', 'c3', 'd4', 'e5'].map(w => word(w));
  const picker = createWordPicker();
  let previous = null;
  const asked = [];
  for (let i = 0; i < 25; i++) { previous = picker.next(words, previous).id; asked.push(previous); }
  for (let start = 0; start < 25; start += 5) {
    const group = asked.slice(start, start + 5);
    assert.equal(new Set(group).size, 5, `cycle ${start / 5}: ${group}`);
  }
  assert.ok(asked.every((id, i) => i === 0 || id !== asked[i - 1]));
  assert.equal(new Set(asked).size, 5);
});

test('look-alike words never appear together', () => {
  const words = [word('us', { word: 'US' }), word('u-s', { word: 'U.S.' }), word('x2', { word: 'Us,' }), word('cat'), word('dog'), word('sun'), word('map')];
  const picker = createWordPicker();
  for (let i = 0; i < 300; i++) {
    const round = buildWordRound({ pool: words, words, picker });
    const keys = round.cards.map(c => normalizeWord(c.word));
    assert.equal(new Set(keys).size, keys.length, keys.join());
  }
});

test('a narrow filter borrows wrong choices from the other saved words', () => {
  const words = ['one', 'two', 'three', 'four', 'five'].map(w => word(w));
  const round = buildWordRound({ pool: [words[2]], words, picker: createWordPicker() });
  assert.equal(round.correct.id, 'three');
  checkRound(round, [words[2]], words);
  const two = buildWordRound({ pool: [words[0], words[1]], words, picker: createWordPicker() });
  checkRound(two, [words[0], words[1]], words);
  assert.ok(two.cards.some(c => c.id === 'one') && two.cards.some(c => c.id === 'two'), 'pool words used first');
});

test('fewer than 4 saved words: only the possible cards; none: no round', () => {
  for (const count of [1, 2, 3]) {
    const words = ['one', 'two', 'three'].slice(0, count).map(w => word(w));
    const picker = createWordPicker();
    const first = buildWordRound({ pool: words, words, picker });
    checkRound(first, words, words);
    assert.equal(first.cards.length, count);
    const second = buildWordRound({ pool: words, words, previousId: first.correct.id, picker });
    if (count > 1) assert.notEqual(second.correct.id, first.correct.id);
    else assert.equal(second.correct.id, 'one', 'a single word repeats');
    assert.notEqual(second.key, first.key, 'each question is a new round');
  }
  assert.equal(buildWordRound({ pool: [], words: [], picker: createWordPicker() }), null);
});

test('typed answer: case, punctuation and apostrophe style ignored; empty never matches', () => {
  const w = word("don't", { word: "Don't" });
  assert.equal(isTypedWord('don’t', w), true);
  assert.equal(isTypedWord('  DON\'T ', w), true);
  assert.equal(isTypedWord('dont', w), false);
  assert.equal(isTypedWord('don', w), false);
  assert.equal(isTypedWord('', word('x', { word: '—' })), false);
});

test('filters: heard wrong, never practised (combined as an intersection)', () => {
  const words = [
    word('a'),
    word('b', { listen: { d: { correct: 1, wrong: 0 } } }),
    word('c', { listen: { d: { correct: 0, wrong: 2 }, e: { correct: 1, wrong: 0 } } }),
    word('d'),
  ];
  const options = practiceFilterOptions(words);
  assert.deepEqual(options, { wrongCount: 1, newCount: 2, hardCount: 0, levelCounts: { 1: 4, 2: 0, 3: 0, 4: 0, 5: 0 } });
  assert.deepEqual(ids(filterPracticeWords(words)), ['a', 'b', 'c', 'd']);
  assert.deepEqual(ids(filterPracticeWords(words, { wrongOnly: true })), ['c']);
  assert.deepEqual(ids(filterPracticeWords(words, { newOnly: true })), ['a', 'd']);
  assert.deepEqual(filterPracticeWords(words, { wrongOnly: true, newOnly: true }), []);
});

test('missing data: filters are not offered and nothing breaks', () => {
  assert.deepEqual(practiceFilterOptions([]), { wrongCount: 0, newCount: 0, hardCount: 0, levelCounts: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } });
  const bare = [{ id: 'x', word: 'x' }, { id: 'y', word: 'y', listen: {} }, { id: 'z', word: 'z', listen: { d: {} } }];
  const options = practiceFilterOptions(bare);
  assert.equal(options.wrongCount, 0);
  assert.equal(options.newCount, 3);
  assert.equal(filterPracticeWords(bare, { newOnly: true }).length, 3);
});

test('answers update only that word’s listen counters, and survive sync merging', () => {
  let data = dataWith(['alpha', 'bravo']);
  data = recordWordListen(data, 'alpha', true, 'devA');
  data = recordWordListen(data, 'alpha', false, 'devA');
  const other = recordWordListen(dataWith(['alpha', 'bravo']), 'alpha', false, 'devB');
  const merged = mergeDictationData(data, other);
  const alpha = merged.words.find(w => w.id === 'alpha');
  assert.deepEqual(listenTotals(alpha), { correct: 1, wrong: 2 });
  assert.deepEqual(listenTotals(merged.words.find(w => w.id === 'bravo')), { correct: 0, wrong: 0 });
  assert.deepEqual(ids(filterPracticeWords(live(merged), { wrongOnly: true })), ['alpha']);
  assert.deepEqual(ids(filterPracticeWords(live(merged), { newOnly: true })), ['bravo']);
  assert.equal(validateDictationData(merged), '', 'same data shape as before (Sheet unchanged)');
  // Removed words leave the practice source.
  assert.deepEqual(ids(live(unsaveWord(merged, 'alpha', 9000))), ['bravo']);
});

test('big list: groups of 25, each word heard 3 times before the next group, whole list covered', () => {
  const words = Array.from({ length: 90 }, (_, i) => word(`w${i}`));
  const picker = createWordPicker();
  let previous = null;
  const asked = [];
  const perGroup = GROUP_SIZE * GROUP_PASSES;
  for (let i = 0; i < perGroup * 4; i++) { previous = picker.next(words, previous).id; asked.push(previous); }
  assert.ok(asked.every((id, i) => i === 0 || id !== asked[i - 1]), 'never twice in a row');
  const seen = new Set();
  for (let g = 0; g < 3; g++) {
    const chunk = asked.slice(g * perGroup, (g + 1) * perGroup);
    const counts = {};
    chunk.forEach(id => { counts[id] = (counts[id] || 0) + 1; });
    assert.equal(Object.keys(counts).length, GROUP_SIZE, `group ${g + 1} has ${GROUP_SIZE} words`);
    assert.ok(Object.values(counts).every(c => c === GROUP_PASSES), `group ${g + 1}: each word ${GROUP_PASSES} times`);
    Object.keys(counts).forEach(id => { assert.ok(!seen.has(id), 'no word repeated across groups in one cycle'); seen.add(id); });
  }
  // Group 4 finishes the 90 words (15 left) and tops up from a new cycle.
  const last = new Set(asked.slice(3 * perGroup));
  assert.equal(last.size, GROUP_SIZE);
  words.forEach(w => assert.ok(seen.has(w.id) || last.has(w.id), `${w.id} covered`));
  // A word stays in the group for its passes: it comes back within about two group passes.
  const first = asked.slice(0, perGroup);
  const id0 = first[0];
  const positions = first.map((id, i) => (id === id0 ? i : -1)).filter(i => i >= 0);
  assert.ok(positions[1] - positions[0] < GROUP_SIZE * 2);
});

test('a word heard wrong comes back soon and more often (capped)', () => {
  const words = Array.from({ length: 40 }, (_, i) => word(`w${i}`));
  const picker = createWordPicker();
  let previous = picker.next(words, null).id;
  const target = previous;
  picker.record(target, false);
  const after = [];
  for (let i = 0; i < 6; i++) { previous = picker.next(words, previous).id; after.push(previous); }
  assert.ok(after.includes(target), `wrong word back within 6 picks: ${after}`);
  // Keep answering it wrong: it is asked more than 3 times but never above the cap.
  let count = 1 + after.filter(id => id === target).length;
  for (let i = 0; i < GROUP_SIZE * MAX_APPEARANCES; i++) {
    const w = picker.next(words, previous); previous = w.id;
    if (w.id === target) { count += 1; picker.record(target, false); }
    if (picker.status().group > 1) break;
  }
  assert.ok(count > GROUP_PASSES, `asked ${count} times`);
  assert.ok(count <= MAX_APPEARANCES, `capped: ${count}`);
});

test('words leaving the pool leave the group; status counts the group', () => {
  const words = Array.from({ length: 30 }, (_, i) => word(`w${i}`));
  const picker = createWordPicker();
  picker.next(words, null);
  const st = picker.status();
  assert.deepEqual([st.group, st.groups, st.size, st.done], [1, 2, GROUP_SIZE, 0]);
  const narrow = words.slice(0, 2);
  let previous = null;
  for (let i = 0; i < 10; i++) {
    const w = picker.next(narrow, previous);
    assert.ok(narrow.some(n => n.id === w.id));
    previous = w.id;
  }
});

test('maskWord: keeps first/last letter of runs ≥ 3, preserves ≤ 2 letters, punctuation, Vietnamese & Unicode', () => {
  assert.equal(maskWord('problem'), 'p•••••m');
  assert.equal(maskWord('customer'), 'c••••••r');
  assert.equal(maskWord('the'), 't•e');
  assert.equal(maskWord('go'), 'go');
  assert.equal(maskWord('a'), 'a');
  assert.equal(maskWord('ice-cream'), 'i•e-c•••m');
  assert.equal(maskWord("don't"), "d•n't");
  assert.equal(maskWord(''), '');
  assert.equal(maskWord(null), '');
  assert.equal(maskWord(undefined), '');
  assert.equal(maskWord('  go to bed!  '), '  go to b•d!  ');
  assert.equal(maskWord('U.S.A.'), 'U.S.A.');
  // Vietnamese accented letters (NFC and NFD) and multi-byte / astral Unicode letters.
  assert.equal(maskWord('tiếng Việt'), 't•••g V••t');
  assert.equal(maskWord('cà phê'), 'cà p•ê');
  assert.equal(maskWord('đường'), 'đ•••g');
  assert.equal(maskWord('tiếng'.normalize('NFD')), 't•••g');
  assert.equal(maskWord('phê'.normalize('NFD')), `p•${'ê'.normalize('NFD')}`);
  assert.equal(maskWord('𝐀𝐁𝐂𝐃'), '𝐀••𝐃');
});

test('words-masked preference: default off, parses only on/off, survives garbage and throwing storage', () => {
  const mem = (initial = {}) => {
    const map = new Map(Object.entries(initial));
    return {
      getItem: k => (map.has(k) ? map.get(k) : null),
      setItem: (k, v) => { map.set(k, String(v)); },
      dump: () => Object.fromEntries(map),
    };
  };
  const broken = {
    getItem() { throw new Error('denied'); },
    setItem() { throw new Error('quota'); },
  };
  assert.equal(DICTATION_WORDS_MASKED_KEY, 'vocabmaster_dictation_words_masked');
  assert.equal(parseDictationWordsMasked('on'), true);
  assert.equal(parseDictationWordsMasked('off'), false);
  for (const junk of [null, undefined, '', 'ON', 'true', '1', 'yes', '{}']) {
    assert.equal(parseDictationWordsMasked(junk), null, String(junk));
  }
  assert.equal(readDictationWordsMasked(mem()), false);
  assert.equal(readDictationWordsMasked(mem({ [DICTATION_WORDS_MASKED_KEY]: 'on' })), true);
  assert.equal(readDictationWordsMasked(mem({ [DICTATION_WORDS_MASKED_KEY]: 'off' })), false);
  assert.equal(readDictationWordsMasked(mem({ [DICTATION_WORDS_MASKED_KEY]: 'garbage' })), false);
  assert.equal(readDictationWordsMasked(broken), false);
  assert.equal(readDictationWordsMasked(null), false);

  const s = mem({ vocabmaster_dictation_data: '{}' });
  assert.equal(writeDictationWordsMasked(s, true), true);
  assert.deepEqual(s.dump(), { vocabmaster_dictation_data: '{}', [DICTATION_WORDS_MASKED_KEY]: 'on' });
  assert.equal(readDictationWordsMasked(s), true);
  assert.equal(writeDictationWordsMasked(s, false), true);
  assert.equal(s.dump()[DICTATION_WORDS_MASKED_KEY], 'off');
  assert.equal(writeDictationWordsMasked(broken, true), false);
  assert.equal(writeDictationWordsMasked(null, true), false);
});

test('picker.master: mastered word appears only once in group, others keep 3 passes, status updates', () => {
  const words = ['a', 'b', 'c', 'd'].map(w => word(w));
  const picker = createWordPicker();
  // No-op before any group exists.
  picker.master('a');
  assert.equal(picker.status().done, 0);

  const first = picker.next(words, null).id;
  assert.equal(picker.status().done, 0);
  // No-op for an id outside the current group.
  picker.master('not-in-group');
  assert.equal(picker.status().done, 0);

  picker.master(first);
  assert.equal(picker.status().done, 1, 'mastered word counts as done immediately');

  // Finish the remaining picks of group 1: 1 (first) + 3 * 3 (others) = 10 picks total, 9 left.
  const counts = { [first]: 1 };
  let prev = first;
  for (let i = 0; i < 9; i++) {
    assert.equal(picker.status().group, 1);
    prev = picker.next(words, prev).id;
    counts[prev] = (counts[prev] || 0) + 1;
  }
  assert.equal(counts[first], 1, 'mastered word never repeats in the same group');
  for (const w of words) {
    if (w.id !== first) assert.equal(counts[w.id], GROUP_PASSES, `${w.id} still heard ${GROUP_PASSES} times`);
  }
  assert.equal(picker.status().done, 4, 'all 4 words done at end of group');
});

test('picker.master: mastering the last word of a group moves cleanly to the next group', () => {
  const words = Array.from({ length: 6 }, (_, i) => word(`w${i}`));
  const picker = createWordPicker(Math.random, { groupSize: 3, passes: 3 });
  let prev = null;
  // Master all 3 words of group 1 on their first appearance.
  for (let i = 0; i < 3; i++) {
    const picked = picker.next(words, prev);
    assert.equal(picker.status().group, 1);
    picker.master(picked.id);
    assert.equal(picker.status().done, i + 1);
    prev = picked.id;
  }
  // Next pick starts group 2 cleanly.
  const nextGroupWord = picker.next(words, prev);
  assert.ok(nextGroupWord);
  assert.equal(picker.status().group, 2);
  assert.equal(picker.status().done, 0);
});

test('picker.master: 1-word pool starts fresh group without error or infinite loop', () => {
  const words = [word('solo')];
  const picker = createWordPicker();
  for (let i = 0; i < 5; i++) {
    const picked = picker.next(words, i === 0 ? null : 'solo');
    assert.equal(picked.id, 'solo');
    picker.master('solo');
    assert.equal(picker.status().done, 1);
  }
});

test('picker.master: overrides a prior wrong answer (record false) in the same group', () => {
  const words = ['alpha', 'bravo', 'charlie', 'delta', 'echo'].map(w => word(w));
  const picker = createWordPicker();
  const target = picker.next(words, null).id;
  picker.record(target, false);
  picker.master(target);
  assert.equal(picker.status().done, 1);
  let prev = target;
  // Remaining picks in group 1: 4 words * 3 passes = 12 picks.
  for (let i = 0; i < 12; i++) {
    prev = picker.next(words, prev).id;
    assert.notEqual(prev, target, 'mastered word does not return even after wrong answer');
  }
  assert.equal(picker.status().done, 5);
});
