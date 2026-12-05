import { useState } from 'react';
import { Volume2, Star } from 'lucide-react';
import { cardText } from '../../utils/matchGame';
import { HighlightedWord } from '../HighlightField';

function ImageFace({ url }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <Volume2 size={28} aria-hidden="true" />; // broken image: still playable by ear
  return <img src={url} alt="" loading="lazy" onError={() => setFailed(true)} className="w-full h-full max-h-24 object-cover rounded-lg" />;
}

/** Face of a card. Left cards of listen/image pairs never reveal the word in text or aria. */
export function CardFace({ card, word }) {
  if (card.side === 'left' && card.kind === 'listen-meaning') return <Volume2 size={28} aria-hidden="true" />;
  if (card.side === 'left' && card.kind === 'image-word') return <ImageFace url={word.imageUrl} />;
  const text = cardText(card, word);
  return <span className="line-clamp-3 break-words text-center leading-snug">
    {text === word.english ? <HighlightedWord text={text} highlight={word.highlight} strong /> : text}
  </span>;
}

export function Toggle({ id, checked, onChange, label, hint }) {
  return (
    <label htmlFor={id} className="flex items-center gap-3 min-h-[44px] cursor-pointer select-none">
      <input id={id} type="checkbox" role="switch" checked={checked} onChange={e => onChange(e.target.checked)} className="w-5 h-5 accent-[var(--sb-terracotta-strong)] shrink-0" />
      <span className="text-sm font-bold text-[var(--sb-ink)]">{label}{hint && <span className="block text-xs font-semibold text-[var(--sb-ink-soft)]">{hint}</span>}</span>
    </label>
  );
}

export function Stars({ count }) {
  return (
    <div className="flex gap-1" role="img" aria-label={`${count} trên 3 sao`}>
      {[1, 2, 3].map(i => (
        <Star key={i} size={36} aria-hidden="true" className={i <= count ? 'fill-[var(--sb-ochre)] text-[var(--sb-ink)]' : 'text-[var(--sb-ink-soft)] opacity-40'} />
      ))}
    </div>
  );
}

export function StatChip({ label, value, id }) {
  return (
    <div className="vm-panel rounded-xl px-3 py-1.5 text-center min-w-[64px]">
      <div className="text-[10px] font-bold uppercase text-[var(--sb-ink-soft)]">{label}</div>
      <div id={id} className="sb-font-display text-lg font-extrabold tabular-nums text-[var(--sb-ink)]">{value}</div>
    </div>
  );
}
