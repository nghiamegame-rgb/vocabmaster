import { useRef, useState } from 'react';
import { playAudio } from '../../utils/audio';
import { newQuickState, resolveAttempt, formatTime } from '../../utils/matchGame';
import { CardFace, StatChip } from './MatchParts';
import { cardLabel, cardTitle, tileClass } from './matchCards';
import { useStopwatch, useTimeouts } from './matchHooks';

/**
 * "Nối nhanh". The round (a snapshot of its words) is fixed for the whole game:
 * updateWordLevel changes `words` upstream but nothing here depends on it.
 * Side effects (level write, audio) run in the click handler, never inside a state updater.
 */
export default function MatchQuick({ round, speakOnMatch, trackLevel, onLevel, onFinish, onQuit }) {
  const [qs, setQs] = useState(newQuickState);
  const stateRef = useRef(qs);
  const [sel, setSel] = useState(null);          // { side, id } of the card waiting for its partner
  const [bad, setBad] = useState([]);            // card ids flashing red
  const [note, setNote] = useState('');          // aria-live announcement
  const [confirmQuit, setConfirmQuit] = useState(false);
  const doneRef = useRef(false);
  const { seconds, read } = useStopwatch();
  const later = useTimeouts();
  const wordOf = Object.fromEntries(round.pairs.map(p => [p.pairId, p.word]));
  const total = round.pairs.length;
  const matchedCount = Object.keys(qs.matched).length;

  function click(card) {
    if (doneRef.current || stateRef.current.matched[card.pairId]) return;
    const word = wordOf[card.pairId];
    if (card.side === 'left' && card.kind !== 'word-meaning') playAudio(word.english); // listen/image cards: tapping also reads the word
    if (sel?.id === card.id) { setSel(null); return; }
    if (!sel || sel.side === card.side) { setSel({ side: card.side, id: card.id, pairId: card.pairId }); return; }
    const leftPair = card.side === 'left' ? card.pairId : sel.pairId;
    const rightPair = card.side === 'right' ? card.pairId : sel.pairId;
    const r = resolveAttempt(stateRef.current, leftPair, rightPair);
    stateRef.current = r.state;
    setQs(r.state);
    setSel(null);
    if (!r.correct) {
      setBad([sel.id, card.id]);
      setNote('Chưa đúng, thử lại.');
      later(() => setBad([]), 500);
      return;
    }
    const w = wordOf[leftPair];
    setNote(`Đúng: ${w.english} – ${w.vietnamese}`);
    if (trackLevel) onLevel(w.english, r.levelUpdate.remembered);
    if (speakOnMatch) playAudio(w.english);
    if (Object.keys(r.state.matched).length === total) {
      doneRef.current = true;
      const secs = read();
      later(() => onFinish({ state: r.state, seconds: secs }), 600);
    }
  }

  function column(cards, side) {
    return (
      <ul className="flex flex-col gap-2 sm:gap-3 min-w-0" aria-label={side === 'left' ? 'Cột trái' : 'Cột phải'}>
        {cards.map((card, i) => {
          const word = wordOf[card.pairId];
          const matched = Boolean(qs.matched[card.pairId]);
          const state = matched ? 'matched' : bad.includes(card.id) ? 'bad' : sel?.id === card.id ? 'selected' : 'idle';
          return (
            <li key={card.id}>
              <button
                type="button"
                id={`match-card-${card.id}`}
                data-pair={card.pairId}
                data-state={state}
                disabled={matched}
                aria-pressed={state === 'selected'}
                aria-label={cardLabel(card, word, i)}
                title={cardTitle(card, word)}
                onClick={() => click(card)}
                className={tileClass(state)}
              >
                <CardFace card={card} word={word} />
              </button>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <div className="max-w-3xl mx-auto vm-page-enter">
      <div className="vm-panel flex flex-wrap items-center justify-between gap-2 rounded-2xl p-3 mb-4">
        <div className="flex flex-wrap gap-2">
          <StatChip label="Thời gian" value={formatTime(seconds)} id="match-time" />
          <StatChip label="Còn lại" value={total - matchedCount} id="match-left" />
          <StatChip label="Lỗi" value={qs.mistakes} id="match-mistakes" />
          <StatChip label="Combo" value={qs.combo} id="match-combo" />
        </div>
        {confirmQuit ? (
          <div className="flex items-center gap-2" role="group" aria-label="Xác nhận bỏ ván">
            <span className="text-xs font-bold text-[var(--sb-ink)]">Bỏ ván? Các từ chưa ghép không tính cấp độ.</span>
            <button id="match-quit-yes" type="button" onClick={onQuit} className="vm-btn min-h-[44px] px-3 rounded-xl border-2 border-[var(--sb-ink)] bg-[var(--sb-berry-soft)] text-[var(--sb-berry-text)] font-bold text-sm">Bỏ ván</button>
            <button id="match-quit-no" type="button" onClick={() => setConfirmQuit(false)} className="vm-btn min-h-[44px] px-3 rounded-xl border-2 border-[var(--sb-ink)] bg-[var(--sb-paper-card)] text-[var(--sb-ink)] font-bold text-sm">Tiếp tục</button>
          </div>
        ) : (
          <button id="match-quit" type="button" onClick={() => setConfirmQuit(true)} className="vm-btn min-h-[44px] px-4 rounded-xl border-2 border-[var(--sb-ink)] bg-[var(--sb-paper-card)] text-[var(--sb-ink)] font-bold text-sm">Bỏ ván</button>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2 sm:gap-6">
        {column(round.left, 'left')}
        {column(round.right, 'right')}
      </div>
      <p role="status" aria-live="polite" className="sr-only" id="match-live">{note}</p>
    </div>
  );
}
