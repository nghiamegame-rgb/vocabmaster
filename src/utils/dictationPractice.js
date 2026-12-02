// Dictation → "Từ đã lưu" → "Luyện nghe": filters, word choice and answer choices.
// Pure functions (tested in Node). Words are the live saved-word records.
import { normalizeWord } from './dictationCheck.js';
import { listenTotals } from './dictationSyncMerge.js';
import { shuffle } from './wordSelection.js';

export const MAX_CHOICES = 4;

const heardWrong = word => listenTotals(word).wrong > 0;
const neverPractised = word => { const t = listenTotals(word); return t.correct + t.wrong === 0; };

/** Saved-word level; words saved before levels existed are L1. */
export const wordLevel = word => word?.level || 1;

/** What the filter panel can offer (counts over all saved words). */
export function practiceFilterOptions(words) {
  const levelCounts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const word of words) levelCounts[wordLevel(word)] += 1;
  return {
    wrongCount: words.filter(heardWrong).length,
    newCount: words.filter(neverPractised).length,
    hardCount: words.filter(word => word.hardMarked === true).length,
    levelCounts,
  };
}

/** Words matching every active filter (level: null = all levels). */
export function filterPracticeWords(words, { wrongOnly = false, newOnly = false, level = null, hardOnly = false } = {}) {
  return words.filter(word =>
    (!wrongOnly || heardWrong(word))
    && (!newOnly || neverPractised(word))
    && (level === null || wordLevel(word) === level)
    && (!hardOnly || word.hardMarked === true));
}

/** Words studied together before moving on (smaller pools use every word). */
export const GROUP_SIZE = 25;
/** Times each word of a group is heard before the group is finished. */
export const GROUP_PASSES = 3;
/** Extra times a word comes back after it is heard wrong… */
export const WRONG_EXTRA = 2;
/** …but never more than this many times in one group. */
export const MAX_APPEARANCES = 6;
/** A word heard wrong comes back after about this many other words. */
export const WRONG_GAP = 3;

/**
 * Chooses the word to ask, in small groups so a word is heard again within a few
 * minutes instead of once per whole list:
 *  - a group holds up to GROUP_SIZE words of the pool; each is asked GROUP_PASSES
 *    times, one shuffled pass after another;
 *  - `record(id, false)` (heard wrong) adds WRONG_EXTRA more times (max
 *    MAX_APPEARANCES) and brings the word back after ~WRONG_GAP other words;
 *  - when every word of the group is done, the next group takes words not yet
 *    studied in this cycle, so the whole pool is still covered in turn;
 *  - never the same word twice in a row (pool of 2+).
 * Words that leave the pool (filters, sync) leave the group at once.
 * `nextKey()` numbers the rounds; `status()` describes the current group.
 */
export function createWordPicker(random = Math.random, {
  groupSize = GROUP_SIZE, passes = GROUP_PASSES,
} = {}) {
  let cycle = [];            // ids waiting for a later group in this cycle
  const group = new Map();   // id -> { seen, need }
  let queue = [];            // order of the current pass
  let groupNo = 0;
  let poolSize = 0;
  let rounds = 0;
  const mix = list => {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const pending = () => [...group].filter(([, e]) => e.seen < e.need).map(([id]) => id);

  function startGroup(allIds) {
    group.clear();
    queue = [];
    if (!cycle.length) cycle = mix(allIds);
    const take = cycle.splice(0, groupSize);
    if (take.length < groupSize && take.length < allIds.length) {
      // End of the cycle: fill the group from a fresh cycle, without doubles.
      cycle = mix(allIds.filter(id => !take.includes(id)));
      take.push(...cycle.splice(0, groupSize - take.length));
    }
    take.forEach(id => group.set(id, { seen: 0, need: passes }));
    groupNo += 1;
  }

  return {
    next(pool, previousId = null) {
      if (!pool.length) return null;
      const byId = new Map(pool.map(word => [word.id, word]));
      poolSize = byId.size;
      for (const id of [...group.keys()]) if (!byId.has(id)) group.delete(id);
      cycle = cycle.filter(id => byId.has(id));
      if (!pending().length) startGroup([...byId.keys()]);

      const open = new Set(pending());
      queue = queue.filter(id => open.has(id));
      if (!queue.length) queue = mix([...open]);
      if (queue[0] === previousId && open.size > 1) {
        const other = queue.findIndex(id => id !== previousId);
        if (other > 0) [queue[0], queue[other]] = [queue[other], queue[0]];
        else queue.unshift(mix([...open].filter(id => id !== previousId))[0]);
      }
      const id = queue.shift();
      group.get(id).seen += 1;
      return byId.get(id);
    },
    /** Tell the picker how the word was answered, so wrong words come back sooner. */
    record(id, isCorrect) {
      const entry = group.get(id);
      if (!entry || isCorrect) return;
      entry.need = Math.min(Math.max(entry.need, entry.seen + WRONG_EXTRA), MAX_APPEARANCES);
      if (entry.seen >= entry.need) return;
      queue = queue.filter(q => q !== id);
      queue.splice(Math.min(WRONG_GAP, queue.length), 0, id);
    },
    /** Mark a word as already known for the current group (no more repeats in this group). */
    master(id) {
      const entry = group.get(id);
      if (!entry) return;
      entry.need = entry.seen;
      queue = queue.filter(q => q !== id);
    },
    /** Current group: number, total groups in the pool, words in it, words finished. */
    status() {
      const size = group.size;
      const groups = Math.max(1, Math.ceil(poolSize / groupSize));
      return {
        group: groupNo ? ((groupNo - 1) % groups) + 1 : 0,
        groups,
        size,
        done: size - pending().length,
      };
    },
    nextKey() { rounds += 1; return rounds; },
  };
}

/**
 * One question: the word to hear plus up to 3 other saved words as wrong choices.
 * Wrong choices come from the filtered pool first, then from the other saved words,
 * and never repeat the answer or each other (compared as the grader compares).
 * With fewer than 4 saved words there are fewer cards.
 */
export function buildWordRound({ pool, words, previousId = null, picker, mix = shuffle }) {
  const correct = picker.next(pool, previousId);
  if (!correct) return null;
  const used = new Set([normalizeWord(correct.word)]);
  const others = [];
  const inPool = new Set(pool.map(word => word.id));
  for (const candidate of [...mix(pool), ...mix(words.filter(word => !inPool.has(word.id)))]) {
    if (others.length === MAX_CHOICES - 1) break;
    const key = normalizeWord(candidate.word);
    if (candidate.id === correct.id || !key || used.has(key)) continue;
    used.add(key);
    others.push(candidate);
  }
  return { correct, cards: mix([correct, ...others]), key: picker.nextKey() };
}

/** Typed answer: same rule as sentence dictation (case, punctuation, apostrophes ignored). */
export const isTypedWord = (typed, word) => Boolean(normalizeWord(typed)) && normalizeWord(typed) === normalizeWord(word.word);

/**
 * Masks every contiguous run of Unicode letters (counting characters, not bytes):
 * keeps first and last letter and replaces middle letters with '•'. Runs of ≤ 2
 * letters, spaces, hyphens, apostrophes and punctuation stay unchanged.
 */
export function maskWord(text) {
  if (typeof text !== 'string' || !text) return '';
  return text.replace(/\p{L}[\p{L}\p{M}]*/gu, run => {
    const chars = run.match(/\p{L}\p{M}*/gu);
    if (!chars || chars.length <= 2) return run;
    return chars[0] + '•'.repeat(chars.length - 2) + chars[chars.length - 1];
  });
}

// Per-device preference for masking answer cards during Dictation saved-word practice.
// Stored only in this browser's LocalStorage; never synced to the cloud or included in backups.
export const DICTATION_WORDS_MASKED_KEY = 'vocabmaster_dictation_words_masked';

/** 'on' → true, 'off' → false, anything else (missing/garbage) → null. */
export function parseDictationWordsMasked(raw) {
  if (raw === 'on') return true;
  if (raw === 'off') return false;
  return null;
}

/** Saved choice wins; otherwise (missing, garbage, storage error) default is false (full words). */
export function readDictationWordsMasked(storage) {
  let saved = null;
  try { saved = parseDictationWordsMasked(storage?.getItem(DICTATION_WORDS_MASKED_KEY)); } catch { saved = null; }
  return saved ?? false;
}

/** Returns false (without throwing) when the value could not be saved (e.g. storage full). */
export function writeDictationWordsMasked(storage, masked) {
  try {
    if (!storage) return false;
    storage.setItem(DICTATION_WORDS_MASKED_KEY, masked ? 'on' : 'off');
    return true;
  } catch { return false; }
}
