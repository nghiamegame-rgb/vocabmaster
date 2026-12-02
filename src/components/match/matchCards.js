import { cardText } from '../../utils/matchGame';

export function cardLabel(card, word, index) {
  if (card.side === 'left' && card.kind === 'listen-meaning') return `Nghe từ số ${index + 1}`;
  if (card.side === 'left' && card.kind === 'image-word') return `Hình minh họa số ${index + 1}`;
  return cardText(card, word);
}

export function cardTitle(card, word) {
  return card.side === 'left' && card.kind !== 'word-meaning' ? undefined : cardText(card, word);
}

const TILE = {
  idle: 'bg-[var(--sb-paper-card)] border-[var(--sb-ink)] shadow-[var(--sb-shadow-sm)] hover:bg-[var(--sb-paper-deep)]',
  selected: 'bg-[var(--sb-ochre-soft)] border-[var(--sb-terracotta-strong)] shadow-[3px_3px_0_var(--sb-terracotta-strong)]',
  matched: 'bg-[var(--sb-forest-soft)] border-[var(--sb-forest-text)] opacity-50 cursor-default',
  bad: 'match-shake bg-[var(--sb-berry-soft)] border-[var(--sb-berry-text)]',
};

export function tileClass(state, extra = '') {
  return `vm-btn flex items-center justify-center min-h-[56px] w-full px-2 py-2 rounded-xl border-2 text-[var(--sb-ink)] font-bold text-sm sm:text-base ${TILE[state]} ${extra}`;
}
