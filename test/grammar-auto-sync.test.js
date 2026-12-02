import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { test } from 'node:test';
import * as merge from '../src/utils/grammarSyncMerge.js';
import { applyUnderline, textKey, toCodepoints } from '../src/utils/sentenceUnderline.js';
import { editSentenceNote, moveSentenceNotes } from '../src/utils/sentenceNotes.js';
import { getGrammarSentence } from '../src/utils/grammarSentence.js';
import proxy from '../api/grammar-sync.js';

const question = (id = 'q1', extra = {}) => ({
  savedId: id, sentence: `${id} _____`, options: { A: 'a', B: 'b', C: 'c', D: 'd' },
  answer: 'A', topic: 'Tenses', savedAt: 1, hardMarked: false, userNotes: '', ...extra,
});
const cloud = (questions = [question()], revision = 3, review = {}) => ({
  savedQuestions: questions, serverRevision: revision, reviewProgress: review,
});
const deferred = () => {
  let resolve;
  const promise = new Promise(r => { resolve = r; });
  return { promise, resolve };
};
const read = file => readFileSync(new URL(file, import.meta.url), 'utf8');
const load = (context, file, names) => vm.runInContext(
  read(file).replace(/^\uFEFF/, '').replace(/^import\s[\s\S]*?;\r?\n/gm, '').replace(/\bexport /g, '')
    + `\n;({${names.join(',')}})`, context, { filename: file },
);

// Execute the application hook with a small deterministic hook lifecycle and
// deferred network/timers. No copied sync logic, renderer dependency or real IO.
function harness({ questions = [], review = {}, pending = false, revision = 0, endpoint = '', fetchCloud, pushCloud, failWrite = () => false } = {}) {
  const storage = new Map([
    ['vocabmaster_grammar_saved', JSON.stringify(questions)],
    ['vocabmaster_grammar_review', JSON.stringify(review)],
    ['vocabmaster_grammar_pending', String(pending)],
    ['vocabmaster_grammar_revision', String(revision)],
    ['vocabmaster_grammar_cloud_url', endpoint],
  ]);
  const slots = [], effects = [], timers = new Map(), listeners = new Map();
  const gets = [], posts = [];
  let cursor = 0, dirty = false, result, timerId = 0;
  const changed = (a, b) => !a || a.length !== b.length || a.some((v, i) => !Object.is(v, b[i]));
  const context = vm.createContext({
    ...merge, applyUnderline, textKey, toCodepoints, editSentenceNote, moveSentenceNotes, getGrammarSentence, console,
    localStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => {
        if (failWrite(key)) throw new Error('Storage unavailable');
        storage.set(key, String(value));
      },
      removeItem: key => storage.delete(key),
    },
    window: {
      addEventListener: (name, fn) => listeners.set(name, fn),
      removeEventListener: (name, fn) => { if (listeners.get(name) === fn) listeners.delete(name); },
    },
    setTimeout: fn => { timers.set(++timerId, fn); return timerId; },
    clearTimeout: id => timers.delete(id),
    useState(initial) {
      const i = cursor++;
      if (!slots[i]) slots[i] = { value: typeof initial === 'function' ? initial() : initial };
      return [slots[i].value, value => {
        const next = typeof value === 'function' ? value(slots[i].value) : value;
        if (!Object.is(slots[i].value, next)) { slots[i].value = next; dirty = true; }
      }];
    },
    useRef(initial) {
      const i = cursor++;
      return slots[i] ??= { current: initial };
    },
    useCallback(fn, deps) {
      const i = cursor++;
      if (!slots[i] || changed(slots[i].deps, deps)) slots[i] = { value: fn, deps };
      return slots[i].value;
    },
    useEffect(fn, deps) {
      const i = cursor++;
      if (!slots[i] || changed(slots[i].deps, deps)) {
        const previous = slots[i];
        slots[i] = { deps, effect: fn };
        effects.push(() => { previous?.cleanup?.(); slots[i].cleanup = fn(); });
      }
    },
    fetchGrammarFromCloud: async (url, report) => { gets.push(url); return fetchCloud ? fetchCloud(url, report) : cloud(); },
    pushGrammarToCloud: async payload => {
      posts.push(payload);
      return pushCloud ? pushCloud(payload) : { ok: true, revision: payload.expectedRevision + 1 };
    },
  });
  const storageApi = load(context, '../src/utils/grammarStorage.js', [
    'getSavedQuestions', 'saveSavedQuestions', 'getGrammarStats', 'saveGrammarStats',
    'getReviewProgress', 'saveReviewProgress', 'getGrammarRevision', 'saveGrammarRevision',
    'getGrammarCloudUrl', 'saveGrammarCloudUrl', 'hasGrammarPending', 'setGrammarPending',
    'isGrammarDueForReview', 'calcNextReviewAt', 'GRAMMAR_REVIEW_INTERVALS',
    'getAllUnderlines', 'getUnderlinesForKey', 'saveUnderlinesForKey', 'migrateUnderlineKey',
  ]);
  Object.assign(context, storageApi);
  Object.assign(context, load(context, '../src/utils/sentenceNotes.js', ['readSentenceNotes', 'writeSentenceNotes']));
  // This harness invokes the hook through its simulated lifecycle, outside React.
  const { useGrammarStore: invokeStore } = load(context, '../src/hooks/useGrammarStore.js', ['useGrammarStore']);
  function render() {
    dirty = false;
    cursor = 0;
    result = invokeStore();
    for (const effect of effects.splice(0)) effect();
  }
  async function settle() {
    for (let i = 0; i < 15; i++) { await Promise.resolve(); if (dirty) render(); }
  }
  render();
  return {
    get state() { if (dirty) render(); return result; },
    storage, gets, posts, settle, storageApi,
    async tick() { const batch = [...timers.values()]; timers.clear(); batch.forEach(fn => fn()); await settle(); },
    async online() { listeners.get('online')?.(); await settle(); },
    unmount() { slots.forEach(slot => slot?.cleanup?.()); },
    // React StrictMode's setup -> cleanup -> setup replay.
    replayEffects() { slots.forEach(slot => { if (slot?.effect) { slot.cleanup?.(); slot.cleanup = slot.effect(); } }); },
  };
}

test('sentence activity preserves legacy stats and uses existing L1–L5 scheduling', async () => {
  const h = harness();
  await h.settle();
  h.state.recordGrammarSession({ topic: 'Tenses', total: 5, correct: 3 });
  const before = JSON.parse(JSON.stringify(h.state.grammarStats));
  h.state.recordGrammarSession({ mode: 'sentence-analysis', activity: 'practice', topic: 'Tenses', total: 4 });
  h.state.recordReview('q1', true);
  assert.equal(h.state.reviewProgress.q1.level, 2);
  assert.ok(h.state.reviewProgress.q1.nextReviewAt > Date.now() + 2.9 * 86400000);
  h.state.recordReview('q1', false);
  assert.equal(h.state.reviewProgress.q1.level, 1);
  assert.equal(h.state.reviewProgress.q1.totalReviews, 2);
  assert.equal(h.state.reviewProgress.q1.wrongCount, 1);
  assert.ok(h.state.reviewProgress.q1.nextReviewAt > Date.now() + 0.9 * 86400000);
  const after = h.state.grammarStats;
  for (const key of Object.keys(before)) assert.equal(JSON.stringify(after[key]), JSON.stringify(before[key]));
  assert.equal(after.sentenceActivity.analyzed, 4);
  assert.equal(after.sentenceActivity.reviewed, 2);
  assert.equal(after.sentenceActivity.understood, 1);
  // Empty sessions and returning from the results page must not create activity.
  h.state.recordGrammarSession({ mode: 'sentence-analysis', activity: 'practice', total: 0 });
  assert.equal(h.state.grammarStats.sentenceActivity.sessions.length, 3);
  h.unmount();
});

test('review retains extra legacy progress fields and handles missing counters', async () => {
  const h = harness({ questions: [question()], review: { q1: { level: 5, legacyNote: 'keep' } }, fetchCloud: () => cloud([], 0) });
  await h.settle();
  h.state.recordReview('q1', true);
  assert.equal(h.state.reviewProgress.q1.level, 5);
  assert.equal(h.state.reviewProgress.q1.totalReviews, 1);
  assert.equal(h.state.reviewProgress.q1.wrongCount, 0);
  assert.equal(h.state.reviewProgress.q1.legacyNote, 'keep');
  h.unmount();
});

test('review only acknowledges persisted progress/stats/pending; failures retry once without changing refs or replay', async () => {
  for (const key of ['vocabmaster_grammar_pending', 'vocabmaster_grammar_stats', 'vocabmaster_grammar_review']) {
    let failing = '';
    const get = deferred();
    const h = harness({ questions: [question()], fetchCloud: () => get.promise, failWrite: key => key === failing });
    const before = new Map(h.storage);
    failing = key;
    assert.equal(h.state.recordReview('q1', false).ok, false);
    assert.deepEqual(h.storage, before);
    assert.equal(h.state.reviewProgress.q1, undefined);
    assert.equal(h.state.hasPending, false);
    failing = '';
    get.resolve(cloud([question()], 2)); await h.settle();
    assert.equal(h.state.reviewProgress.q1, undefined, 'failed review must not replay into cloud merge');
    assert.equal(h.state.recordReview('q1', false).ok, true);
    assert.equal(h.state.reviewProgress.q1.level, 1);
    assert.equal(h.state.reviewProgress.q1.totalReviews, 1);
    assert.equal(h.state.reviewProgress.q1.wrongCount, 1);
    assert.equal(h.state.grammarStats.sentenceActivity.reviewed, 1);
    await h.tick();
    assert.equal(h.posts.at(-1).reviewProgress.q1.totalReviews, 1);
    h.unmount();
  }
});

test('review rejects a removed question without creating orphan progress', async () => {
  const h = harness(); await h.settle();
  const before = new Map(h.storage);
  assert.equal(h.state.recordReview('removed', true).ok, false);
  assert.deepEqual(h.storage, before);
  h.unmount();
});

test('default endpoint, startup hydration, no upload before successful GET', async () => {
  const get = deferred();
  const h = harness({ fetchCloud: () => get.promise });
  assert.equal(h.gets[0], '/api/grammar-sync');
  h.state.saveQuestion({ ...question('local'), savedId: undefined });
  await h.tick();
  assert.equal(h.posts.length, 0);
  get.resolve(cloud([question('server')], 8));
  await h.settle();
  await h.tick();
  assert.equal(h.posts.length, 1);
  assert.equal(h.posts[0].savedQuestions.length, 2);
  assert.equal(h.posts[0].expectedRevision, 8);
  assert.equal(h.state.hasPending, false);
});

test('clean startup downloads IDs, notes, stars and review without POST', async () => {
  const h = harness({ fetchCloud: () => cloud([question('q1', { userNotes: 'note', hardMarked: true })], 4, { q1: { level: 5 } }) });
  await h.settle();
  await h.tick();
  assert.equal(h.posts.length, 0);
  assert.equal(h.state.savedQuestions[0].userNotes, 'note');
  assert.equal(h.state.savedQuestions[0].hardMarked, true);
  assert.equal(h.state.reviewProgress.q1.level, 5);
  assert.equal(h.state.syncStatus, 'ok');
});

test('startup preserves non-pending local data and merges a concurrent cloud update through CAS', async () => {
  let gets = 0, posts = 0;
  const h = harness({
    pending: false,
    questions: [question('local'), question('shared', { userNotes: 'local note', hardMarked: true })],
    review: { local: { level: 3 }, shared: { level: 4, totalReviews: 6 } },
    fetchCloud: () => cloud([
      question('shared', { userNotes: 'cloud note' }), question('remote'),
      ...(gets++ ? [question('concurrent')] : []),
    ], gets === 1 ? 8 : 9, { shared: { level: 2, totalReviews: 7 }, remote: { level: 5 } }),
    pushCloud: p => ++posts === 1
      ? { ok: false, error: 'conflict' }
      : { ok: true, revision: p.expectedRevision + 1 },
  });
  await h.settle();
  assert.equal(h.posts.length, 0);
  assert.equal(h.state.hasPending, true);
  assert.equal(JSON.parse(h.storage.get('vocabmaster_grammar_saved')).length, 3);
  assert.equal(JSON.parse(h.storage.get('vocabmaster_grammar_review')).local.level, 3);
  await h.tick();
  assert.equal(h.posts.length, 2);
  assert.equal(h.posts[0].expectedRevision, 8);
  const retry = h.posts[1];
  assert.equal(retry.expectedRevision, 9);
  assert.equal(retry.savedQuestions.length, 4);
  assert.equal(retry.savedQuestions.find(q => q.savedId === 'shared').userNotes, 'local note');
  assert.equal(retry.savedQuestions.find(q => q.savedId === 'shared').hardMarked, true);
  assert.equal(retry.reviewProgress.local.level, 3);
  assert.equal(retry.reviewProgress.shared.level, 4);
  assert.equal(retry.reviewProgress.shared.totalReviews, 7);
  assert.equal(retry.reviewProgress.remote.level, 5);
  assert.equal(h.state.hasPending, false);
});

test('startup preserves review-only local data even without pending changes', async () => {
  const h = harness({ review: { q1: { level: 5, totalReviews: 12 } }, pending: false });
  await h.settle();
  assert.equal(h.state.reviewProgress.q1.level, 5);
  assert.equal(h.state.hasPending, true);
  await h.tick();
  assert.equal(h.posts.length, 1);
  assert.equal(h.posts[0].reviewProgress.q1.totalReviews, 12);
  assert.equal(h.posts[0].savedQuestions[0].savedId, 'q1');
  assert.equal(h.state.hasPending, false);
});

test('legacy custom endpoint stays configured; reset restores proxy and fetches', async () => {
  const endpoint = 'https://script.google.com/macros/s/legacy/exec';
  const h = harness({ endpoint });
  await h.settle();
  assert.equal(h.gets[0], endpoint);
  h.storageApi.saveGrammarCloudUrl('');
  h.state.setCloudConfigured();
  await h.settle();
  assert.equal(h.gets.at(-1), '/api/grammar-sync');
});

test('empty pending cache with confirmed empty cloud does not issue an empty POST', async () => {
  const h = harness({ pending: true, fetchCloud: () => cloud([], 0) });
  await h.settle();
  await h.tick();
  assert.equal(h.posts.length, 0);
  assert.equal(h.state.hasPending, false);
  assert.equal(h.state.syncStatus, 'ok');
});

test('failed initial GET blocks writes, preserves pending and retries on reconnect', async () => {
  let offline = true;
  const h = harness({ questions: [question()], pending: true, fetchCloud: () => offline ? null : cloud([question('remote')]) });
  await h.settle();
  h.state.updateNotes('q1', 'offline note');
  await h.tick();
  assert.equal(h.posts.length, 0);
  assert.equal(h.state.syncStatus, 'error');
  assert.equal(h.state.hasPending, true);
  offline = false;
  await h.online();
  await h.tick();
  assert.equal(h.posts[0].savedQuestions.length, 2);
  assert.equal(h.posts[0].savedQuestions.find(q => q.savedId === 'q1').userNotes, 'offline note');
});

test('edits during POST remain pending and get a second upload with new revision', async () => {
  const first = deferred();
  let calls = 0;
  const h = harness({ pushCloud: p => ++calls === 1 ? first.promise : { ok: true, revision: p.expectedRevision + 1 } });
  await h.settle();
  h.state.updateNotes('q1', 'first');
  await h.tick();
  h.state.updateNotes('q1', 'latest');
  h.state.recordReview('q1', true);
  await h.tick(); // Previously this timer could be consumed while a POST was busy.
  first.resolve({ ok: true, revision: 4 });
  await h.settle();
  assert.equal(h.state.hasPending, true);
  assert.equal(h.storage.get('vocabmaster_grammar_pending'), 'true');
  await h.tick();
  assert.equal(h.posts.length, 2);
  assert.equal(h.posts[1].savedQuestions[0].userNotes, 'latest');
  assert.equal(h.posts[1].reviewProgress.q1.level, 2);
  assert.equal(h.posts[1].expectedRevision, 4);
  assert.equal(h.state.hasPending, false);
});

test('CAS retry uses fresh edits; clears, unmarks and review demotion survive conflict GET', async () => {
  const conflictGet = deferred();
  let gets = 0, posts = 0;
  const initial = cloud([question('q1', { userNotes: 'old', hardMarked: true })], 3, {
    q1: { level: 4, wrongCount: 0, totalReviews: 4 },
  });
  const h = harness({
    fetchCloud: () => ++gets === 1 ? initial : conflictGet.promise,
    pushCloud: p => ++posts === 1 ? { ok: false, error: 'conflict' } : { ok: true, revision: p.expectedRevision + 1 },
  });
  await h.settle();
  h.state.updateNotes('q1', 'first edit');
  await h.tick();
  h.state.updateNotes('q1', '');
  h.state.toggleHardMark('q1');
  h.state.recordReview('q1', false);
  conflictGet.resolve({ ...initial, savedQuestions: [...initial.savedQuestions, question('q2')], serverRevision: 6 });
  await h.settle();
  assert.equal(h.posts.length, 2);
  const retry = h.posts[1];
  assert.equal(retry.expectedRevision, 6);
  assert.equal(retry.savedQuestions.length, 2);
  assert.equal(retry.savedQuestions.find(q => q.savedId === 'q1').userNotes, '');
  assert.equal(retry.savedQuestions.find(q => q.savedId === 'q1').hardMarked, false);
  assert.equal(retry.reviewProgress.q1.level, 3);
  assert.equal(retry.reviewProgress.q1.totalReviews, 5);
});

test('endpoint changes refetch and ignore old responses, including old POST acknowledgements', async () => {
  const oldPost = deferred(), newGet = deferred();
  const h = harness({
    fetchCloud: url => url === '/api/new-grammar' ? newGet.promise : cloud(),
    pushCloud: () => oldPost.promise,
  });
  await h.settle();
  h.state.updateNotes('q1', 'pending');
  await h.tick();
  h.storageApi.saveGrammarCloudUrl('/api/new-grammar');
  h.state.setCloudConfigured(true);
  await h.settle();
  assert.equal(h.gets.at(-1), '/api/new-grammar');
  oldPost.resolve({ ok: true, revision: 99 });
  await h.settle();
  assert.equal(h.state.hasPending, true);
  assert.notEqual(h.storage.get('vocabmaster_grammar_revision'), '99');
  newGet.resolve(cloud([question('new')], 12));
  await h.settle();
  await h.tick();
  assert.equal(h.posts.at(-1).url, '/api/new-grammar');
  assert.equal(h.posts.at(-1).expectedRevision, 12);
});

test('StrictMode replay and unmount ignore stale GET without changing local data', async () => {
  const requests = [];
  const h = harness({ fetchCloud: () => { const d = deferred(); requests.push(d); return d.promise; } });
  h.replayEffects();
  requests[1].resolve(cloud([question('fresh')], 5));
  await h.settle();
  requests[0].resolve(cloud([question('stale')], 1));
  await h.settle();
  assert.equal(h.state.savedQuestions[0].savedId, 'fresh');
  const promise = h.state.syncFromCloud();
  h.unmount();
  requests[2].resolve(cloud([question('late')], 7));
  await promise;
  assert.equal(JSON.parse(h.storage.get('vocabmaster_grammar_saved'))[0].savedId, 'fresh');
});

test('empty cloud preserves local questions and progress; fresh empty cache never erases cloud', async () => {
  const h = harness({ questions: [question()], review: { q1: { level: 5 } }, fetchCloud: () => cloud([], 2) });
  await h.settle();
  await h.tick();
  assert.equal(h.posts[0].savedQuestions.length, 1);
  assert.equal(h.posts[0].reviewProgress.q1.level, 5);
  assert.equal(h.posts[0].confirmEmpty, false);
  const fresh = harness();
  await fresh.settle();
  await fresh.tick();
  assert.equal(fresh.posts.length, 0);
});

test('explicit deletion after hydration removes the final question (sent as a tombstone)', async () => {
  const h = harness();
  await h.settle();
  h.state.unsaveQuestion('q1');
  await h.tick();
  // The record travels as a tombstone, so no live question remains and no empty write is needed.
  assert.equal(h.posts[0].savedQuestions.filter(q => !q.deletedAt).length, 0);
  assert.ok(h.posts[0].savedQuestions.find(q => q.savedId === 'q1').deletedAt > 0);
  assert.equal(h.state.savedQuestions.length, 0);
});

test('push failure keeps pending and a manual retry fetches before uploading', async () => {
  let failed = true;
  const h = harness({ pushCloud: p => failed ? { ok: false, error: 'network' } : { ok: true, revision: p.expectedRevision + 1 } });
  await h.settle();
  h.state.updateNotes('q1', 'saved locally');
  await h.tick();
  // A network failure is transient: three waits (each followed by GET + resend), then an error.
  for (let i = 0; i < 3; i++) { assert.equal(h.state.syncStatus, 'syncing'); await h.tick(); }
  assert.equal(h.posts.length, 4);
  assert.equal(h.state.hasPending, true);
  assert.equal(h.state.syncStatus, 'error');
  assert.match(h.state.syncError, /Mất kết nối/);
  failed = false;
  const gets = h.gets.length;
  await h.state.syncFromCloud();
  await h.tick();
  assert.equal(h.gets.length, gets + 1);
  assert.equal(h.state.hasPending, false);
});

test('cloud client rejects malformed snapshots and unverified acknowledgements', async () => {
  let body, status = 200;
  const context = vm.createContext({
    ...merge, getGrammarCloudUrl: () => '/api/grammar-sync',
    fetch: async () => ({ ok: status === 200, status, json: async () => body }),
  });
  const client = load(context, '../src/utils/grammarCloud.js', ['fetchGrammarFromCloud', 'pushGrammarToCloud']);
  for (const invalid of [
    { savedQuestions: [] },
    { ok: true, savedQuestions: [], reviewProgress: {}, revision: '3' },
    { ok: true, savedQuestions: [null], reviewProgress: {}, revision: 3 },
    { ok: true, savedQuestions: [], reviewProgress: [], revision: 3 },
  ]) {
    body = invalid;
    assert.equal(await client.fetchGrammarFromCloud(), null);
  }
  body = { ok: true, savedQuestions: [question()], reviewProgress: {}, revision: 3 };
  assert.equal((await client.fetchGrammarFromCloud()).serverRevision, 3);
  for (const invalid of [{ ok: true }, { ok: true, revision: 3, written: 1 }, { ok: true, revision: 4, written: 0 }]) {
    body = invalid;
    assert.equal((await client.pushGrammarToCloud({ savedQuestions: [question()], expectedRevision: 3 })).ok, false);
  }
  body = { ok: true, revision: 4, written: 1 };
  assert.equal((await client.pushGrammarToCloud({ savedQuestions: [question()], expectedRevision: 3 })).ok, true);
  status = 500;
  assert.equal((await client.pushGrammarToCloud({ savedQuestions: [question()], expectedRevision: 3 })).ok, false);
});

test('proxy forwards existing Apps Script protocol and secret without real network', async () => {
  const originalFetch = globalThis.fetch;
  const originalUrl = process.env.GRAMMAR_APPS_SCRIPT_URL;
  const originalSecret = process.env.GRAMMAR_SYNC_SECRET;
  const requests = [];
  let upstream = { ok: true, savedQuestions: [question()], reviewProgress: { q1: { level: 4 } }, revision: 2 };
  process.env.GRAMMAR_APPS_SCRIPT_URL = 'https://example.invalid/exec';
  process.env.GRAMMAR_SYNC_SECRET = 'test-only-secret';
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options });
    return { ok: true, json: async () => upstream };
  };
  const response = () => ({
    code: 0, body: null, setHeader() {},
    status(code) { this.code = code; return this; },
    json(body) { this.body = body; return this; },
  });
  try {
    const get = response();
    await proxy({ method: 'GET' }, get);
    assert.equal(new URL(requests[0].url).searchParams.get('secret'), 'test-only-secret');
    assert.equal(get.body.reviewProgress.q1.level, 4);
    const payload = { action: 'save', expectedRevision: 2, savedQuestions: [question()], reviewProgress: { q1: { level: 4 } }, confirmEmpty: false };
    upstream = { ok: true, revision: 3, written: 1 };
    const post = response();
    await proxy({ method: 'POST', body: JSON.stringify(payload) }, post);
    assert.deepEqual(JSON.parse(requests[1].options.body), { ...payload, secret: 'test-only-secret' });
    assert.equal(post.code, 200);
    assert.equal(post.body.revision, 3);
    upstream = { ok: false, error: 'conflict', serverRevision: 4 };
    const conflict = response();
    await proxy({ method: 'POST', body: payload }, conflict);
    assert.equal(conflict.code, 409);
    delete process.env.GRAMMAR_APPS_SCRIPT_URL;
    const missing = response();
    await proxy({ method: 'GET' }, missing);
    assert.equal(missing.code, 503);
  } finally {
    globalThis.fetch = originalFetch;
    for (const [key, value] of [['GRAMMAR_APPS_SCRIPT_URL', originalUrl], ['GRAMMAR_SYNC_SECRET', originalSecret]]) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});

test('failed local save keeps the previous state, reports an error and does not mark pending', async () => {
  let failing = '';
  const h = harness({ fetchCloud: () => cloud([question()], 3), failWrite: key => key === failing });
  await h.settle();
  const savedBefore = h.storage.get('vocabmaster_grammar_saved');
  const reviewBefore = h.storage.get('vocabmaster_grammar_review');
  failing = 'vocabmaster_grammar_saved';
  assert.doesNotThrow(() => h.state.toggleHardMark('q1'));
  assert.equal(h.state.savedQuestions[0].hardMarked, false);
  assert.ok(h.state.storageError.length > 0);
  assert.equal(h.storage.get('vocabmaster_grammar_saved'), savedBefore);
  assert.equal(h.state.hasPending, false);
  // The second write failing rolls back the first one.
  failing = 'vocabmaster_grammar_review';
  assert.doesNotThrow(() => h.state.toggleHardMark('q1'));
  assert.equal(h.storage.get('vocabmaster_grammar_saved'), savedBefore);
  assert.equal(h.storage.get('vocabmaster_grammar_review'), reviewBefore);
  assert.equal(h.state.savedQuestions[0].hardMarked, false);
  await h.tick();
  assert.equal(h.posts.length, 0);
  failing = '';
  h.state.toggleHardMark('q1');
  assert.equal(h.state.savedQuestions[0].hardMarked, true);
  assert.equal(h.state.storageError, '');
  assert.equal(JSON.parse(h.storage.get('vocabmaster_grammar_saved'))[0].hardMarked, true);
});

test('a failed cloud adoption does not advance the local revision', async () => {
  const h = harness({ fetchCloud: () => cloud([question()], 7), failWrite: key => key === 'vocabmaster_grammar_saved' });
  await h.settle();
  assert.equal(h.storage.get('vocabmaster_grammar_revision'), '0');
  assert.equal(h.state.syncStatus, 'error');
  assert.equal(h.state.savedQuestions.length, 0);
  assert.ok(h.state.storageError.length > 0);
});

test('stats save failure inside the effect does not crash the store', async () => {
  const h = harness({ failWrite: key => key === 'vocabmaster_grammar_stats' });
  await h.settle();
  assert.doesNotThrow(() => {
    h.state.recordGrammarSession({ mode: 'sentence-analysis', activity: 'practice', topic: 'Tenses', total: 2 });
    return h.state.grammarStats;
  });
  assert.equal(h.state.grammarStats.sentenceActivity.analyzed, 2);
});

test('merge keeps tombstones: a deleted sentence is not revived by a stale device; legacy data is unchanged', () => {
  const live = question('q1', { savedAt: 5 });
  const dead = question('q1', { savedAt: 5, deletedAt: 100 });
  assert.equal(merge.mergeSavedQuestions([dead], [live])[0].deletedAt, 100);
  assert.equal(merge.mergeSavedQuestions([live], [dead])[0].deletedAt, 100);
  assert.equal(merge.mergeSavedQuestions([question('q1', { deletedAt: 50 })], [question('q1', { deletedAt: 90 })])[0].deletedAt, 90);
  const legacy = merge.mergeSavedQuestions([question('q1')], [question('q2')]);
  assert.ok(legacy.every(q => !('deletedAt' in q)), 'records without tombstones keep their shape');
});

test('deleting a sentence leaves a tombstone that survives a stale cloud copy', async () => {
  const fetches = [cloud([question('q1'), question('q2')], 3, { q1: { level: 3 } })];
  const h = harness({ fetchCloud: () => fetches.shift() || cloud([question('q1'), question('q2')], 4, { q1: { level: 3 } }) });
  await h.settle();
  h.state.unsaveQuestion('q1');
  assert.deepEqual(h.state.savedQuestions.map(q => q.savedId), ['q2']);
  assert.equal(h.state.isQuestionSaved(question('q1').sentence), false);
  const stored = JSON.parse(h.storage.get('vocabmaster_grammar_saved'));
  assert.ok(stored.find(q => q.savedId === 'q1').deletedAt > 0, 'tombstone kept locally');
  await h.tick();
  const sent = h.posts[0].savedQuestions.find(q => q.savedId === 'q1');
  assert.ok(sent.deletedAt > 0, 'tombstone sent to the cloud');
  assert.equal(h.posts[0].reviewProgress.q1, undefined);
  // Another (stale) device still has q1 alive in the cloud: it must not come back.
  await h.online();
  assert.deepEqual(h.state.savedQuestions.map(q => q.savedId), ['q2']);
  assert.equal(h.state.reviewProgress.q1, undefined);
  // The same sentence can be saved again as a new record.
  assert.equal(h.state.saveQuestion({ ...question('q1'), savedId: undefined }), 'saved');
  assert.equal(h.state.savedQuestions.filter(q => q.sentence === question('q1').sentence).length, 1);
  assert.notEqual(h.state.savedQuestions.find(q => q.sentence === question('q1').sentence).savedId, 'q1');
});

// Fake Apps Script with the real CAS rule (expectedRevision must equal the
// server revision; a write bumps it by one). `lose` simulates a response that
// never reaches the browser although the write was committed (e.g. a timeout page).
// `plan` scripts the next replies: 'busy' (503, nothing written), 'late' (written,
// but the proxy gave up after 25 s: 502 proxy_failed); then normal replies.
function casServer(questions) {
  const server = { revision: 3, savedQuestions: questions, reviewProgress: {}, lose: false, writes: 0, plan: [], getPlan: [], log: [] };
  server.get = (url, report) => {
    server.log.push('GET');
    if (server.getPlan.shift() === 'busy') { report?.({ error: 'busy', message: 'HTTP 503' }); return null; }
    return cloud(structuredClone(server.savedQuestions), server.revision, structuredClone(server.reviewProgress));
  };
  server.post = p => {
    const mode = server.plan.shift();
    server.log.push(`POST:${mode || 'ok'}`);
    if (mode === 'busy') return { ok: false, error: 'busy', message: 'Server is busy processing another request.' };
    if (p.expectedRevision !== server.revision) return { ok: false, error: 'conflict', serverRevision: server.revision };
    if (mode === 'late') {
      Object.assign(server, { savedQuestions: structuredClone(p.savedQuestions), reviewProgress: structuredClone(p.reviewProgress) });
      server.revision++;
      server.writes++;
      return { ok: false, error: 'proxy_failed', message: 'Server error (HTTP 502)' };
    }
    Object.assign(server, { savedQuestions: structuredClone(p.savedQuestions), reviewProgress: structuredClone(p.reviewProgress) });
    server.revision++;
    server.writes++;
    return server.lose ? { ok: false, error: 'invalid_response', message: 'Could not parse JSON response from server (HTTP 504).' }
      : { ok: true, revision: server.revision };
  };
  return server;
}

test('rapid "Đã hiểu" clicks with underline edits and another tab writing never show a sync error', async () => {
  const server = casServer([question('q1'), question('q2'), question('q3')]);
  const h = harness({ fetchCloud: server.get, pushCloud: server.post });
  await h.settle();
  for (const id of ['q1', 'q2', 'q3']) {
    assert.equal(h.state.recordReview(id, true).ok, true);
    h.state.updateUnderlines(textKey(`${id} _____`), 0, 2, 'yellow');
    await h.tick();
    // Another tab/device writes between our pushes: our revision becomes stale.
    server.revision++;
    assert.notEqual(h.state.syncStatus, 'error');
  }
  await h.tick();
  assert.equal(h.state.syncStatus, 'ok');
  assert.deepEqual(Object.keys(server.reviewProgress).sort(), ['q1', 'q2', 'q3']);
  // Underlines are local-only and never reach the cloud payload.
  assert.ok(h.posts.every(p => !('underlines' in p)));
});

test('a lost acknowledgement shows the real error, then the next push recovers without losing data', async () => {
  const server = casServer([question('q1'), question('q2')]);
  const h = harness({ fetchCloud: server.get, pushCloud: server.post });
  await h.settle();
  server.lose = true;
  h.state.recordReview('q1', true);
  for (let i = 0; i < 4; i++) await h.tick(); // first push + three bounded retries
  assert.equal(server.writes, 4); // committed on the server every time...
  assert.equal(h.state.syncStatus, 'error'); // ...but the browser never saw a reply
  assert.match(h.state.syncError, /invalid_response/);
  assert.match(h.state.syncError, /HTTP 504/);
  server.lose = false;
  h.state.recordReview('q2', false);
  await h.tick();
  assert.equal(h.state.syncStatus, 'ok');
  assert.equal(h.state.syncError, '');
  assert.equal(server.reviewProgress.q1.level, 2);
  assert.equal(server.reviewProgress.q2.wrongCount, 1);
});

test('a failed download reports its reason instead of a bare error', async () => {
  const h = harness({ fetchCloud: (url, report) => { report?.({ error: 'busy', message: 'HTTP 503' }); return null; } });
  await h.settle();
  assert.equal(h.state.syncStatus, 'error');
  assert.match(h.state.syncError, /busy/);
});

test('503/502 interleaved with late writes while clicking "Đã hiểu": waits, GETs before each resend, loses nothing', async () => {
  const server = casServer([question('q1'), question('q2'), question('q3')]);
  const h = harness({ fetchCloud: server.get, pushCloud: server.post });
  await h.settle();
  server.plan = ['late', 'busy']; // with the busy GET: three failures in a row (the retry budget)
  server.getPlan = [undefined, 'busy']; // the second GET also meets a busy server
  h.state.recordReview('q1', true);
  await h.tick(); // debounce -> POST late (written, 502)
  assert.equal(h.state.syncStatus, 'syncing');
  assert.match(h.state.syncError, /quá chậm/);
  h.state.recordReview('q2', false); // clicked while waiting
  h.state.updateUnderlines(textKey('q2 _____'), 0, 2, 'yellow');
  for (let i = 0; i < 6 && h.state.syncStatus !== 'ok'; i++) {
    h.state.recordReview('q3', true); // keep clicking
    assert.notEqual(h.state.syncStatus, 'error');
    await h.tick();
  }
  await h.tick();
  assert.equal(h.state.syncStatus, 'ok');
  assert.equal(h.state.syncError, '');
  assert.equal(h.state.hasPending, false);
  // Every resend after a failure was preceded by a GET; no CAS conflict happened.
  const posts = server.log.map((entry, i) => [entry, server.log[i - 1]]).filter(([entry]) => entry.startsWith('POST')).slice(1);
  assert.ok(posts.every(([, before]) => before === 'GET'), server.log.join(' '));
  assert.ok(h.posts.every(p => p.expectedRevision <= server.revision));
  // Nothing lost: server and local copies agree with every click.
  assert.equal(server.reviewProgress.q1.level, 2);
  assert.equal(server.reviewProgress.q2.wrongCount, 1);
  assert.equal(server.reviewProgress.q3.totalReviews, h.state.reviewProgress.q3.totalReviews);
  assert.equal(JSON.stringify(server.reviewProgress), JSON.stringify(h.state.reviewProgress));
  assert.equal(server.savedQuestions.length, 3);
});

test('a server that stays busy ends in a friendly error, keeping every local change pending', async () => {
  const server = casServer([question('q1')]);
  const h = harness({ fetchCloud: server.get, pushCloud: server.post });
  await h.settle();
  server.plan = Array(10).fill('busy');
  h.state.recordReview('q1', true);
  for (let i = 0; i < 5; i++) await h.tick();
  assert.equal(h.state.syncStatus, 'error');
  assert.match(h.state.syncError, /^Máy chủ Google đang bận/);
  assert.equal(server.log.filter(entry => entry.startsWith('POST')).length, 4); // bounded
  assert.equal(h.state.hasPending, true);
  assert.equal(h.state.reviewProgress.q1.level, 2);
  assert.equal(server.writes, 0);
});

test('one request at a time to the shared Apps Script: a GET never starts while a POST runs', async () => {
  const context = vm.createContext({ ...merge, getGrammarCloudUrl: () => '/api/grammar-sync', AbortSignal });
  const { queueGrammarRequest } = load(context, '../src/utils/grammarCloud.js', ['queueGrammarRequest']);
  const post = deferred(), started = [];
  const first = queueGrammarRequest(async signal => { started.push(['POST', signal instanceof AbortSignal]); await post.promise; throw new Error('502'); });
  const second = queueGrammarRequest(async () => { started.push(['GET']); return 'cloud'; });
  await Promise.resolve(); await Promise.resolve();
  assert.deepEqual(started, [['POST', true]]);
  post.resolve();
  await assert.rejects(first, /502/); // a failure does not block the queue
  assert.equal(await second, 'cloud');
  assert.deepEqual(started, [['POST', true], ['GET']]);
});
