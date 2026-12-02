import { useRef, useState } from 'react';
import { HelpCircle } from 'lucide-react';
import { playAudio } from '../../utils/audio';
import { shuffle } from '../../utils/wordSelection';
import { newFlipState, resolveTurn, formatTime } from '../../utils/matchGame';
import { CardFace, StatChip } from './MatchParts';
import { cardLabel, cardTitle, tileClass } from './matchCards';
import { useStopwatch, useTimeouts } from './matchHooks';

/** "Lật thẻ": memory game. Never calls updateWordLevel (it does not even receive it). */
export default function MatchFlip({ round, speakOnMatch, onFinish, onQuit }) {
  const [cards] = useState(() => shuffle([...round.left, ...round.right]));
  const [fs, setFs] = useState(newFlipState);
  const stateRef = useRef(fs);
  const [up, setUp] = useState([]);                 // ids currently face up and unmatched (max 2)
  const [note, setNote] = useState('');
  const [confirmQuit, setConfirmQuit] = useState(false);
  const lockRef = useRef(false);
  const { seconds, read } = useStopwatch();
  const later = useTimeouts();
  const wordOf = Object.fromEntries(round.pairs.map(p => [p.pairId, p.word]));
  const total = round.pairs.length;

  function click(card) {
    const st = stateRef.current;
    if (lockRef.current || st.matched[card.pairId] || up.includes(card.id)) return;
    const word = wordOf[card.pairId];
    if (card.side === 'left' && card.kind !== 'word-meaning') playAudio(word.english);
    if (up.length === 0) { setUp([card.id]); return; }
    const first = cards.find(c => c.id === up[0]);
    const r = resolveTurn(st, first, card);
    stateRef.current = r.state;
    setFs(r.state);
    setUp([up[0], card.id]);
    if (r.matched) {
      setNote(`Khớp: ${word.english} – ${word.vietnamese}`);
      if (speakOnMatch) playAudio(word.english);
      lockRef.current = true;
      later(() => { setUp([]); lockRef.current = false; }, 350);
      if (Object.keys(r.state.matched).length === total) {
        const secs = read();
        later(() => onFinish({ state: r.state, seconds: secs }), 900);
      }
    } else {
      setNote('Chưa khớp.');
      lockRef.current = true;
      later(() => { setUp([]); lockRef.current = false; }, 800);
    }
  }

  return (
    <div className="max-w-3xl mx-auto vm-page-enter">
      <div className="vm-panel flex flex-wrap items-center justify-between gap-2 rounded-2xl p-3 mb-2">
        <div className="flex flex-wrap gap-2">
          <StatChip label="Thời gian" value={formatTime(seconds)} id="match-time" />
          <StatChip label="Lượt lật" value={fs.turns} id="match-turns" />
          <StatChip label="Còn lại" value={total - Object.keys(fs.matched).length} id="match-left" />
        </div>
        {confirmQuit ? (
          <div className="flex items-center gap-2" role="group" aria-label="Xác nhận bỏ ván">
            <span className="text-xs font-bold text-[var(--sb-ink)]">Bỏ ván này?</span>
            <button id="match-quit-yes" type="button" onClick={onQuit} className="vm-btn min-h-[44px] px-3 rounded-xl border-2 border-[var(--sb-ink)] bg-[var(--sb-berry-soft)] text-[var(--sb-berry-text)] font-bold text-sm">Bỏ ván</button>
            <button id="match-quit-no" type="button" onClick={() => setConfirmQuit(false)} className="vm-btn min-h-[44px] px-3 rounded-xl border-2 border-[var(--sb-ink)] bg-[var(--sb-paper-card)] text-[var(--sb-ink)] font-bold text-sm">Tiếp tục</button>
          </div>
        ) : (
          <button id="match-quit" type="button" onClick={() => setConfirmQuit(true)} className="vm-btn min-h-[44px] px-4 rounded-xl border-2 border-[var(--sb-ink)] bg-[var(--sb-paper-card)] text-[var(--sb-ink)] font-bold text-sm">Bỏ ván</button>
        )}
      </div>
      <p className="text-xs font-semibold text-[var(--sb-ink-soft)] mb-3">Chế độ giải trí – không thay đổi cấp độ từ</p>
      <ul className="grid grid-cols-4 gap-1.5 sm:gap-3">
        {cards.map((card, i) => {
          const word = wordOf[card.pairId];
          const matched = Boolean(fs.matched[card.pairId]);
          const faceUp = matched || up.includes(card.id);
          const state = matched ? 'matched' : faceUp ? 'selected' : 'idle';
          return (
            <li key={card.id}>
              <button
                type="button"
                id={`match-card-${card.id}`}
                data-pair={card.pairId}
                data-state={state}
                aria-pressed={faceUp}
                aria-label={faceUp ? cardLabel(card, word, i) : `Thẻ úp số ${i + 1}`}
                title={faceUp ? cardTitle(card, word) : undefined}
                disabled={matched}
                onClick={() => click(card)}
                className={`${tileClass(state, 'aspect-[3/4] sm:aspect-[4/3] !min-h-[68px] !px-1 text-[11px] sm:text-sm overflow-hidden')}`}
              >
                {faceUp
                  ? <CardFace card={card} word={word} />
                  : <HelpCircle size={24} aria-hidden="true" className="text-[var(--sb-ink-soft)]" />}
              </button>
            </li>
          );
        })}
      </ul>
      <p role="status" aria-live="polite" className="sr-only" id="match-live">{note}</p>
    </div>
  );
}
