// Node tests for customizable shortcuts in Dictation → "Từ đã lưu" → "Luyện nghe".
// Run: node test/dictation-word-keys.test.js
import assert from 'node:assert/strict';
import {
  DEFAULT_WORD_KEYS,
  DICTATION_WORD_KEYS_KEY,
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
    dump: () => Object.fromEntries(map),
  };
}

// 1. Default bindings are unique, valid, and none are browser-forbidden.
{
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

// 2. Normalizing synthetic KeyboardEvents: uses `code` for letters/digits (IME-safe), `key` for Enter/arrows.
{
  assert.equal(normalizeEventToCombo({ altKey: true, code: 'KeyH', key: 'h' }), 'Alt+H');
  // Unikey / non-Latin `key` still maps cleanly via `code`.
  assert.equal(normalizeEventToCombo({ altKey: true, code: 'KeyA', key: 'ă' }), 'Alt+A');
  assert.equal(normalizeEventToCombo({ altKey: true, code: 'Digit1', key: '!' }), 'Alt+1');
  assert.equal(normalizeEventToCombo({ ctrlKey: true, shiftKey: true, code: 'KeyK', key: 'K' }), 'Ctrl+Shift+K');
  assert.equal(normalizeEventToCombo({ ctrlKey: true, key: 'Enter', code: 'Enter' }), 'Ctrl+Enter');
  assert.equal(normalizeEventToCombo({ ctrlKey: true, key: 'Enter', code: 'NumpadEnter' }), 'Ctrl+Enter');
  assert.equal(normalizeEventToCombo({ ctrlKey: true, key: 'ArrowDown', code: 'ArrowDown' }), 'Ctrl+ArrowDown');
  assert.equal(normalizeEventToCombo({ altKey: true, key: 'ArrowLeft', code: 'ArrowLeft' }), 'Alt+ArrowLeft');
  // Composing, Meta, or modifier-only events return null.
  assert.equal(normalizeEventToCombo({ ctrlKey: true, code: 'KeyH', key: 'h', isComposing: true }), null);
  assert.equal(normalizeEventToCombo({ metaKey: true, code: 'KeyH', key: 'h' }), null);
  assert.equal(normalizeEventToCombo({ altKey: true, key: 'Alt', code: 'AltLeft' }), null);
  assert.equal(isModifierOnlyEvent({ key: 'Control', code: 'ControlLeft' }), true);
  assert.equal(isModifierOnlyEvent({ key: 'h', code: 'KeyH' }), false);
}

// 3. Display formatting.
{
  assert.equal(formatComboLabel('Ctrl+Enter'), 'Ctrl + Enter');
  assert.equal(formatComboLabel('Alt+1'), 'Alt + 1');
  assert.equal(formatComboLabel('Ctrl+ArrowDown'), 'Ctrl + ↓');
  assert.equal(formatComboLabel('Alt+ArrowLeft'), 'Alt + ←');
  assert.equal(formatComboLabel('Alt+ArrowRight'), 'Alt + →');
  assert.equal(formatComboLabel('Ctrl+Shift+H'), 'Ctrl + Shift + H');
  assert.equal(formatComboLabel('not-a-combo'), '');
}

// 4. Rejects plain keys and Shift-only keys.
{
  for (const raw of ['H', '1', 'Enter', 'Shift+H', 'Shift+ArrowDown']) {
    const res = validateWordShortcut(raw, 'toggleMask', DEFAULT_WORD_KEYS);
    assert.equal(res.ok, false, `${raw} should be rejected`);
    assert.equal(res.reason, 'modifier');
    assert.equal(res.error, 'Cần có Ctrl hoặc Alt');
  }
}

// 5. Rejects duplicates with clear action label; allows keeping same action's current combo.
{
  const dup = validateWordShortcut('Alt+1', 'toggleMask', DEFAULT_WORD_KEYS);
  assert.equal(dup.ok, false);
  assert.equal(dup.reason, 'duplicate');
  assert.equal(dup.conflictWith, 'star0');
  assert.match(dup.error, /Sao ô 1/);

  const same = validateWordShortcut('Alt+H', 'toggleMask', DEFAULT_WORD_KEYS);
  assert.equal(same.ok, true);
  assert.equal(same.combo, 'Alt+H');
}

// 6. Rejects forbidden browser shortcuts and all F-keys.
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
  // Safe custom combos are accepted.
  for (const safe of ['Alt+K', 'Alt+5', 'Ctrl+Shift+H', 'Ctrl+ArrowUp']) {
    const res = validateWordShortcut(safe, 'toggleMask', DEFAULT_WORD_KEYS);
    assert.equal(res.ok, true, `${safe} should be accepted`);
  }
}

// 7. matchWordShortcut ignores repeat, composing, metaKey, plain keys; matches custom bindings.
{
  const custom = { ...DEFAULT_WORD_KEYS, toggleMask: 'Alt+K' };
  assert.equal(matchWordShortcut({ altKey: true, code: 'KeyK', key: 'k' }, custom), 'toggleMask');
  assert.equal(matchWordShortcut({ altKey: true, code: 'KeyH', key: 'h' }, custom), null);
  assert.equal(matchWordShortcut({ altKey: true, code: 'KeyK', key: 'k', repeat: true }, custom), null);
  assert.equal(matchWordShortcut({ altKey: true, code: 'KeyK', key: 'k', isComposing: true }, custom), null);
  assert.equal(matchWordShortcut({ altKey: true, metaKey: true, code: 'KeyK', key: 'k' }, custom), null);
  assert.equal(matchWordShortcut({ code: 'KeyK', key: 'k' }, custom), null);
}

// 8. Reading garbage, missing fields, forbidden combos, or duplicates falls back safely with no collisions.
{
  // Empty / missing storage.
  assert.deepEqual(readDictationWordKeys(null), DEFAULT_WORD_KEYS);
  assert.deepEqual(readDictationWordKeys(memoryStorage()), DEFAULT_WORD_KEYS);

  // Corrupt JSON or non-object.
  assert.deepEqual(readDictationWordKeys(memoryStorage({ [DICTATION_WORD_KEYS_KEY]: '{broken' })), DEFAULT_WORD_KEYS);
  assert.deepEqual(readDictationWordKeys(memoryStorage({ [DICTATION_WORD_KEYS_KEY]: '["Alt+1"]' })), DEFAULT_WORD_KEYS);

  // Partial / garbage / forbidden / plain entries fall back to defaults per action.
  const messy = readDictationWordKeys(memoryStorage({
    [DICTATION_WORD_KEYS_KEY]: JSON.stringify({
      replay: 'Ctrl+ArrowUp',      // valid custom
      star0: 'Alt+5',              // valid custom
      star1: 'Ctrl+T',             // forbidden -> fallback Alt+2
      star2: 'A',                  // plain key -> fallback Alt+3
      star3: '???',                // garbage -> fallback Alt+4
      toggleMask: 'Alt+5',         // duplicate of star0 -> fallback Alt+H
      // master missing -> fallback Alt+T
      next: 'ctrl + ↓',            // display form -> canonical Ctrl+ArrowDown
    }),
  }));
  assert.equal(messy.replay, 'Ctrl+ArrowUp');
  assert.equal(messy.star0, 'Alt+5');
  assert.equal(messy.star1, DEFAULT_WORD_KEYS.star1);
  assert.equal(messy.star2, DEFAULT_WORD_KEYS.star2);
  assert.equal(messy.star3, DEFAULT_WORD_KEYS.star3);
  assert.equal(messy.toggleMask, DEFAULT_WORD_KEYS.toggleMask);
  assert.equal(messy.master, DEFAULT_WORD_KEYS.master);
  assert.equal(messy.next, 'Ctrl+ArrowDown');

  // Cross-collision: replay stole toggleMask's default ("Alt+H"), and toggleMask itself is corrupt.
  // Sanitizer must ensure the resulting map has zero duplicate combos.
  const cross = sanitizeWordKeys({ replay: 'Alt+H', toggleMask: 'garbage' });
  const values = Object.values(cross);
  assert.equal(new Set(values).size, WORD_SHORTCUT_ACTIONS.length, 'no duplicate combos after fallback');
  assert.equal(cross.toggleMask, DEFAULT_WORD_KEYS.toggleMask);
  assert.equal(cross.replay, DEFAULT_WORD_KEYS.replay);

  // normalizeComboString handles case and spacing cleanly.
  assert.equal(normalizeComboString(' shift + ctrl + k '), 'Ctrl+Shift+K');
  assert.equal(normalizeComboString('Ctrl+Ctrl+K'), null);
}

// 9. Writing to working storage and throwing storage.
{
  const store = memoryStorage();
  const custom = { ...DEFAULT_WORD_KEYS, master: 'Alt+M' };
  assert.equal(writeDictationWordKeys(store, custom), true);
  assert.deepEqual(readDictationWordKeys(store), custom);

  const throwingStorage = {
    getItem() { throw new Error('denied'); },
    setItem() { throw new Error('quota exceeded'); },
  };
  assert.deepEqual(readDictationWordKeys(throwingStorage), DEFAULT_WORD_KEYS);
  assert.equal(writeDictationWordKeys(throwingStorage, custom), false);
  assert.equal(writeDictationWordKeys(null, custom), false);
}

console.log('PASS: dictationWordKeys (all unit tests).');
