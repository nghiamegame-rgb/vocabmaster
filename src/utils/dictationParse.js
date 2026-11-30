// Parsing a pasted lesson — pure functions (tested in Node).
// One line = one sentence, optionally "English | Tiếng Việt". A line holding a
// whole paragraph is split at . ? ! … without splitting Mr., Dr., U.S., 3.5 …
// A JSON lesson (see buildTranscriptPrompt) is taken sentence by sentence as is.

export const MAX_LESSON_SENTENCES = 500;
export const MAX_SENTENCE_CHARS = 1000;
export const MAX_TITLE_CHARS = 120;

const ABBREVIATIONS = new Set([
  'mr', 'mrs', 'ms', 'dr', 'prof', 'sr', 'jr', 'st', 'mt', 'vs', 'etc', 'eg', 'ie', 'cf', 'al',
  'am', 'pm', 'no', 'nos', 'vol', 'fig', 'inc', 'ltd', 'co', 'corp', 'dept', 'est', 'approx',
  'jan', 'feb', 'mar', 'apr', 'jun', 'jul', 'aug', 'sep', 'sept', 'oct', 'nov', 'dec', 'gov', 'gen', 'capt', 'lt', 'col',
]);

function isAbbreviation(wordBefore) {
  const bare = wordBefore.replace(/^[("'“‘[]+/, '');
  if (/^[IiAa]$/.test(bare)) return false; // "It was I." ends a sentence
  if (/^(?:\p{L}\.)+$/u.test(bare + '.')) return true; // U.S. / e.g. / J. (initials)
  return ABBREVIATIONS.has(bare.replace(/\./g, '').toLowerCase());
}

/** Splits running text into sentences. */
export function splitSentences(text) {
  const source = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!source) return [];
  const sentences = [];
  let start = 0;
  // A boundary: terminal marks, optional closing quotes/brackets, then a space.
  const boundary = /([.?!…]+)(["'”’)\]]*)(\s+)/gu;
  let match;
  while ((match = boundary.exec(source))) {
    const end = match.index + match[1].length + match[2].length;
    const next = source.slice(match.index + match[0].length);
    const before = source.slice(start, match.index).split(' ').pop() || '';
    const marks = match[1];
    if (marks === '.' && isAbbreviation(before)) continue;
    // Only split before something that can start a sentence (not "etc. and").
    if (/^\p{Ll}/u.test(next)) continue;
    sentences.push(source.slice(start, end).trim());
    start = match.index + match[0].length;
  }
  const rest = source.slice(start).trim();
  if (rest) sentences.push(rest);
  return sentences.filter(Boolean);
}

// ── JSON lessons (answer of "Prompt chuyển transcript") ─────────────────────
// { "title": "…", "sentences": [ { "en": "…", "vi": "…" }, … ] }
// Also accepted: a bare array, "items"/"lines" instead of "sentences",
// "english"/"vietnamese" keys, plain strings, a ```json fence, text around it.

/** The JSON text inside the input, or '' when the input is not a JSON lesson. */
function jsonCandidate(text) {
  const source = String(text ?? '').trim();
  if (!source) return '';
  const fenced = source.match(/```[a-z]*\s*\n?([\s\S]*?)```/i);
  if (fenced && /^[[{]/.test(fenced[1].trim())) return fenced[1].trim();
  if (/^\{/.test(source) || /^\[\s*[{"\]]/.test(source)) return source;
  // Chatbot text before/after the object, without a fence.
  if (/"(?:sentences|items|lines)"\s*:/.test(source)) {
    const start = source.indexOf('{');
    const end = source.lastIndexOf('}');
    if (start >= 0 && end > start) return source.slice(start, end + 1);
  }
  return '';
}

/** True when the input will be read as a JSON lesson instead of plain text. */
export function isJsonLessonInput(text) {
  return Boolean(jsonCandidate(text));
}

function parseJsonLoosely(raw) {
  try { return { value: JSON.parse(raw) }; } catch (first) {
    // Common chatbot slips: trailing commas, curly quotes around keys/values.
    const repaired = raw
      .replace(/[“”]/g, '"')
      .replace(/,\s*([}\]])/g, '$1');
    try { return { value: JSON.parse(repaired) }; } catch { return { error: first.message }; }
  }
}

const clean = value => (typeof value === 'string' || typeof value === 'number'
  ? String(value).replace(/\s+/g, ' ').trim() : '');

function jsonLesson(raw) {
  const errors = [];
  const parsed = parseJsonLoosely(raw);
  if (parsed.error) return { items: [], errors: [`JSON chưa hợp lệ (${parsed.error}). Hãy copy lại nguyên khối code AI trả về.`] };
  let root = parsed.value;
  if (root && !Array.isArray(root) && Array.isArray(root.lessons)) {
    if (root.lessons.length !== 1) {
      return { items: [], errors: [`JSON có ${root.lessons.length} bài; mỗi lần chỉ dán một bài.`] };
    }
    root = root.lessons[0];
  }
  const list = Array.isArray(root) ? root : (root?.sentences ?? root?.items ?? root?.lines);
  if (!Array.isArray(list)) {
    return { items: [], errors: ['JSON thiếu danh sách "sentences".'] };
  }
  const title = Array.isArray(root) ? '' : clean(root?.title ?? root?.name ?? root?.lesson).slice(0, MAX_TITLE_CHARS);
  const items = [];
  list.forEach((entry, index) => {
    if (typeof entry === 'string') {
      const english = clean(entry);
      if (english) items.push({ english, vietnamese: '' });
      return;
    }
    const english = clean(entry?.en ?? entry?.english ?? entry?.sentence ?? entry?.text);
    const vietnamese = clean(entry?.vi ?? entry?.vietnamese ?? entry?.translation);
    if (!english) errors.push(`Mục ${index + 1} trong JSON thiếu câu tiếng Anh ("en").`);
    else items.push({ english, vietnamese });
  });
  return { items, errors, title };
}

/**
 * @returns {{ items: { english: string, vietnamese: string }[], errors: string[], title?: string }}
 * `title` is present only when a JSON lesson carries one.
 */
export function parseLessonInput(text) {
  const candidate = jsonCandidate(text);
  if (candidate) {
    const { items, errors, title } = jsonLesson(candidate);
    validateItems(items, errors);
    return title ? { items, errors, title } : { items, errors };
  }
  const items = [];
  const errors = [];
  const lines = String(text ?? '').split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  lines.forEach((line, index) => {
    if (line.includes('|')) {
      const [english, ...rest] = line.split('|');
      const en = english.replace(/\s+/g, ' ').trim();
      const vi = rest.join('|').replace(/\s+/g, ' ').trim();
      if (!en) errors.push(`Dòng ${index + 1}: thiếu câu tiếng Anh trước dấu |.`);
      else items.push({ english: en, vietnamese: vi });
      return;
    }
    for (const sentence of splitSentences(line)) items.push({ english: sentence, vietnamese: '' });
  });
  validateItems(items, errors);
  return { items, errors };
}

function validateItems(items, errors) {
  items.forEach((item, index) => {
    if (item.english.length > MAX_SENTENCE_CHARS) errors.push(`Câu ${index + 1} dài quá ${MAX_SENTENCE_CHARS} ký tự.`);
    if (!/[\p{L}\p{N}]/u.test(item.english)) errors.push(`Câu ${index + 1} không có chữ nào để chép.`);
  });
  if (items.length > MAX_LESSON_SENTENCES) errors.push(`Một bài tối đa ${MAX_LESSON_SENTENCES} câu (đang có ${items.length}).`);
}
