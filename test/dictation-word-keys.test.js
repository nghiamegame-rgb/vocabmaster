// Node tests for customizable shortcuts (plain keys + Ctrl/Alt combos, v2 storage)
// in Dictation → "Từ đã lưu" → "Luyện nghe".
// Run: node test/dictation-word-keys.test.js
import assert from 'node:assert/strict';
import {
  ALLOWED_PLAIN_KEYS,
  PLAIN_KEY_CHOICES,
  UNREADABLE_KEY_ERROR,
  DEFAULT_WORD_KEYS,
  DICTATION_WORD_KEYS_KEY,
  LEGACY_DICTATION_WORD_KEYS_KEY,
  WORD_SHORTCUT_ACTIONS,
  formatComboLabel,
  isForbiddenBrowserCombo,
  isModifierOnlyEvent,
  matchWordShortcut,
  normalizeComboString,
  normalizeEventToCombo,
  readDictationWordKeys,
  sanitizeWordKeys,
  validateWordShortcut,
  writeDictationWordKeys,
} from '../src/utils/dictationWordKeys.js';

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: k => { map.delete(k); },
    dump: () => Object.fromEntries(map),
  };
}

// 1. Default bindings are all plain keys, unique, valid, and not browser-forbidden.
{
  assert.equal(DICTATION_WORD_KEYS_KEY, 'vocabmaster_dictation_word_keys_v2');
  assert.equal(LEGACY_DICTATION_WORD_KEYS_KEY, 'vocabmaster_dictation_word_keys');
  assert.deepEqual(DEFAULT_WORD_KEYS, {
    replay: 'Enter',
    star0: '1',
    star1: '2',
    star2: '3',
    star3: '4',
    toggleMask: 'ArrowUp',
    master: 'ArrowRight',
    next: 'ArrowDown',
  });
  const seen = new Set();
  for (const action of WORD_SHORTCUT_ACTIONS) {
    const combo = DEFAULT_WORD_KEYS[action.id];
    assert.ok(combo, `default exists for ${action.id}`);
    assert.ok(!seen.has(combo), `default combo ${combo} is unique`);
    seen.add(combo);
    assert.equal(isForbiddenBrowserCombo(combo), false, `default ${combo} is not browser-forbidden`);
    const check = validateWordShortcut(combo, action.id, DEFAULT_WORD_KEYS);
    assert.equal(check.ok, true, `default ${combo} validates for ${action.id}`);
  }
}

// 2. Normalizing synthetic KeyboardEvents: uses `code` for letters/digits/punctuation, `key` for Enter/arrows.
{
  assert.equal(normalizeEventToCombo({ code: 'Digit1', key: '1' }), '1');
  assert.equal(normalizeEventToCombo({ shiftKey: true, code: 'Digit1', key: '!' }), 'Shift+1');
  assert.equal(normalizeEventToCombo({ code: 'Slash', key: '/' }), '/');
  assert.equal(normalizeEventToCombo({ code: 'Semicolon', key: ';' }), ';');
  assert.equal(normalizeEventToCombo({ altKey: true, code: 'KeyW', key: 'w' }), 'Alt+W');
  // Unikey / non-Latin `key` still maps cleanly via `code`.
  assert.equal(normalizeEventToCombo({ altKey: true, code: 'KeyA', key: 'ă' }), 'Alt+A');
  assert.equal(normalizeEventToCombo({ ctrlKey: true, shiftKey: true, code: 'KeyK', key: 'K' }), 'Ctrl+Shift+K');
  assert.equal(normalizeEventToCombo({ key: 'Enter', code: 'Enter' }), 'Enter');
  assert.equal(normalizeEventToCombo({ ctrlKey: true, key: 'Enter', code: 'NumpadEnter' }), 'Ctrl+Enter');
  assert.equal(normalizeEventToCombo({ key: 'ArrowUp', code: 'ArrowUp' }), 'ArrowUp');
  assert.equal(normalizeEventToCombo({ key: 'ArrowDown', code: 'ArrowDown' }), 'ArrowDown');
  assert.equal(normalizeEventToCombo({ key: 'ArrowRight', code: 'ArrowRight' }), 'ArrowRight');
  // Input-method events (Vietnamese Telex/VNI: key "Process", isComposing) are read from `code`.
  assert.equal(normalizeEventToCombo({ code: 'Digit1', key: '1', isComposing: true }), '1');
  assert.equal(normalizeEventToCombo({ code: 'Digit5', key: 'Process' }), '5');
  assert.equal(normalizeEventToCombo({ code: 'Enter', key: 'Process' }), 'Enter');
  assert.equal(normalizeEventToCombo({ code: 'ArrowLeft', key: 'Process' }), 'ArrowLeft');
  assert.equal(normalizeEventToCombo({ code: 'Escape', key: 'Process' }), 'Escape');
  assert.equal(normalizeEventToCombo({ code: 'Slash', key: 'Process' }), '/');
  assert.equal(normalizeEventToCombo({ code: 'KeyH', key: 'Process' }), 'H', 'letters are read so they can be refused with a reason');
  assert.equal(normalizeEventToCombo({ code: '', key: 'Process' }), null, 'unreadable key');
  assert.equal(normalizeEventToCombo({ key: 'Process' }), null);
  // Meta or modifier-only events return null.
  assert.equal(normalizeEventToCombo({ metaKey: true, code: 'KeyH', key: 'h' }), null);
  assert.equal(normalizeEventToCombo({ altKey: true, key: 'Alt', code: 'AltLeft' }), null);
  assert.equal(isModifierOnlyEvent({ key: 'Control', code: 'ControlLeft' }), true);
  assert.equal(isModifierOnlyEvent({ key: '1', code: 'Digit1' }), false);
}

// 3. Display formatting.
{
  assert.equal(formatComboLabel('Enter'), 'Enter');
  assert.equal(formatComboLabel('1'), '1');
  assert.equal(formatComboLabel('ArrowUp'), '↑');
  assert.equal(formatComboLabel('ArrowDown'), '↓');
  assert.equal(formatComboLabel('ArrowRight'), '→');
  assert.equal(formatComboLabel('/'), '/');
  assert.equal(formatComboLabel('Alt+W'), 'Alt + W');
  assert.equal(formatComboLabel('Ctrl+Enter'), 'Ctrl + Enter');
  assert.equal(formatComboLabel('not-a-combo'), '');
}

// 4. Allowed plain keys are accepted; disallowed plain keys & plain letters are rejected with clear reasons.
{
  const emptyBindings = {};
  for (const key of ['0', '1', '5', '9', 'Enter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', '/', '\\', ';', '[', ']', '=', '`']) {
    assert.equal(ALLOWED_PLAIN_KEYS.has(key), true, `${key} in ALLOWED_PLAIN_KEYS`);
    const res = validateWordShortcut(key, 'toggleMask', emptyBindings);
    assert.equal(res.ok, true, `plain key ${key} should be valid`);
    assert.equal(res.combo, key);
  }

  for (const letter of ['H', 'A', 'Z', 'Shift+H']) {
    const res = validateWordShortcut(letter, 'toggleMask', emptyBindings);
    assert.equal(res.ok, false, `${letter} should be rejected`);
    assert.equal(res.reason, 'plain_letter');
    assert.match(res.error, /^Chữ cái sẽ bị gõ vào ô\. Hãy chọn số, mũi tên hoặc Enter, hoặc bấm vào một phím bên dưới\.$/);
    assert.ok(!/Cần có Ctrl hoặc Alt/.test(res.error), 'old modifier-only message removed');
  }

  for (const disallowed of ['Space', 'Tab', 'Backspace', 'Delete', 'Escape', 'Home', 'End', 'PageUp', 'PageDown', "'", '-', ',', '.', 'Shift+1', 'Shift+ArrowUp']) {
    const res = validateWordShortcut(disallowed, 'toggleMask', emptyBindings);
    assert.equal(res.ok, false, `plain ${disallowed} should be rejected`);
    assert.equal(res.reason, 'plain_disallowed');
    assert.ok(!/Cần có Ctrl hoặc Alt/.test(res.error), 'old modifier-only message removed');
    assert.match(res.error, /bấm vào một phím bên dưới\.$/, 'every refusal says what to do instead');
  }
  assert.match(validateWordShortcut('Space', 'toggleMask', emptyBindings).error, /^Phím cách không dùng/);
  assert.match(validateWordShortcut('Shift+1', 'toggleMask', emptyBindings).error, /^Không cần giữ Shift\./);
  // The on-screen key choices are exactly the allowed plain keys, in the order shown.
  assert.deepEqual([...PLAIN_KEY_CHOICES].sort(), [...ALLOWED_PLAIN_KEYS].sort());
  assert.deepEqual(PLAIN_KEY_CHOICES.slice(10), ['Enter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', '/', ';', '[', ']', '\\', '=', '`']);
  assert.match(UNREADABLE_KEY_ERROR, /chuyển bộ gõ sang tiếng Anh/);
}

// 5. Ctrl/Alt combos remain valid (e.g. Alt+W, Ctrl+Enter); duplicates are still rejected.
{
  for (const combo of ['Alt+W', 'Ctrl+Enter', 'Alt+K', 'Alt+5', 'Ctrl+Shift+H', 'Ctrl+ArrowUp']) {
    const res = validateWordShortcut(combo, 'toggleMask', DEFAULT_WORD_KEYS);
    assert.equal(res.ok, true, `${combo} should be accepted`);
  }

  const dup = validateWordShortcut('1', 'toggleMask', DEFAULT_WORD_KEYS);
  assert.equal(dup.ok, false);
  assert.equal(dup.reason, 'duplicate');
  assert.equal(dup.conflictWith, 'star0');
  assert.match(dup.error, /Sao ô 1/);

  const same = validateWordShortcut('ArrowUp', 'toggleMask', DEFAULT_WORD_KEYS);
  assert.equal(same.ok, true);
  assert.equal(same.combo, 'ArrowUp');
}

// 6. Browser-forbidden shortcuts and all F-keys are rejected.
{
  const forbidden = [
    'Ctrl+T', 'Ctrl+W', 'Ctrl+N', 'Ctrl+Shift+N', 'Ctrl+Tab',
    'Ctrl+1', 'Ctrl+2', 'Ctrl+3', 'Ctrl+4', 'Ctrl+5', 'Ctrl+6', 'Ctrl+7', 'Ctrl+8', 'Ctrl+9',
    'Ctrl+F4', 'Ctrl+R', 'Ctrl+L', 'Ctrl+D',
    'Alt+F4', 'Alt+D', 'Alt+ArrowLeft', 'Alt+ArrowRight', 'Alt+Home',
    'F1', 'F5', 'F12', 'Alt+F2', 'Ctrl+F11',
  ];
  for (const combo of forbidden) {
    assert.equal(isForbiddenBrowserCombo(combo), true, `${combo} must be forbidden`);
    const res = validateWordShortcut(combo, 'toggleMask', DEFAULT_WORD_KEYS);
    assert.equal(res.ok, false, `${combo} must be rejected by validator`);
    assert.equal(res.reason, 'forbidden');
    assert.equal(res.error, 'Phím này trình duyệt đã dùng');
  }
}

// 7. matchWordShortcut: plain keys require exact no-modifier match (Shift+1 does NOT match "1"),
//    and ignores repeat, composing, Process, metaKey.
{
  const custom = { ...DEFAULT_WORD_KEYS, toggleMask: '/', master: 'Alt+W' };
  assert.equal(matchWordShortcut({ code: 'Digit1', key: '1' }, custom), 'star0');
  assert.equal(matchWordShortcut({ shiftKey: true, code: 'Digit1', key: '!' }, custom), null, 'Shift+1 must not match plain 1');
  assert.equal(matchWordShortcut({ ctrlKey: true, code: 'Digit1', key: '1' }, custom), null, 'Ctrl+1 must not match plain 1');
  assert.equal(matchWordShortcut({ altKey: true, code: 'Digit1', key: '1' }, custom), null, 'Alt+1 must not match plain 1');
  assert.equal(matchWordShortcut({ key: 'Enter', code: 'Enter' }, custom), 'replay');
  assert.equal(matchWordShortcut({ code: 'Slash', key: '/' }, custom), 'toggleMask');
  assert.equal(matchWordShortcut({ altKey: true, code: 'KeyW', key: 'w' }, custom), 'master');
  assert.equal(matchWordShortcut({ key: 'ArrowUp', code: 'ArrowUp' }, custom), null);
  assert.equal(matchWordShortcut({ code: 'Digit1', key: '1', repeat: true }, custom), null);
  assert.equal(matchWordShortcut({ code: 'Digit1', key: '1', isComposing: true }, custom), null);
  // Input method on but not composing: digits/Enter/arrows still match by code; letters/others never do.
  assert.equal(matchWordShortcut({ code: 'Digit1', key: 'Process' }, custom), 'star0');
  assert.equal(matchWordShortcut({ code: 'Enter', key: 'Process' }, custom), 'replay');
  assert.equal(matchWordShortcut({ code: 'ArrowDown', key: 'Process' }, custom), 'next');
  assert.equal(matchWordShortcut({ code: 'Slash', key: 'Process' }, custom), null, 'Process only for digits/Enter/arrows');
  assert.equal(matchWordShortcut({ code: 'KeyW', key: 'Process', altKey: true }, custom), null);
  assert.equal(matchWordShortcut({ code: 'Enter', key: 'Process', isComposing: true }, custom), null, 'Enter while composing an accent');
  assert.equal(matchWordShortcut({ code: 'ArrowDown', key: 'ArrowDown', isComposing: true }, custom), null);
  assert.equal(matchWordShortcut({ code: 'Digit1', key: '1', metaKey: true }, custom), null);
}

// 8. Reading v2 storage: garbage/missing/disallowed/duplicates fall back safely; legacy key is ignored.
{
  // Empty / missing storage.
  assert.deepEqual(readDictationWordKeys(null), DEFAULT_WORD_KEYS);
  assert.deepEqual(readDictationWordKeys(memoryStorage()), DEFAULT_WORD_KEYS);

  // Legacy v1 key is completely ignored so users get the new plain-key defaults.
  const legacyOnly = memoryStorage({
    [LEGACY_DICTATION_WORD_KEYS_KEY]: JSON.stringify({
      replay: 'Ctrl+Enter',
      star0: 'Alt+1',
      star1: 'Alt+2',
      star2: 'Alt+3',
      star3: 'Alt+4',
      toggleMask: 'Alt+W',
      master: 'Alt+T',
      next: 'Ctrl+ArrowDown',
    }),
  });
  assert.deepEqual(readDictationWordKeys(legacyOnly), DEFAULT_WORD_KEYS);

  // Corrupt JSON or non-object in v2.
  assert.deepEqual(readDictationWordKeys(memoryStorage({ [DICTATION_WORD_KEYS_KEY]: '{broken' })), DEFAULT_WORD_KEYS);
  assert.deepEqual(readDictationWordKeys(memoryStorage({ [DICTATION_WORD_KEYS_KEY]: '["1"]' })), DEFAULT_WORD_KEYS);

  // Partial / garbage / disallowed / duplicate entries in v2 fall back per action.
  const messy = readDictationWordKeys(memoryStorage({
    [DICTATION_WORD_KEYS_KEY]: JSON.stringify({
      replay: 'Ctrl+Enter',  // valid Ctrl combo
      star0: '5',            // valid plain digit
      star1: 'Ctrl+T',       // forbidden -> fallback '2'
      star2: 'H',            // plain letter -> fallback '3'
      star3: 'Space',        // disallowed plain -> fallback '4'
      toggleMask: '5',       // duplicate of star0 -> fallback 'ArrowUp'
      // master missing -> fallback 'ArrowRight'
      next: '/',             // valid plain punctuation
    }),
  }));
  assert.equal(messy.replay, 'Ctrl+Enter');
  assert.equal(messy.star0, '5');
  assert.equal(messy.star1, DEFAULT_WORD_KEYS.star1);
  assert.equal(messy.star2, DEFAULT_WORD_KEYS.star2);
  assert.equal(messy.star3, DEFAULT_WORD_KEYS.star3);
  assert.equal(messy.toggleMask, DEFAULT_WORD_KEYS.toggleMask);
  assert.equal(messy.master, DEFAULT_WORD_KEYS.master);
  assert.equal(messy.next, '/');

  // Cross-collision: replay took toggleMask's default ('ArrowUp') while toggleMask is corrupt.
  const cross = sanitizeWordKeys({ replay: 'ArrowUp', toggleMask: 'garbage' });
  const values = Object.values(cross);
  assert.equal(new Set(values).size, WORD_SHORTCUT_ACTIONS.length, 'no duplicate combos after fallback');
  assert.equal(cross.toggleMask, DEFAULT_WORD_KEYS.toggleMask);
  assert.equal(cross.replay, DEFAULT_WORD_KEYS.replay);

  assert.equal(normalizeComboString(' shift + ctrl + k '), 'Ctrl+Shift+K');
  assert.equal(normalizeComboString('↑'), 'ArrowUp');
  assert.equal(normalizeComboString('Ctrl+Ctrl+K'), null);
}

// 9. Writing stores to v2, cleans up legacy key, and never throws on storage errors.
{
  const store = memoryStorage({ [LEGACY_DICTATION_WORD_KEYS_KEY]: '{"replay":"Ctrl+Enter"}' });
  const custom = { ...DEFAULT_WORD_KEYS, toggleMask: '/', master: 'Alt+W' };
  assert.equal(writeDictationWordKeys(store, custom), true);
  assert.deepEqual(readDictationWordKeys(store), custom);
  assert.equal(store.getItem(LEGACY_DICTATION_WORD_KEYS_KEY), null, 'legacy key removed on write');

  const throwingStorage = {
    getItem() { throw new Error('denied'); },
    setItem() { throw new Error('quota exceeded'); },
    removeItem() { throw new Error('denied'); },
  };
  assert.deepEqual(readDictationWordKeys(throwingStorage), DEFAULT_WORD_KEYS);
  assert.equal(writeDictationWordKeys(throwingStorage, custom), false);
  assert.equal(writeDictationWordKeys(null, custom), false);
}

console.log('PASS: dictationWordKeys (plain keys + Ctrl/Alt + v2 storage).');
