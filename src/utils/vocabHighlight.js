// Vocabulary-only spelling highlight. Stored as half-open UTF-16 ranges on the saved
// `english` text: "harbour" + "4-7" marks "our"; several ranges: "1-2,5-7".
// Always normalised: sorted, clamped to the text, overlapping/touching ranges merged.
export function parseHighlight(value, length) {
  if (typeof value !== 'string' || !value) return [];
  const ranges = [];
  for (const part of value.split(',')) {
    const m = /^\s*(\d+)\s*-\s*(\d+)\s*$/.exec(part);
    if (!m) continue;
    const start = Math.min(+m[1], length), end = Math.min(+m[2], length);
    if (end > start) ranges.push([start, end]);
  }
  ranges.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const r of ranges) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push([...r]);
  }
  return merged;
}
const format = ranges => ranges.map(([s, e]) => `${s}-${e}`).join(',');
export const normalizeHighlight = (value, length) => format(parseHighlight(value, length));

export function addHighlight(value, length, start, end) {
  return normalizeHighlight(`${value || ''},${start}-${end}`, length);
}
// Removes [start,end) from the ranges; no selection (start >= end) removes everything.
export function removeHighlight(value, length, start, end) {
  if (!(end > start)) return '';
  const out = [];
  for (const [s, e] of parseHighlight(value, length)) {
    if (e <= start || s >= end) out.push([s, e]);
    else {
      if (s < start) out.push([s, start]);
      if (e > end) out.push([end, e]);
    }
  }
  return format(out);
}
// Plain-text pieces for rendering: [{ text, on }]. Never produces HTML.
export function highlightSegments(text, value) {
  const ranges = parseHighlight(value, text.length), out = [];
  let pos = 0;
  for (const [s, e] of ranges) {
    if (s > pos) out.push({ text: text.slice(pos, s), on: false });
    out.push({ text: text.slice(s, e), on: true });
    pos = e;
  }
  if (pos < text.length) out.push({ text: text.slice(pos), on: false });
  return out;
}
