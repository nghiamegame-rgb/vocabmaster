// Dictation saved words: L1–L5 level, difficulty star, their sync merge and validation,
// checked on both the web merge (dictationSyncMerge.js) and the real dictation-apps-script.js
// (loaded in a VM). No network, no real Sheet. Run: node test/dictation-level-star.test.js
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dictationBackend } from './helpers/dictation-backend.js';
import {
  emptyDictationData, saveWord, unsaveWord, recordWordLevel, recordWordListen, toggleWordHard, nextWordLevel, WORD_LEVEL_UP_THRESHOLD,
} from '../src/utils/dictationModel.js';
import { mergeDictationData, mergeDictationWord, validateDictationWord, canonicalJson } from '../src/utils/dictationSyncMerge.js';
import { filterPracticeWords, practiceFilterOptions, wordLevel } from '../src/utils/dictationPractice.js';

const apps = dictationBackend().context;
const plain = v => JSON.parse(JSON.stringify(v)); // VM objects → this realm
const base = (extra = {}) => ({ id: 'w', word: 'w', sentenceId: '', sentence: '', lessonTitle: '', savedAt: 1, updatedAt: 1, ...extra });
/** Same merge result from the web and from Apps Script, in both orders. */
function mergeBoth(a, b) {
  const web = mergeDictationWord(a, b);
  assert.equal(canonicalJson(web), canonicalJson(mergeDictationWord(b, a)), 'web merge is commutative');
  assert.equal(canonicalJson(plain(apps.dictMergeWord(plain(a), plain(b)))), canonicalJson(web), 'Apps Script merges the same');
  assert.equal(canonicalJson(plain(apps.dictMergeWord(plain(b), plain(a)))), canonicalJson(web));
  return web;
}

test('thresholds are the Vocabulary ones', () => {
  assert.deepEqual(WORD_LEVEL_UP_THRESHOLD, { 1: 2, 2: 4, 3: 8, 4: 15 });
});

test('level rules: up at the threshold, down one on wrong, L1 floor, L5 keeps counting', () => {
  assert.deepEqual(nextWordLevel({}, true), { level: 1, currentStreak: 1 }, 'missing = L1 streak 0');
  assert.deepEqual(nextWordLevel({ level: 1, currentStreak: 1 }, true), { level: 2, currentStreak: 0 });
  assert.deepEqual(nextWordLevel({ level: 2, currentStreak: 2 }, true), { level: 2, currentStreak: 3 }, 'one short of 4');
  assert.deepEqual(nextWordLevel({ level: 2, currentStreak: 3 }, true), { level: 3, currentStreak: 0 });
  assert.deepEqual(nextWordLevel({ level: 3, currentStreak: 7 }, true), { level: 4, currentStreak: 0 });
  assert.deepEqual(nextWordLevel({ level: 4, currentStreak: 13 }, true), { level: 4, currentStreak: 14 });
  assert.deepEqual(nextWordLevel({ level: 4, currentStreak: 14 }, true), { level: 5, currentStreak: 0 });
  assert.deepEqual(nextWordLevel({ level: 5, currentStreak: 40 }, true), { level: 5, currentStreak: 41 });
  assert.deepEqual(nextWordLevel({ level: 1, currentStreak: 1 }, false), { level: 1, currentStreak: 0 });
  assert.deepEqual(nextWordLevel({ level: 5, currentStreak: 3 }, false), { level: 4, currentStreak: 0 });
});

test('recordWordLevel: stamps levelAt, keeps updatedAt and listen; star toggles and stays as false', () => {
  let data = saveWord(emptyDictationData(), 'Hello', 1000).data;
  assert.equal(data.words[0].level, undefined, 'new word: L1 by default, nothing stored');
  data = recordWordListen(data, 'hello', true, 'devA');
  data = recordWordLevel(data, 'hello', true, 2000);
  data = recordWordLevel(data, 'hello', true, 2000);
  const w = data.words[0];
  assert.deepEqual([w.level, w.currentStreak, w.updatedAt, w.listen.devA.correct], [2, 0, 1000, 1]);
  assert.equal(w.levelAt, 2001, 'strictly later than the previous stamp');
  data = toggleWordHard(data, 'hello', 3000);
  assert.deepEqual([data.words[0].hardMarked, data.words[0].hardAt], [true, 3000]);
  data = toggleWordHard(data, 'hello', 3000);
  assert.deepEqual([data.words[0].hardMarked, data.words[0].hardAt], [false, 3001], 'off kept with a newer stamp');
  assert.equal(data.words[0].updatedAt, 1000);
});

test('re-saving a deleted word: listen kept, level and star reset with newer stamps', () => {
  let data = saveWord(emptyDictationData(), 'hello', 1000).data;
  data = recordWordListen(data, 'hello', true, 'devA');
  data = recordWordLevel(recordWordLevel(data, 'hello', true, 9000), 'hello', true, 9000);
  data = toggleWordHard(data, 'hello', 9500);
  const before = data;
  data = saveWord(unsaveWord(data, 'hello', 5000), 'hello', 6000).data;
  const w = data.words[0];
  assert.deepEqual([w.level, w.currentStreak, w.hardMarked, w.listen.devA.correct], [1, 0, false, 1]);
  assert.ok(w.levelAt > 9001 && w.hardAt > 9500);
  const merged = mergeBoth(before.words[0], w);
  assert.deepEqual([merged.level, merged.hardMarked, merged.deletedAt], [1, false, undefined], 'the old level/star do not come back');
});

test('two devices: level and star merged as separate groups, content by updatedAt', () => {
  const a = base({ level: 3, currentStreak: 2, levelAt: 500, hardMarked: false, hardAt: 100 });
  const b = base({ level: 1, currentStreak: 0, levelAt: 400, hardMarked: true, hardAt: 200, updatedAt: 5 });
  const m = mergeBoth(a, b);
  assert.deepEqual([m.level, m.currentStreak, m.levelAt, m.hardMarked, m.hardAt, m.updatedAt], [3, 2, 500, true, 200, 5]);
  // Equal stamps: deterministic either way.
  const tie = mergeBoth(base({ level: 2, currentStreak: 1, levelAt: 7 }), base({ level: 4, currentStreak: 0, levelAt: 7 }));
  assert.equal(tie.levelAt, 7);
});

test('old record or old app without the fields: the side that has them wins', () => {
  const old = base({ updatedAt: 99 });
  const fresh = base({ level: 2, currentStreak: 1, levelAt: 10, hardMarked: true, hardAt: 10 });
  const m = mergeBoth(old, fresh);
  assert.deepEqual([m.level, m.currentStreak, m.hardMarked, m.updatedAt], [2, 1, true, 99]);
  assert.equal(canonicalJson(mergeBoth(old, old)), canonicalJson(old), 'nothing invented');
});

test('star removed, then merged with an older copy that still has the star', () => {
  let data = saveWord(emptyDictationData(), 'hello', 1000).data;
  const starred = toggleWordHard(data, 'hello', 2000);
  const unstarred = toggleWordHard(starred, 'hello', 3000);
  const m = mergeDictationData(unstarred, starred).words[0];
  assert.equal(m.hardMarked, false);
  assert.equal(mergeDictationData(starred, unstarred).words[0].hardMarked, false);
});

test('validation: web and Apps Script agree', () => {
  const ok = [base(), base({ level: 1, currentStreak: 0, levelAt: 0 }), base({ level: 5, currentStreak: 99, levelAt: 1e12, hardMarked: false, hardAt: 5 })];
  const bad = [
    [{ level: 0 }, 'bad level'], [{ level: 6 }, 'bad level'], [{ level: 2.5 }, 'bad level'], [{ level: '2' }, 'bad level'],
    [{ currentStreak: -1 }, 'bad currentStreak'], [{ currentStreak: 1.5 }, 'bad currentStreak'],
    [{ levelAt: -1 }, 'bad levelAt'], [{ levelAt: 'x' }, 'bad levelAt'], [{ levelAt: Infinity }, 'bad levelAt'],
    [{ hardMarked: 'yes' }, 'bad hardMarked'], [{ hardMarked: 1 }, 'bad hardMarked'], [{ hardAt: NaN }, 'bad hardAt'],
  ];
  for (const w of ok) { assert.equal(validateDictationWord(w), ''); assert.equal(apps.dictValidateWord(w), ''); }
  for (const [extra, reason] of bad) {
    assert.equal(validateDictationWord(base(extra)), reason, JSON.stringify(extra));
    assert.equal(apps.dictValidateWord(base(extra)), reason, `Apps Script ${JSON.stringify(extra)}`);
  }
});

test('backend keeps level/star through a save; a client that drops them is refused', () => {
  const b = dictationBackend();
  let data = saveWord(emptyDictationData(), 'hello', 1000).data;
  data = toggleWordHard(recordWordLevel(recordWordLevel(data, 'hello', true, 2000), 'hello', true, 2000), 'hello', 2100);
  assert.equal(b.save(mergeDictationData(data, {}), 0).ok, true);
  const got = b.get().words[0];
  assert.deepEqual([got.level, got.currentStreak, got.hardMarked], [2, 0, true]);
  const stripped = plain(got);
  for (const k of ['level', 'currentStreak', 'levelAt', 'hardMarked', 'hardAt']) delete stripped[k];
  assert.equal(b.save({ sentences: [], words: [stripped] }, 1).error, 'conflict', 'an old tab cannot erase the new fields');
});

test('filters: level and star, intersected with the others; counts', () => {
  const words = [
    base({ id: 'a' }),
    base({ id: 'b', level: 2, hardMarked: true, listen: { d: { correct: 0, wrong: 1 } } }),
    base({ id: 'c', level: 2, hardMarked: false }),
    base({ id: 'd', level: 5, hardMarked: true }),
  ];
  const ids = list => list.map(w => w.id);
  assert.equal(wordLevel(words[0]), 1);
  assert.deepEqual(practiceFilterOptions(words).levelCounts, { 1: 1, 2: 2, 3: 0, 4: 0, 5: 1 });
  assert.equal(practiceFilterOptions(words).hardCount, 2);
  assert.deepEqual(ids(filterPracticeWords(words, { level: 1 })), ['a']);
  assert.deepEqual(ids(filterPracticeWords(words, { level: 2 })), ['b', 'c']);
  assert.deepEqual(ids(filterPracticeWords(words, { hardOnly: true })), ['b', 'd']);
  assert.deepEqual(ids(filterPracticeWords(words, { level: 2, hardOnly: true })), ['b']);
  assert.deepEqual(ids(filterPracticeWords(words, { level: 2, hardOnly: true, wrongOnly: true })), ['b']);
  assert.deepEqual(ids(filterPracticeWords(words, { level: 5, newOnly: true, hardOnly: true })), ['d']);
  assert.deepEqual(filterPracticeWords(words, { level: 3 }), []);
});
