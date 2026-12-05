import { Volume2, Trophy, RefreshCw, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { playAudio } from '../../utils/audio';
import { formatTime } from '../../utils/matchGame';
import { Stars } from './MatchParts';
import { HighlightedWord } from '../HighlightField';

function levelNote(entry, latestWords) {
  if (!entry.recorded) return null;
  const now = latestWords.find(w => w.id === entry.word.id);
  if (!now) return null;
  if (now.level > entry.word.level) return { text: `Lên cấp L${now.level}`, cls: 'text-[var(--sb-forest-text)]' };
  if (now.level < entry.word.level) return { text: `Xuống cấp L${now.level}`, cls: 'text-[var(--sb-berry-text)]' };
  return { text: `Giữ L${now.level}`, cls: 'text-[var(--sb-ink-soft)]' };
}

export default function MatchResult({ result, latestWords, onNew, onRetry, onSetup }) {
  const { mode, pairs, seconds, mistakes, turns, score, stars, maxCombo, entries, trackLevel, best, brokeTime, brokeScore } = result;
  const hasWrong = entries.some(e => e.wrong);
  const btn = 'vm-btn min-h-[48px] px-5 rounded-xl border-2 border-[var(--sb-ink)] font-bold flex items-center justify-center gap-2';
  return (
    <div className="max-w-2xl mx-auto vm-page-enter">
      <div className="sb-card p-5 sm:p-6 flex flex-col items-center gap-3 vm-scale-in">
        <h2 className="sb-font-display text-2xl font-extrabold text-[var(--sb-ink)]">Hoàn thành!</h2>
        <Stars count={stars} />
        {(brokeTime || brokeScore) && (
          <p id="match-record-note" role="status" className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-[var(--sb-ochre-soft)] border-2 border-[var(--sb-ink)] text-[var(--sb-ochre-text)] font-extrabold text-sm">
            <Trophy size={16} aria-hidden="true" /> Kỷ lục mới! {brokeTime && brokeScore ? 'Cả thời gian và điểm.' : brokeTime ? 'Thời gian nhanh nhất.' : 'Điểm cao nhất.'}
          </p>
        )}
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2 w-full text-center">
          {[
            ['Thời gian', formatTime(seconds)],
            [mode === 'flip' ? 'Lượt lật' : 'Lỗi', mode === 'flip' ? turns : mistakes],
            ['Điểm', score],
            ['Combo tối đa', maxCombo],
          ].map(([k, v]) => (
            <div key={k} className="vm-panel rounded-xl py-2">
              <dt className="text-[10px] font-bold uppercase text-[var(--sb-ink-soft)]">{k}</dt>
              <dd className="sb-font-display text-xl font-extrabold tabular-nums text-[var(--sb-ink)]">{v}</dd>
            </div>
          ))}
        </dl>
        {best && <p id="match-best" className="text-xs font-semibold text-[var(--sb-ink-soft)]">Kỷ lục ({pairs} cặp): {formatTime(best.bestTime)} · {best.bestScore} điểm</p>}
        {mode === 'flip' && <p className="text-xs font-semibold text-[var(--sb-ink-soft)]">Chế độ giải trí – không thay đổi cấp độ từ</p>}
      </div>

      <ul id="match-result-words" className="sb-card mt-4 divide-y-2 divide-[var(--sb-ink-border)]">
        {entries.map(e => {
          const note = trackLevel ? levelNote(e, latestWords) : null;
          return (
            <li key={e.word.id} data-wrong={e.wrong} className={`flex items-center gap-3 px-3 py-2 ${e.wrong ? 'bg-[var(--sb-berry-soft)]' : ''}`}>
              <button type="button" aria-label={`Nghe từ ${e.word.english}`} onClick={() => playAudio(e.word.english)} className="vm-btn min-w-[44px] min-h-[44px] rounded-full border-2 border-[var(--sb-ink)] bg-[var(--sb-terracotta-soft)] text-[var(--sb-terracotta-text)] flex items-center justify-center shrink-0">
                <Volume2 size={18} aria-hidden="true" />
              </button>
              <div className="min-w-0 flex-1">
                <p className="font-extrabold text-[var(--sb-ink)] break-words"><HighlightedWord text={e.word.english} highlight={e.word.highlight} strong /></p>
                <p className="text-sm text-[var(--sb-ink-soft)] font-semibold break-words line-clamp-2" title={e.word.vietnamese}>{e.word.vietnamese}</p>
              </div>
              <div className="text-right text-xs font-bold shrink-0">
                {e.wrong && <p className="text-[var(--sb-berry-text)]">Nối nhầm</p>}
                {note && <p className={note.cls}>{note.text}</p>}
              </div>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap gap-3 mt-4">
        <button id="match-again" type="button" onClick={onNew} className={`${btn} vm-btn-primary`}><RefreshCw size={18} aria-hidden="true" /> Ván mới</button>
        {hasWrong && <button id="match-retry" type="button" onClick={onRetry} className={`${btn} bg-[var(--sb-berry-soft)] text-[var(--sb-berry-text)]`}><RotateCcw size={18} aria-hidden="true" /> Chơi lại các từ sai</button>}
        <button id="match-setup" type="button" onClick={onSetup} className={`${btn} bg-[var(--sb-paper-card)] text-[var(--sb-ink)]`}><SlidersHorizontal size={18} aria-hidden="true" /> Đổi thiết lập</button>
      </div>
    </div>
  );
}
