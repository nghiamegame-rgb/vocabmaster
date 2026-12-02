// Pure edits on the Dictation snapshot { sentences, words } (tested in Node).
// Every edit returns a new snapshot; records are tombstoned, never removed.
import { normalizeWord, displayWord } from './dictationCheck.js';
import { liveRecords } from './dictationSyncMerge.js';
import { MAX_TITLE_CHARS } from './dictationParse.js';

export const emptyDictationData = () => ({ sentences: [], words: [] });

// A later edit always gets a strictly larger updatedAt than the record it replaces.
const bump = (record, now) => Math.max(now, (record?.updatedAt || 0) + 1);
const bumpAt = (at, now) => Math.max(now, (at || 0) + 1);

// Same thresholds as LEVEL_UP_THRESHOLD in src/hooks/useVocabStore.js (giống useVocabStore.js).
export const WORD_LEVEL_UP_THRESHOLD = { 1: 2, 2: 4, 3: 8, 4: 15 };

/** Next { level, currentStreak } after one answer; missing fields mean L1, streak 0. */
export function nextWordLevel(word, isCorrect) {
  const level = word?.level || 1;
  if (!isCorrect) return { level: Math.max(1, level - 1), currentStreak: 0 };
  const streak = (word?.currentStreak || 0) + 1;
  const threshold = WORD_LEVEL_UP_THRESHOLD[level];
  return threshold && streak >= threshold ? { level: level + 1, currentStreak: 0 } : { level, currentStreak: streak };
}

export function addLesson(data, { title, items, now = Date.now(), lessonId }) {
  const id = lessonId || `dl_${now.toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const lessonTitle = String(title || '').replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE_CHARS)
    || `Bài ${new Date(now).toLocaleDateString('vi-VN')}`;
  const sentences = items.map((item, order) => ({
    id: `${id}_${order}`, lessonId: id, lessonTitle, order,
    english: item.english, vietnamese: item.vietnamese || '',
    createdAt: now, updatedAt: now,
  }));
  return { data: { ...data, sentences: [...data.sentences, ...sentences] }, lessonId: id, lessonTitle };
}

export function deleteLesson(data, lessonId, now = Date.now()) {
  return {
    ...data,
    sentences: data.sentences.map(s => s.lessonId === lessonId && !s.deletedAt
      ? { ...s, deletedAt: now, updatedAt: bump(s, now) } : s),
  };
}

export function recordSentenceResult(data, sentenceId, isCorrect, deviceId, now = Date.now()) {
  return {
    ...data,
    sentences: data.sentences.map(s => {
      if (s.id !== sentenceId || s.deletedAt) return s;
      const attempts = { ...s.attempts, [deviceId]: (s.attempts?.[deviceId] || 0) + 1 };
      return { ...s, lastResult: isCorrect ? 'correct' : 'wrong', lastResultAt: Math.max(now, (s.lastResultAt || 0) + 1), attempts };
    }),
  };
}

/** Saves a word (identified by its lower-case form). An existing live word is left as is. */
export function saveWord(data, wordInput, now = Date.now()) {
  const rawWord = typeof wordInput === 'string' ? wordInput : wordInput?.word;
  const id = normalizeWord(rawWord);
  const shown = displayWord(rawWord);
  if (!id || !shown) return { data, status: 'invalid' };
  const existing = data.words.find(w => w.id === id);
  if (existing && !existing.deletedAt) return { data, status: 'exists' };
  const record = {
    ...(existing?.listen ? { listen: existing.listen } : {}),
    // Re-saved after deletion: level and star start over, with newer stamps so merge keeps the reset.
    ...(existing ? {
      level: 1, currentStreak: 0, levelAt: bumpAt(existing.levelAt, now),
      hardMarked: false, hardAt: bumpAt(existing.hardAt, now),
    } : {}),
    id, word: shown.slice(0, 100),
    sentenceId: '', sentence: '', lessonTitle: '',
    savedAt: now, updatedAt: bump(existing, now),
  };
  const words = existing ? data.words.map(w => w.id === id ? record : w) : [...data.words, record];
  return { data: { ...data, words }, status: 'saved' };
}

/** Saves many words at once; counts what happened to each. */
export function saveWords(data, list, now = Date.now()) {
  const counts = { saved: 0, exists: 0, invalid: 0 };
  let next = data;
  for (const word of list) {
    const result = saveWord(next, word, now);
    counts[result.status] += 1;
    next = result.data;
  }
  return { data: next, ...counts };
}

export function unsaveWord(data, wordId, now = Date.now()) {
  return {
    ...data,
    words: data.words.map(w => w.id === wordId && !w.deletedAt ? { ...w, deletedAt: now, updatedAt: bump(w, now) } : w),
  };
}

export function recordWordListen(data, wordId, isCorrect, deviceId) {
  return {
    ...data,
    words: data.words.map(w => {
      if (w.id !== wordId || w.deletedAt) return w;
      const mine = w.listen?.[deviceId] || { correct: 0, wrong: 0 };
      const next = isCorrect ? { ...mine, correct: (mine.correct || 0) + 1 } : { ...mine, wrong: (mine.wrong || 0) + 1 };
      return { ...w, listen: { ...w.listen, [deviceId]: next } };
    }),
  };
}

/** Level/streak after one listening answer. Does not touch updatedAt (merged as its own group). */
export function recordWordLevel(data, wordId, isCorrect, now = Date.now()) {
  return {
    ...data,
    words: data.words.map(w => (w.id !== wordId || w.deletedAt ? w
      : { ...w, ...nextWordLevel(w, isCorrect), levelAt: bumpAt(w.levelAt, now) })),
  };
}

/** Star on/off. Off stays as hardMarked:false + hardAt so an older star cannot come back on merge. */
export function toggleWordHard(data, wordId, now = Date.now()) {
  return {
    ...data,
    words: data.words.map(w => (w.id !== wordId || w.deletedAt ? w
      : { ...w, hardMarked: !w.hardMarked, hardAt: bumpAt(w.hardAt, now) })),
  };
}

/** Live lessons, oldest first, each with its live sentences in order. */
export function lessonsOf(data) {
  const byId = new Map();
  for (const s of liveRecords(data.sentences)) {
    if (!byId.has(s.lessonId)) byId.set(s.lessonId, { id: s.lessonId, title: s.lessonTitle, createdAt: s.createdAt, sentences: [] });
    byId.get(s.lessonId).sentences.push(s);
  }
  const lessons = [...byId.values()];
  for (const lesson of lessons) lesson.sentences.sort((a, b) => a.order - b.order);
  return lessons.sort((a, b) => (a.createdAt - b.createdAt) || (a.id < b.id ? -1 : 1));
}

export function lessonProgress(lesson) {
  const correct = lesson.sentences.filter(s => s.lastResult === 'correct').length;
  const wrong = lesson.sentences.filter(s => s.lastResult === 'wrong').length;
  return { correct, wrong, todo: lesson.sentences.length - correct - wrong };
}
