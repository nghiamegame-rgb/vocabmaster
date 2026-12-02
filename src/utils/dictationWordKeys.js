// Per-device customizable keyboard shortcuts for Dictation → "Từ đã lưu" → "Luyện nghe".
// Stored only in this browser's LocalStorage (v2 key). Never synced to the cloud and never in backups.

export const LEGACY_DICTATION_WORD_KEYS_KEY = 'vocabmaster_dictation_word_keys';
export const DICTATION_WORD_KEYS_KEY = 'vocabmaster_dictation_word_keys_v2';

export const WORD_SHORTCUT_ACTIONS = [
  { id: 'replay', label: 'Nghe lại', defaultCombo: 'Enter' },
  { id: 'star0', label: 'Sao ô 1', defaultCombo: '1' },
  { id: 'star1', label: 'Sao ô 2', defaultCombo: '2' },
  { id: 'star2', label: 'Sao ô 3', defaultCombo: '3' },
  { id: 'star3', label: 'Sao ô 4', defaultCombo: '4' },
  { id: 'toggleMask', label: 'Ẩn/Hiện chữ', defaultCombo: 'ArrowUp' },
  { id: 'master', label: 'Đã thuộc', defaultCombo: 'ArrowRight' },
  { id: 'next', label: 'Bỏ qua / Từ kế tiếp', defaultCombo: 'ArrowDown' },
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
  'Enter', 'Escape', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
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

/** Plain (no-modifier) keys allowed as shortcuts: never letters or characters that appear in English words. */
export const PLAIN_KEY_CHOICES = Object.freeze([
  '0', '1', '2', '3', '4', '5', '6', '7', '8', '9',
  'Enter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  '/', ';', '[', ']', '\\', '=', '`',
]);
export const ALLOWED_PLAIN_KEYS = new Set(PLAIN_KEY_CHOICES);

/** Keys read from `event.code` when an input method (Vietnamese Telex/VNI…) reports key "Process". */
const PROCESS_CODES = new Set(['Enter', 'Escape', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
/** Under an input method, only these codes may run a shortcut (never letters: they are being typed). */
const PROCESS_SHORTCUT_CODE_RE = /^(Digit[0-9]|Enter|Arrow(Up|Down|Left|Right))$/;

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
  ESCAPE: 'Escape',
  ESC: 'Escape',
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
  'Ctrl+Escape',
  'Alt+D', 'Alt+ArrowLeft', 'Alt+ArrowRight', 'Alt+Home', 'Alt+Tab', 'Alt+Escape',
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

  if (key === 'Enter' || key === 'Escape' || key === 'ArrowUp' || key === 'ArrowDown' || key === 'ArrowLeft' || key === 'ArrowRight') {
    return key;
  }
  if (key === 'Process' && PROCESS_CODES.has(code)) return code;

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

  // Fallback for synthetic events without `code`: single ASCII letter, digit, or punctuation.
  if (!code && /^[a-zA-Z0-9]$/.test(key)) return key.toUpperCase();
  if (!code && ALLOWED_PUNCTUATION.has(key)) return key;

  return null;
}

/**
 * Convert a KeyboardEvent into a canonical combo string like "Enter", "1", "ArrowUp", "Alt+W",
 * "Ctrl+Enter", or "H" / "Shift+1" (so validation can explain why disallowed keys are rejected).
 * Input-method events (key "Process", isComposing) are read from `event.code` when possible.
 * Returns null when using Meta, modifier-only, or the key cannot be read.
 */
export function normalizeEventToCombo(event) {
  if (!event || event.metaKey || isModifierOnlyEvent(event)) return null;
  const mainKey = extractMainKeyFromEvent(event);
  if (!mainKey) return null;
  const parts = [];
  if (event.ctrlKey) parts.push('Ctrl');
  if (event.altKey) parts.push('Alt');
  if (event.shiftKey) parts.push('Shift');
  parts.push(mainKey);
  return parts.join('+');
}

/** Parse and canonicalize a stored combo string (e.g. "alt + w" → "Alt+W", "↑" → "ArrowUp"). */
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

const TRY_INSTEAD = 'Hãy chọn số, mũi tên hoặc Enter, hoặc bấm vào một phím bên dưới.';
/** Shown when an input method hides which key was pressed. */
export const UNREADABLE_KEY_ERROR = 'Không đọc được phím này. Hãy chuyển bộ gõ sang tiếng Anh hoặc bấm vào một phím bên dưới.';

/** Check whether a canonical combo is structurally allowed (disregarding duplicate conflicts). */
function checkComboEligibility(combo) {
  if (isForbiddenBrowserCombo(combo)) {
    return { ok: false, reason: 'forbidden', error: 'Phím này trình duyệt đã dùng' };
  }
  const { ctrl, alt, shift, mainKey } = splitCombo(combo);
  if (ctrl || alt) {
    if (mainKey === 'Escape') {
      return { ok: false, reason: 'forbidden', error: 'Phím này trình duyệt đã dùng' };
    }
    return { ok: true, combo };
  }
  if (/^[A-Z]$/.test(mainKey)) {
    return {
      ok: false,
      reason: 'plain_letter',
      error: `Chữ cái sẽ bị gõ vào ô. ${TRY_INSTEAD}`,
    };
  }
  if (shift) {
    return {
      ok: false,
      reason: 'plain_disallowed',
      error: `Không cần giữ Shift. ${TRY_INSTEAD}`,
    };
  }
  if (!ALLOWED_PLAIN_KEYS.has(mainKey)) {
    return {
      ok: false,
      reason: 'plain_disallowed',
      error: `Phím ${mainKey === 'Space' ? 'cách' : 'này'} không dùng làm phím tắt được. ${TRY_INSTEAD}`,
    };
  }
  return { ok: true, combo };
}

/** Format a canonical combo for display in <kbd> and button titles, e.g. "ArrowUp" → "↑", "Alt+W" → "Alt + W". */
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
  const eligibility = checkComboEligibility(combo);
  if (!eligibility.ok) return eligibility;

  for (const action of WORD_SHORTCUT_ACTIONS) {
    if (action.id === actionId) continue;
    if (bindings?.[action.id] === combo) {
      return {
        ok: false,
        reason: 'duplicate',
        conflictWith: action.id,
        error: `Trùng với chức năng "${ACTION_LABELS[action.id]}". Hãy chọn phím khác.`,
      };
    }
  }
  return { ok: true, combo };
}

/** Find which action id matches a KeyboardEvent under the given `bindings`, or null. */
export function matchWordShortcut(event, bindings = DEFAULT_WORD_KEYS) {
  // Mid-composition keys (Enter/arrows choosing accents) never run shortcuts; an input-method
  // "Process" key outside composition still does, read from its code, but only digits/Enter/arrows.
  if (!event || event.isComposing || event.repeat || event.metaKey) return null;
  if (event.key === 'Process' && !PROCESS_SHORTCUT_CODE_RE.test(event.code || '')) return null;
  const combo = normalizeEventToCombo(event);
  if (!combo) return null;
  for (const action of WORD_SHORTCUT_ACTIONS) {
    if (bindings?.[action.id] === combo) return action.id;
  }
  return null;
}

/** Sanitize a parsed JSON map, falling back to defaults for missing/garbage/disallowed/duplicate entries. */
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
    if (!checkComboEligibility(combo).ok) continue;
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

/** Read shortcut bindings from storage (v2 key only; legacy key is ignored). */
export function readDictationWordKeys(storage) {
  try {
    const raw = storage?.getItem(DICTATION_WORD_KEYS_KEY);
    if (!raw) return { ...DEFAULT_WORD_KEYS };
    return sanitizeWordKeys(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_WORD_KEYS };
  }
}

/** Save sanitized shortcut bindings to storage (v2 key) and best-effort remove legacy key. */
export function writeDictationWordKeys(storage, bindings) {
  try {
    if (!storage) return false;
    const clean = sanitizeWordKeys(bindings);
    storage.setItem(DICTATION_WORD_KEYS_KEY, JSON.stringify(clean));
    try { storage.removeItem?.(LEGACY_DICTATION_WORD_KEYS_KEY); } catch { /* ignore */ }
    return true;
  } catch {
    return false;
  }
}
