// Unit tests for src/utils/matchGame.js. Run: node test/match-game.test.js
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  normText, pickGameWords, retryWords, buildRound, resolveKinds, filterPool, normalizePrefs, DEFAULT_PREFS,
  newQuickState, resolveAttempt, newFlipState, resolveTurn,
  computeScore, computeStars, timeBonus, comboPoints, applyRecord, formatTime,
} from '../src/utils/matchGame.js';

const mk = (i, o = {}) => ({ id: `w${i}`, english: `word${i}`, vietnamese: `nghĩa ${i}`, level: 1, wordType: 'Word', ...o });
const many = (n, f = () => ({})) => Array.from({ length: n }, (_, i) => mk(i, f(i)));
const seeded = (seed = 7) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

test('normText ignores case, punctuation and extra spaces', () => {
  assert.equal(normText('  Hợp   tác! '), 'hợp tác');
  assert.equal(normText('hợp, tác'), normText('Hợp tác.'));
});

test('pickGameWords: right count, no duplicate Vietnamese or English', () => {
  const pool = [...many(10), mk(20, { vietnamese: 'NGHĨA 1!' }), mk(21, { english: 'Word2 ' })];
  for (let r = 0; r < 30; r++) {
    const got = pickGameWords(pool, 6, { rng: seeded(r + 1) });
    assert.equal(got.length, 6);
    assert.equal(new Set(got.map(w => normText(w.vietnamese))).size, 6);
    assert.equal(new Set(got.map(w => normText(w.english))).size, 6);
  }
});

test('pickGameWords: small pool returns what exists; all-duplicate pool returns 1', () => {
  assert.equal(pickGameWords(many(3), 8).length, 3);
  assert.equal(pickGameWords(many(5, () => ({ vietnamese: 'giống nhau' })), 6).length, 1);
  assert.equal(pickGameWords([], 6).length, 0);
});

test('pickGameWords: prefers low levels', () => {
  const pool = many(40, i => ({ level: i < 20 ? 1 : 5 }));
  let low = 0, total = 0;
  for (let r = 0; r < 200; r++) {
    for (const w of pickGameWords(pool, 6, { rng: seeded(r + 3) })) { total++; if (w.level === 1) low++; }
  }
  assert.ok(low / total > 0.7, `low-level share ${low / total}`);
});

test('pickGameWords: skips previous round words when the pool is big enough, reuses them otherwise', () => {
  const pool = many(12);
  const recent = new Set(pool.slice(0, 6).map(w => w.id));
  for (let r = 0; r < 20; r++) {
    assert.ok(pickGameWords(pool, 6, { recentIds: recent, rng: seeded(r + 1) }).every(w => !recent.has(w.id)));
  }
  assert.equal(pickGameWords(many(6), 6, { recentIds: new Set(many(6).map(w => w.id)) }).length, 6);
});

test('filterPool: level, type and hardOnly intersect', () => {
  const ws = [mk(1, { level: 1, hardMarked: true }), mk(2, { level: 1, wordType: 'Phrase', hardMarked: true }), mk(3, { level: 2, hardMarked: true }), mk(4)];
  assert.deepEqual(filterPool(ws, { level: 1, type: 'Word', hardOnly: true }).map(w => w.id), ['w1']);
  assert.equal(filterPool(ws, {}).length, 4);
  assert.equal(filterPool([{ ...mk(9), wordType: undefined }], { type: 'Word' }).length, 1);
});

test('normalizePrefs falls back on garbage', () => {
  assert.deepEqual(normalizePrefs(null), DEFAULT_PREFS);
  assert.equal(normalizePrefs({ pairs: 5, mode: 'x', level: 9 }).pairs, 6);
  assert.equal(normalizePrefs({ pairs: 8, mode: 'flip', speakOnMatch: false }).speakOnMatch, false);
});

test('resolveKinds: mixed only uses image-word for words with an image', () => {
  const ws = [mk(1), mk(2, { imageUrl: 'http://x/y.png' })];
  for (let r = 0; r < 50; r++) assert.notEqual(resolveKinds(ws, 'mixed', seeded(r + 1))[0], 'image-word');
  assert.deepEqual(resolveKinds(ws, 'listen-meaning'), ['listen-meaning', 'listen-meaning']);
});

test('buildRound: one left + one right card per word, snapshot is a copy', () => {
  const ws = many(6);
  const round = buildRound(ws, 'word-meaning');
  assert.equal(round.left.length, 6);
  assert.equal(round.right.length, 6);
  assert.deepEqual(new Set(round.left.map(c => c.pairId)), new Set(ws.map(w => w.id)));
  ws[0].level = 5;
  assert.equal(round.pairs.find(p => p.pairId === 'w0').word.level, 1);
});

test('level rule: right on first try -> true, once per word', () => {
  const s = newQuickState();
  const r = resolveAttempt(s, 'a', 'a');
  assert.deepEqual(r.levelUpdate, { pairId: 'a', remembered: true });
  assert.equal(resolveAttempt(r.state, 'a', 'a').levelUpdate, null); // matched words are locked
});

test('level rule: any wrong pick involving the word -> false, once, when finally matched', () => {
  let s = newQuickState();
  const writes = [];
  for (const [l, r] of [['a', 'b'], ['a', 'a'], ['b', 'b'], ['c', 'c']]) {
    const res = resolveAttempt(s, l, r);
    s = res.state;
    if (res.levelUpdate) writes.push(res.levelUpdate);
  }
  // a (left side of the wrong pick) and b (its meaning taken by mistake) both -> false; c untouched -> true
  assert.deepEqual(writes, [
    { pairId: 'a', remembered: false }, { pairId: 'b', remembered: false }, { pairId: 'c', remembered: true },
  ]);
  assert.equal(s.mistakes, 1);
  assert.equal(new Set(writes.map(w => w.pairId)).size, writes.length);
});

test('wrong pick resets combo and counts a mistake; combo bonus grows and caps', () => {
  let s = newQuickState();
  s = resolveAttempt(s, 'a', 'a').state;
  s = resolveAttempt(s, 'b', 'b').state;
  assert.equal(s.combo, 2);
  s = resolveAttempt(s, 'c', 'd').state;
  assert.equal(s.combo, 0);
  assert.equal(s.maxCombo, 2);
  assert.equal(s.comboBonus, comboPoints(1) + comboPoints(2));
  assert.deepEqual([1, 2, 3, 5, 9].map(comboPoints), [0, 20, 40, 80, 80]);
});

test('score = base + combo bonus + time bonus (never negative)', () => {
  assert.equal(computeScore({ mode: 'quick', pairs: 6, seconds: 1000, comboBonus: 0 }), 600);
  assert.equal(timeBonus('quick', 6, 16), 200);
  assert.equal(computeScore({ mode: 'quick', pairs: 6, seconds: 16, comboBonus: 120 }), 600 + 120 + 200);
});

test('stars: quick by mistakes, flip by turns', () => {
  assert.equal(computeStars({ mode: 'quick', pairs: 6, mistakes: 0 }), 3);
  assert.equal(computeStars({ mode: 'quick', pairs: 6, mistakes: 2 }), 2);
  assert.equal(computeStars({ mode: 'quick', pairs: 6, mistakes: 3 }), 1);
  assert.equal(computeStars({ mode: 'quick', pairs: 4, mistakes: 2 }), 1);
  assert.equal(computeStars({ mode: 'flip', pairs: 6, turns: 6 }), 3);
  assert.equal(computeStars({ mode: 'flip', pairs: 6, turns: 10 }), 2);
  assert.equal(computeStars({ mode: 'flip', pairs: 6, turns: 20 }), 1);
});

test('records: first game stores; faster / higher score breaks; separate per mode+pairs', () => {
  const r = applyRecord({}, 'quick', 6, { seconds: 30, score: 700 });
  assert.equal(r.brokeTime || r.brokeScore, false);
  const r2 = applyRecord(r.records, 'quick', 6, { seconds: 25, score: 650 });
  assert.equal(r2.brokeTime, true);
  assert.equal(r2.brokeScore, false);
  assert.deepEqual(r2.best, { bestTime: 25, bestScore: 700 });
  assert.equal(applyRecord(r2.records, 'quick', 4, { seconds: 99, score: 1 }).best.bestTime, 99);
  assert.equal(applyRecord({ 'quick-6': { bestTime: 'x' } }, 'quick', 6, { seconds: 5, score: 5 }).brokeTime, false);
});

test('flip turn: match locks pair; mismatch resets combo; same card is ignored', () => {
  const c = (id, pairId) => ({ id, pairId });
  let r = resolveTurn(newFlipState(), c('L-a', 'a'), c('R-a', 'a'));
  assert.equal(r.matched, true);
  assert.equal(r.state.turns, 1);
  r = resolveTurn(r.state, c('L-b', 'b'), c('R-c', 'c'));
  assert.equal(r.matched, false);
  assert.equal(r.state.combo, 0);
  assert.equal(r.state.turns, 2);
  assert.equal(resolveTurn(r.state, c('L-b', 'b'), c('L-b', 'b')).state.turns, 2);
});

test('retryWords pads to at least 2 and keeps wrong words first', () => {
  const ws = many(6);
  assert.deepEqual(retryWords(ws, new Set(['w3'])).map(w => w.id), ['w3', 'w0']);
  assert.deepEqual(retryWords(ws, new Set(['w1', 'w4'])).map(w => w.id), ['w1', 'w4']);
});

test('formatTime', () => {
  assert.equal(formatTime(75.9), '1:15');
  assert.equal(formatTime(-3), '0:00');
});
