// Per-device customizable keyboard shortcuts for Dictation → "Từ đã lưu" → "Luyện nghe".
// Stored only in this browser's LocalStorage. Never synced to the cloud and never in backups.

export const DICTATION_WORD_KEYS_KEY = 'vocabmaster_dictation_word_keys';

export const WORD_SHORTCUT_ACTIONS = [
  { id: 'replay', label: 'Nghe lại', defaultCombo: 'Ctrl+Enter' },
  { id: 'star0', label: 'Sao ô 1', defaultCombo: 'Alt+1' },
  { id: 'star1', label: 'Sao ô 2', defaultCombo: 'Alt+2' },
  { id: 'star2', label: 'Sao ô 3', defaultCombo: 'Alt+3' },
  { id: 'star3', label: 'Sao ô 4', defaultCombo: 'Alt+4' },
  { id: 'toggleMask', label: 'Ẩn/Hiện chữ', defaultCombo: 'Alt+H' },
  { id: 'master', label: 'Đã thuộc', defaultCombo: 'Alt+T' },
  { id: 'next', label: 'Bỏ qua / Từ kế tiếp', defaultCombo: 'Ctrl+ArrowDown' },
];

export const DEFAULT_WORD_KEYS = Object.freeze(
  Object.fromEntries(WORD_SHORTCUT_ACTIONS.map(a => [a.id, a.defaultCombo])),
);

const ACTION_LABELS = Object.fromEntries(WORD_SHORTCUT_ACTIONS.map(a => [a.id, a.label]));

const MODIFIER_KEYS = new Set(['Control', 'Alt', 'Shift', 'Meta', 'OS', 'AltGraph']);
const MODIFIER_CODES = new Set([
  'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight',
  'ShiftLeft', 'ShiftRight', 'MetaLeft', 'MetaRight',
]);

const SPECIAL_KEYS = new Set([
  'Enter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Home', 'End', 'PageUp', 'PageDown', 'Tab', 'Backspace', 'Delete', 'Space',
]);

const CODE_TO_PUNCTUATION = {
  Slash: '/',
  Backslash: '\\',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Backquote: '`',
};

const ALLOWED_PUNCTUATION = new Set(Object.values(CODE_TO_PUNCTUATION));

const KEY_DISPLAY = {
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
};

const DISPLAY_TO_KEY = {
  '↑': 'ArrowUp',
  '↓': 'ArrowDown',
  '←': 'ArrowLeft',
  '→': 'ArrowRight',
  UP: 'ArrowUp',
  DOWN: 'ArrowDown',
  LEFT: 'ArrowLeft',
  RIGHT: 'ArrowRight',
  ARROWUP: 'ArrowUp',
  ARROWDOWN: 'ArrowDown',
  ARROWLEFT: 'ArrowLeft',
  ARROWRIGHT: 'ArrowRight',
  ENTER: 'Enter',
  HOME: 'Home',
  END: 'End',
  PAGEUP: 'PageUp',
  PAGEDOWN: 'PageDown',
  TAB: 'Tab',
  BACKSPACE: 'Backspace',
  DELETE: 'Delete',
  SPACE: 'Space',
};

const F_KEY_RE = /^F([1-9]|1[0-2])$/;

/** Combos commonly reserved by Chrome / Edge / Cốc Cốc on Windows or text-editing inputs. */
const FORBIDDEN_BROWSER_COMBOS = new Set([
  'Ctrl+T', 'Ctrl+Shift+T',
  'Ctrl+W', 'Ctrl+Shift+W',
  'Ctrl+N', 'Ctrl+Shift+N',
  'Ctrl+Tab', 'Ctrl+Shift+Tab',
  'Ctrl+1', 'Ctrl+2', 'Ctrl+3', 'Ctrl+4', 'Ctrl+5', 'Ctrl+6', 'Ctrl+7', 'Ctrl+8', 'Ctrl+9',
  'Ctrl+R', 'Ctrl+Shift+R',
  'Ctrl+L', 'Ctrl+D',
  'Ctrl+P', 'Ctrl+S', 'Ctrl+O', 'Ctrl+F', 'Ctrl+H', 'Ctrl+J', 'Ctrl+U',
  'Ctrl+A', 'Ctrl+C', 'Ctrl+V', 'Ctrl+X', 'Ctrl+Z', 'Ctrl+Y',
  'Alt+D', 'Alt+ArrowLeft', 'Alt+ArrowRight', 'Alt+Home', 'Alt+Tab',
]);

/** True when the keydown event is only a modifier key being pressed down. */
export function isModifierOnlyEvent(event) {
  if (!event) return false;
  return MODIFIER_KEYS.has(event.key) || MODIFIER_CODES.has(event.code);
}

/** Extract the canonical main key from a KeyboardEvent (code for letters/digits, key for Enter/arrows). */
function extractMainKeyFromEvent(event) {
  const code = typeof event.code === 'string' ? event.code : '';
  const key = typeof event.key === 'string' ? event.key : '';

  if (key === 'Enter' || key === 'ArrowUp' || key === 'ArrowDown' || key === 'ArrowLeft' || key === 'ArrowRight') {
    return key;
  }

  const letterMatch = /^Key([A-Z])$/.exec(code);
  if (letterMatch) return letterMatch[1];

  const digitMatch = /^Digit([0-9])$/.exec(code);
  if (digitMatch) return digitMatch[1];

  if (code === 'Space' || key === ' ' || key === 'Spacebar') return 'Space';
  if (Object.hasOwn(CODE_TO_PUNCTUATION, code)) return CODE_TO_PUNCTUATION[code];

  const fCodeMatch = /^F([1-9]|1[0-2])$/.exec(code);
  if (fCodeMatch) return `F${fCodeMatch[1]}`;
  const fKeyMatch = /^F([1-9]|1[0-2])$/i.exec(key);
  if (fKeyMatch) return `F${fKeyMatch[1]}`;

  if (SPECIAL_KEYS.has(key)) return key;

  // Fallback for synthetic events without `code`: single ASCII letter or digit.
  if (!code && /^[a-zA-Z0-9]$/.test(key)) return key.toUpperCase();
  if (!code && ALLOWED_PUNCTUATION.has(key)) return key;

  return null;
}

/**
 * Convert a KeyboardEvent into a canonical combo string like "Ctrl+Enter", "Alt+1", "Alt+H",
 * or "A" / "Shift+A" (so callers can distinguish plain keys from unsupported keys).
 * Returns null when composing, using Meta, modifier-only, or unrecognized key.
 */
export function normalizeEventToCombo(event) {
  if (!event || event.isComposing || event.metaKey || isModifierOnlyEvent(event)) return null;
  const mainKey = extractMainKeyFromEvent(event);
  if (!mainKey) return null;
  const parts = [];
  if (event.ctrlKey) parts.push('Ctrl');
  if (event.altKey) parts.push('Alt');
  if (event.shiftKey) parts.push('Shift');
  parts.push(mainKey);
  return parts.join('+');
}

/** Parse and canonicalize a stored combo string (e.g. "alt + 1" → "Alt+1"). Returns null on garbage. */
export function normalizeComboString(raw) {
  if (typeof raw !== 'string') return null;
  const tokens = raw.split('+').map(t => t.trim()).filter(Boolean);
  if (tokens.length === 0) return null;

  let ctrl = false;
  let alt = false;
  let shift = false;
  let mainKey = null;

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const upper = tok.toUpperCase();
    const isLast = i === tokens.length - 1;
    if (!isLast) {
      if (upper === 'CTRL' || upper === 'CONTROL') { if (ctrl) return null; ctrl = true; continue; }
      if (upper === 'ALT') { if (alt) return null; alt = true; continue; }
      if (upper === 'SHIFT') { if (shift) return null; shift = true; continue; }
      return null;
    }

    if (/^[A-Za-z0-9]$/.test(tok)) mainKey = upper;
    else if (F_KEY_RE.test(upper)) mainKey = upper;
    else if (Object.hasOwn(DISPLAY_TO_KEY, upper)) mainKey = DISPLAY_TO_KEY[upper];
    else if (Object.hasOwn(DISPLAY_TO_KEY, tok)) mainKey = DISPLAY_TO_KEY[tok];
    else if (ALLOWED_PUNCTUATION.has(tok)) mainKey = tok;
    else return null;
  }

  if (!mainKey) return null;
  const parts = [];
  if (ctrl) parts.push('Ctrl');
  if (alt) parts.push('Alt');
  if (shift) parts.push('Shift');
  parts.push(mainKey);
  return parts.join('+');
}

function splitCombo(combo) {
  const parts = combo.split('+');
  const mainKey = parts[parts.length - 1];
  const mods = new Set(parts.slice(0, -1));
  return {
    ctrl: mods.has('Ctrl'),
    alt: mods.has('Alt'),
    shift: mods.has('Shift'),
    mainKey,
  };
}

/** True when a combo is commonly occupied by desktop browsers (or any F-key). */
export function isForbiddenBrowserCombo(combo) {
  const canonical = normalizeComboString(combo);
  if (!canonical) return false;
  const { mainKey } = splitCombo(canonical);
  if (F_KEY_RE.test(mainKey)) return true;
  return FORBIDDEN_BROWSER_COMBOS.has(canonical);
}

/** Format a canonical combo for display in <kbd> and button titles, e.g. "Alt+1" → "Alt + 1". */
export function formatComboLabel(combo) {
  const canonical = normalizeComboString(combo);
  if (!canonical) return '';
  return canonical
    .split('+')
    .map(part => KEY_DISPLAY[part] || part)
    .join(' + ');
}

/**
 * Validate assigning `rawCombo` to `actionId` given the current `bindings`.
 * Returns `{ ok: true, combo }` or `{ ok: false, reason, error }`.
 */
export function validateWordShortcut(rawCombo, actionId, bindings = DEFAULT_WORD_KEYS) {
  const combo = normalizeComboString(rawCombo);
  if (!combo) {
    return { ok: false, reason: 'invalid', error: 'Phím này không hỗ trợ' };
  }
  const { ctrl, alt } = splitCombo(combo);
  if (isForbiddenBrowserCombo(combo)) {
    return { ok: false, reason: 'forbidden', error: 'Phím này trình duyệt đã dùng' };
  }
  if (!ctrl && !alt) {
    return { ok: false, reason: 'modifier', error: 'Cần có Ctrl hoặc Alt' };
  }
  for (const action of WORD_SHORTCUT_ACTIONS) {
    if (action.id === actionId) continue;
    if (bindings?.[action.id] === combo) {
      return {
        ok: false,
        reason: 'duplicate',
        conflictWith: action.id,
        error: `Trùng với chức năng "${ACTION_LABELS[action.id]}"`,
      };
    }
  }
  return { ok: true, combo };
}

/** Find which action id matches a KeyboardEvent under the given `bindings`, or null. */
export function matchWordShortcut(event, bindings = DEFAULT_WORD_KEYS) {
  if (!event || event.isComposing || event.repeat || event.metaKey) return null;
  if (!event.ctrlKey && !event.altKey) return null;
  const combo = normalizeEventToCombo(event);
  if (!combo) return null;
  for (const action of WORD_SHORTCUT_ACTIONS) {
    if (bindings?.[action.id] === combo) return action.id;
  }
  return null;
}

/** Sanitize a parsed JSON map, falling back to defaults for missing/garbage/forbidden/duplicate entries. */
export function sanitizeWordKeys(parsed) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ...DEFAULT_WORD_KEYS };
  }

  const accepted = {};
  const used = new Map(); // combo -> actionId

  for (const action of WORD_SHORTCUT_ACTIONS) {
    const raw = parsed[action.id];
    const combo = normalizeComboString(raw);
    if (!combo) continue;
    const { ctrl, alt } = splitCombo(combo);
    if ((!ctrl && !alt) || isForbiddenBrowserCombo(combo)) continue;
    if (used.has(combo)) continue;
    accepted[action.id] = combo;
    used.set(combo, action.id);
  }

  // If a missing/invalid action's default collides with another accepted custom binding,
  // release that custom binding too so every fallback stays conflict-free.
  let changed = true;
  while (changed) {
    changed = false;
    for (const action of WORD_SHORTCUT_ACTIONS) {
      if (accepted[action.id]) continue;
      const owner = used.get(action.defaultCombo);
      if (owner && owner !== action.id) {
        delete accepted[owner];
        used.delete(action.defaultCombo);
        changed = true;
      }
    }
  }

  const result = {};
  for (const action of WORD_SHORTCUT_ACTIONS) {
    result[action.id] = accepted[action.id] || action.defaultCombo;
  }
  return result;
}

/** Read shortcut bindings from storage; missing/corrupt/unreadable falls back safely to defaults. */
export function readDictationWordKeys(storage) {
  try {
    const raw = storage?.getItem(DICTATION_WORD_KEYS_KEY);
    if (!raw) return { ...DEFAULT_WORD_KEYS };
    return sanitizeWordKeys(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_WORD_KEYS };
  }
}

/** Save sanitized shortcut bindings to storage. Returns false without throwing if storage fails. */
export function writeDictationWordKeys(storage, bindings) {
  try {
    if (!storage) return false;
    const clean = sanitizeWordKeys(bindings);
    storage.setItem(DICTATION_WORD_KEYS_KEY, JSON.stringify(clean));
    return true;
  } catch {
    return false;
  }
}
