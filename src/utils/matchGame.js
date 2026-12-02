/**
 * matchGame.js — pure logic for the "Ghép cặp" game (no React, testable with Node).
 * Word selection, round building, scoring, stars, records and the rule that
 * decides which level updates a round may send to updateWordLevel.
 */

export const PAIR_COUNTS = [4, 6, 8];
export const MODES = ['quick', 'flip'];
export const PAIR_TYPES = ['word-meaning', 'listen-meaning', 'image-word', 'mixed'];
export const PREFS_KEY = 'vocabmaster_match_prefs';
export const RECORDS_KEY = 'vocabmaster_match_records';
export const MIN_PAIRS = 2;
/** Seconds per pair that still earn a time bonus. */
const PAR_SECONDS = { quick: 6, flip: 8 };

export const DEFAULT_PREFS = Object.freeze({
  level: null, type: 'All', hardOnly: false,
  mode: 'quick', pairType: 'word-meaning', pairs: 6,
  speakOnMatch: true, trackLevel: true,
});

// ── Storage (always try/catch: private mode or a full disk must not crash) ──
export function readJson(key, storage = globalThis.localStorage) {
  try { return JSON.parse(storage.getItem(key)); } catch { return null; }
}
export function writeJson(key, value, storage = globalThis.localStorage) {
  try { storage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}

/** Accept only known values; anything else falls back to the default. */
export function normalizePrefs(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const d = DEFAULT_PREFS;
  return {
    level: Number.isInteger(r.level) && r.level >= 1 && r.level <= 5 ? r.level : d.level,
    type: ['All', 'Word', 'Phrase', 'Family', 'Preposition'].includes(r.type) ? r.type : d.type,
    hardOnly: r.hardOnly === true,
    mode: MODES.includes(r.mode) ? r.mode : d.mode,
    pairType: PAIR_TYPES.includes(r.pairType) ? r.pairType : d.pairType,
    pairs: PAIR_COUNTS.includes(r.pairs) ? r.pairs : d.pairs,
    speakOnMatch: typeof r.speakOnMatch === 'boolean' ? r.speakOnMatch : d.speakOnMatch,
    trackLevel: typeof r.trackLevel === 'boolean' ? r.trackLevel : d.trackLevel,
  };
}

// ── Pool & selection ─────────────────────────────────────────────────────────
export const wordTypeOf = w => w.wordType || 'Word';

export function filterPool(words, { level = null, type = 'All', hardOnly = false } = {}) {
  return words.filter(w =>
    (!hardOnly || Boolean(w.hardMarked)) &&
    (level === null || w.level === level) &&
    (type === 'All' || wordTypeOf(w) === type));
}

export const hasImage = w => typeof w.imageUrl === 'string' && w.imageUrl.trim() !== '';

/** Lower-case, no punctuation, single spaces: used to detect equal meanings/words. */
export function normText(s) {
  return String(s ?? '').toLowerCase().replace(/[\p{P}\p{S}]+/gu, ' ').replace(/\s+/g, ' ').trim();
}

const LEVEL_WEIGHT = { 1: 5, 2: 4, 3: 3, 4: 2, 5: 1 };

/**
 * Pick up to `count` words: weighted random (low levels likelier), never two
 * words with the same English text or the same Vietnamese meaning, and words of
 * the previous round (`recentIds`) only when the rest of the pool is too small.
 * May return fewer than `count` (small pool / many duplicates).
 */
export function pickGameWords(pool, count, { recentIds = new Set(), rng = Math.random } = {}) {
  const usable = pool.filter(w => normText(w.english) && normText(w.vietnamese));
  const keyed = usable
    .map(w => ({ w, k: Math.pow(Math.max(rng(), 1e-12), 1 / (LEVEL_WEIGHT[w.level] ?? 1)) }))
    .sort((a, b) => b.k - a.k)
    .map(x => x.w);
  const ordered = [...keyed.filter(w => !recentIds.has(w.id)), ...keyed.filter(w => recentIds.has(w.id))];
  const en = new Set(), vi = new Set(), picked = [];
  for (const w of ordered) {
    if (picked.length >= count) break;
    const e = normText(w.english), v = normText(w.vietnamese);
    if (en.has(e) || vi.has(v)) continue;
    en.add(e); vi.add(v); picked.push(w);
  }
  return picked;
}

/** Words for "Chơi lại các từ sai": the wrong words, padded with others up to MIN_PAIRS. */
export function retryWords(roundWords, wrongIds) {
  const wrong = roundWords.filter(w => wrongIds.has(w.id));
  const rest = roundWords.filter(w => !wrongIds.has(w.id));
  return [...wrong, ...rest.slice(0, Math.max(0, MIN_PAIRS - wrong.length))];
}

// ── Round building ───────────────────────────────────────────────────────────
/** Which card kind each word gets. `image-word` needs an imageUrl. */
export function resolveKinds(words, pairType, rng = Math.random) {
  return words.map(w => {
    if (pairType !== 'mixed') return pairType;
    const kinds = ['word-meaning', 'listen-meaning'];
    if (hasImage(w)) kinds.push('image-word');
    return kinds[Math.floor(rng() * kinds.length)];
  });
}

function shuffled(arr, rng) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * A round keeps a snapshot of its words (so later `words` changes never reshuffle it).
 * left/right: arrays of { id, pairId, side, kind, text? }; the UI renders from kind + word.
 */
export function buildRound(words, pairType, rng = Math.random) {
  const kinds = resolveKinds(words, pairType, rng);
  const pairs = words.map((w, i) => ({ pairId: w.id, kind: kinds[i], word: { ...w } }));
  const left = pairs.map(p => ({ id: `L-${p.pairId}`, pairId: p.pairId, side: 'left', kind: p.kind }));
  const right = pairs.map(p => ({ id: `R-${p.pairId}`, pairId: p.pairId, side: 'right', kind: p.kind }));
  return { pairs, left: shuffled(left, rng), right: shuffled(right, rng) };
}

/** Text shown on a card: English for image-word's right card, meaning otherwise. */
export function cardText(card, word) {
  if (card.side === 'left') return card.kind === 'word-meaning' ? word.english : '';
  return card.kind === 'image-word' ? word.english : word.vietnamese;
}

// ── "Nối nhanh" state machine ────────────────────────────────────────────────
export function newQuickState() {
  return { matched: {}, wrong: {}, mistakes: 0, combo: 0, maxCombo: 0, comboBonus: 0, levelWrites: {} };
}

/**
 * Resolve one left+right attempt. Returns { state, correct, levelUpdate }.
 * levelUpdate = { pairId, remembered } exactly once per word, when it is matched:
 * remembered=true if the word never took a wrong pick, false otherwise.
 */
export function resolveAttempt(state, leftPairId, rightPairId) {
  if (state.matched[leftPairId] || state.matched[rightPairId]) return { state, correct: false, levelUpdate: null };
  if (leftPairId === rightPairId) {
    const combo = state.combo + 1;
    const next = {
      ...state, combo, maxCombo: Math.max(state.maxCombo, combo),
      comboBonus: state.comboBonus + comboPoints(combo),
      matched: { ...state.matched, [leftPairId]: true },
    };
    const remembered = !state.wrong[leftPairId];
    return { state: next, correct: true, levelUpdate: { pairId: leftPairId, remembered } };
  }
  return {
    state: {
      ...state, mistakes: state.mistakes + 1, combo: 0,
      wrong: { ...state.wrong, [leftPairId]: true, [rightPairId]: true },
    },
    correct: false, levelUpdate: null,
  };
}

// ── Score, stars, records ────────────────────────────────────────────────────
export const BASE_POINTS = 100;
/** Extra points for the nth correct match in a row: 0, +20, +40, +60, +80 (capped). */
export const comboPoints = combo => 20 * Math.min(Math.max(combo - 1, 0), 4);

export function timeBonus(mode, pairs, seconds) {
  return Math.max(0, Math.round(pairs * PAR_SECONDS[mode] - seconds)) * 10;
}

export function computeScore({ mode, pairs, seconds, comboBonus }) {
  return pairs * BASE_POINTS + comboBonus + timeBonus(mode, pairs, seconds);
}

/** Quick: by mistakes. Flip: by number of flips (turns of two cards) versus pairs. */
export function computeStars({ mode, pairs, mistakes = 0, turns = 0 }) {
  if (mode === 'flip') return turns <= pairs * 1.25 ? 3 : turns <= pairs * 2 ? 2 : 1;
  if (mistakes === 0) return 3;
  return mistakes * 3 <= pairs ? 2 : 1;
}

export const recordKey = (mode, pairs) => `${mode}-${pairs}`;

/**
 * Compare a finished game with the stored records. Returns the new records object
 * and which records were broken (a first-ever game only stores a record).
 */
export function applyRecord(records, mode, pairs, { seconds, score }) {
  const key = recordKey(mode, pairs);
  const p = records?.[key];
  const prev = p && Number.isFinite(p.bestTime) && Number.isFinite(p.bestScore) ? p : null; // ignore corrupted storage
  const brokeTime = Boolean(prev) && seconds < prev.bestTime;
  const brokeScore = Boolean(prev) && score > prev.bestScore;
  const best = {
    bestTime: prev ? Math.min(prev.bestTime, seconds) : seconds,
    bestScore: prev ? Math.max(prev.bestScore, score) : score,
  };
  return { records: { ...(records || {}), [key]: best }, best, brokeTime, brokeScore };
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// ── "Lật thẻ" state machine (entertainment only: never touches word levels) ──
export function newFlipState() {
  return { matched: {}, turns: 0, combo: 0, maxCombo: 0, comboBonus: 0 };
}

/** Resolve one turn of two flipped cards. Returns { state, matched }. */
export function resolveTurn(state, a, b) {
  if (a.id === b.id || state.matched[a.pairId]) return { state, matched: false };
  const turns = state.turns + 1;
  if (a.pairId !== b.pairId) return { state: { ...state, turns, combo: 0 }, matched: false };
  const combo = state.combo + 1;
  return {
    matched: true,
    state: {
      ...state, turns, combo, maxCombo: Math.max(state.maxCombo, combo),
      comboBonus: state.comboBonus + comboPoints(combo),
      matched: { ...state.matched, [a.pairId]: true },
    },
  };
}
