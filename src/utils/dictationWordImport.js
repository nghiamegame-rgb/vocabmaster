// Dictation → "Từ đã lưu" → "Nhập từ": reads a pasted word list — pure functions (tested in Node).
// Accepts the JSON array an AI returns for the VSTEP Owl "AI Words" prompt
// ([{ "vocabulary": "tip", "viWord": "…", … }]), other JSON shapes
// (strings, "word"/"english"/"term" keys, { "words": [...] }) and plain text
// separated by commas or new lines. Only the English word/phrase is kept:
// "Từ đã lưu" is deliberately a bare word list (no meaning, example, IPA).
import { normalizeWord, displayWord } from './dictationCheck.js';

export const MAX_IMPORT_WORDS = 500;
const MAX_WORD_CHARS = 100;

function jsonText(source) {
  const fenced = source.match(/```[a-z]*\s*\n?([\s\S]*?)```/i);
  if (fenced && /^[[{]/.test(fenced[1].trim())) return fenced[1].trim();
  if (/^[[{]/.test(source)) return source;
  // Chatbot text before/after an array of objects.
  const start = source.search(/\[\s*\{/);
  const end = source.lastIndexOf(']');
  if (start >= 0 && end > start) return source.slice(start, end + 1);
  return '';
}

function parseJsonLoosely(raw) {
  try { return { value: JSON.parse(raw) }; } catch (first) {
    const repaired = raw.replace(/[“”]/g, '"').replace(/,\s*([}\]])/g, '$1');
    try { return { value: JSON.parse(repaired) }; } catch { return { error: first.message }; }
  }
}

const WORD_KEYS = ['vocabulary', 'word', 'english', 'term', 'phrase'];
const LIST_KEYS = ['words', 'vocabulary', 'items', 'data'];

function wordOf(entry) {
  if (typeof entry === 'string') return entry;
  if (!entry || typeof entry !== 'object') return '';
  for (const key of WORD_KEYS) if (typeof entry[key] === 'string') return entry[key];
  return '';
}

/**
 * @returns {{ words: string[], duplicates: number, skipped: number, errors: string[], format: 'json'|'text'|'' }}
 * `words` are display forms, unique by the grader's comparison key, in input order.
 */
export function parseWordImport(text) {
  const source = String(text ?? '').trim();
  const result = { words: [], duplicates: 0, skipped: 0, errors: [], format: '' };
  if (!source) return result;

  let raw = [];
  const candidate = jsonText(source);
  if (candidate) {
    result.format = 'json';
    const parsed = parseJsonLoosely(candidate);
    if (parsed.error) {
      result.errors.push(`JSON chưa hợp lệ (${parsed.error}). Hãy copy lại nguyên phần AI trả về.`);
      return result;
    }
    let list = parsed.value;
    if (list && !Array.isArray(list)) {
      const key = LIST_KEYS.find(k => Array.isArray(list[k]));
      list = key ? list[key] : [list];
    }
    raw = list.map(wordOf);
  } else {
    result.format = 'text';
    raw = source.split(/[\n,;]+/);
  }

  const seen = new Set();
  for (const item of raw) {
    const shown = displayWord(String(item).replace(/\s+/g, ' ').trim()).slice(0, MAX_WORD_CHARS);
    const key = normalizeWord(shown);
    if (!key || !shown) { result.skipped++; continue; }
    if (seen.has(key)) { result.duplicates++; continue; }
    seen.add(key);
    result.words.push(shown);
  }
  if (result.format === 'json' && !result.words.length && !result.errors.length) {
    result.errors.push('Không tìm thấy từ nào trong JSON (cần khóa "vocabulary").');
  }
  if (result.words.length > MAX_IMPORT_WORDS) {
    result.errors.push(`Mỗi lần nhập tối đa ${MAX_IMPORT_WORDS} từ (đang có ${result.words.length}).`);
  }
  return result;
}
