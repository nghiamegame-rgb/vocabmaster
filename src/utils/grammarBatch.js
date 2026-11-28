export function sentenceKey(text) {
  return text.normalize('NFKC').replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
    .replace(/[‐‑]/g, '-').trim().replace(/\s+/g, ' ').toLowerCase().replace(/[.!?]+$/, '');
}

export function createGrammarBatch(data = { vocab: [], grammar: [] }) {
  return {
    id: globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`,
    data: structuredClone(data),
  };
}
