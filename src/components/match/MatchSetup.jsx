import { useMemo } from 'react';
import { Filter, Star, Play } from 'lucide-react';
import { PAIR_COUNTS, filterPool, hasImage, pickGameWords, wordTypeOf, MIN_PAIRS } from '../../utils/matchGame';
import { Toggle } from './MatchParts';

const LEVEL_OPTS = [
  { value: null, label: 'All Levels' },
  { value: 1, label: 'L1 — New' },
  { value: 2, label: 'L2 — Familiar' },
  { value: 3, label: 'L3 — Learning' },
  { value: 4, label: 'L4 — Proficient' },
  { value: 5, label: 'L5 — Mastered' },
];
const TYPE_OPTS = [
  { value: 'All', label: 'All Types', icon: '🔤' },
  { value: 'Word', label: 'Words', icon: '📝' },
  { value: 'Phrase', label: 'Phrases', icon: '💬' },
  { value: 'Family', label: 'Families', icon: '🌳' },
  { value: 'Preposition', label: 'Prepositions', icon: '🔗' },
];
const MODE_OPTS = [{ value: 'quick', label: 'Nối nhanh' }, { value: 'flip', label: 'Lật thẻ' }];
const PAIR_TYPE_OPTS = [
  { value: 'word-meaning', label: 'Từ ↔ Nghĩa' },
  { value: 'listen-meaning', label: 'Nghe ↔ Nghĩa' },
  { value: 'image-word', label: 'Hình ↔ Từ' },
  { value: 'mixed', label: 'Trộn' },
];

const pill = on => `vm-btn min-h-[44px] px-3 py-1.5 rounded-full text-xs font-bold border-2 ${
  on ? 'vm-btn-primary' : 'bg-[var(--sb-paper-card)] text-[var(--sb-ink)] hover:bg-[var(--sb-paper-deep)] border-[var(--sb-ink-border)]'}`;

function Group({ title, children }) {
  return (
    <fieldset className="mb-5 min-w-0">
      <legend className="text-xs font-extrabold uppercase text-[var(--sb-ink-soft)] mb-2">{title}</legend>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </fieldset>
  );
}

export default function MatchSetup({ words, prefs, setPrefs, onStart }) {
  const { level, type, hardOnly, mode, pairType, pairs, speakOnMatch, trackLevel } = prefs;
  const set = patch => setPrefs({ ...prefs, ...patch });

  const pool = useMemo(() => filterPool(words, prefs), [words, prefs]);
  const imagePool = useMemo(() => pool.filter(hasImage), [pool]);
  // Deterministic probe: how many words a game could really use (no duplicate meanings/words).
  const playable = useMemo(() => pickGameWords(pool, 8, { rng: () => 0.5 }).length, [pool]);
  const playableImage = useMemo(() => pickGameWords(imagePool, 8, { rng: () => 0.5 }).length, [imagePool]);
  const imageOk = playableImage >= MIN_PAIRS;
  // A disabled pair type must never stay selected.
  const effectivePairType = pairType === 'image-word' && !imageOk ? 'word-meaning' : pairType;
  const usable = effectivePairType === 'image-word' ? playableImage : playable;
  const canStart = usable >= MIN_PAIRS;
  const base = w => (!hardOnly || w.hardMarked) && (type === 'All' || wordTypeOf(w) === type);
  const baseT = w => (!hardOnly || w.hardMarked) && (level === null || w.level === level);

  if (words.length === 0) {
    return (
      <div className="vm-page-enter flex flex-col items-center justify-center py-16">
        <div className="sb-card px-6 py-8 text-center">
          <p className="text-[var(--sb-ink-soft)] font-semibold">Chưa có từ nào. Hãy thêm từ trong tab Vocabulary.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto vm-page-enter">
      <div className="mb-5">
        <h1 className="sb-font-display text-3xl font-extrabold text-[var(--sb-ink)] mb-1">Ghép cặp</h1>
        <p className="text-[var(--sb-ink-soft)] font-semibold text-sm">Nối từ với nghĩa thật nhanh. Mỗi từ ghép đúng ngay lần đầu sẽ được tính để lên cấp.</p>
      </div>

      <div className="sb-card p-4 sm:p-5 mb-5">
        <Group title="Kiểu chơi">
          {MODE_OPTS.map(o => (
            <button key={o.value} id={`match-mode-${o.value}`} type="button" aria-pressed={mode === o.value} onClick={() => set({ mode: o.value })} className={pill(mode === o.value)}>{o.label}</button>
          ))}
          {mode === 'flip' && <span className="text-xs font-semibold text-[var(--sb-ink-soft)] w-full">Chế độ giải trí – không thay đổi cấp độ từ</span>}
        </Group>

        <Group title="Loại cặp">
          {PAIR_TYPE_OPTS.map(o => {
            const off = o.value === 'image-word' && !imageOk;
            return (
              <button key={o.value} id={`match-pairtype-${o.value}`} type="button" disabled={off} aria-pressed={effectivePairType === o.value} onClick={() => set({ pairType: o.value })} className={`${pill(effectivePairType === o.value)} disabled:opacity-50 disabled:cursor-not-allowed`}>{o.label}</button>
            );
          })}
          {!imageOk && <span id="match-image-note" className="text-xs font-semibold text-[var(--sb-ink-soft)] w-full">Hình ↔ Từ cần ít nhất {MIN_PAIRS} từ có ảnh (hiện có {imagePool.length}).</span>}
        </Group>

        <Group title="Số cặp mỗi ván">
          {PAIR_COUNTS.map(n => (
            <button key={n} id={`match-pairs-${n}`} type="button" aria-pressed={pairs === n} onClick={() => set({ pairs: n })} className={pill(pairs === n)}>{n} cặp</button>
          ))}
          {canStart && usable < pairs && <span className="text-xs font-semibold text-[var(--sb-ink-soft)] w-full">Bộ lọc chỉ đủ {usable} cặp, ván này sẽ dùng {usable} cặp.</span>}
        </Group>

        <Group title="Bộ lọc từ">
          <Filter size={13} aria-hidden="true" className="text-[var(--sb-ink-soft)] shrink-0" />
          {LEVEL_OPTS.map(o => {
            const count = words.filter(w => base(w) && (o.value === null || w.level === o.value)).length;
            return (
              <button key={String(o.value)} id={`match-level-${o.value ?? 'all'}`} type="button" aria-pressed={level === o.value} onClick={() => set({ level: o.value })} className={pill(level === o.value)}>{o.label} ({count})</button>
            );
          })}
          <button id="match-hard-toggle" type="button" aria-pressed={hardOnly} onClick={() => set({ hardOnly: !hardOnly })}
            className={`vm-btn min-h-[44px] flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border-2 ${hardOnly ? 'bg-[var(--sb-ochre-soft)] text-[var(--sb-ochre-text)] border-[var(--sb-ink)] shadow-[var(--sb-shadow-sm)]' : 'bg-[var(--sb-paper-card)] text-[var(--sb-ink)] hover:bg-[var(--sb-ochre-soft)] border-[var(--sb-ink-border)]'}`}>
            <Star size={12} aria-hidden="true" className={hardOnly ? 'fill-[var(--sb-ochre)]' : ''} />
            <span>Chỉ từ khó ⭐</span>
            <span>({words.filter(w => Boolean(w.hardMarked) && (level === null || w.level === level) && (type === 'All' || wordTypeOf(w) === type)).length})</span>
          </button>
        </Group>
        <Group title="Loại từ">
          {TYPE_OPTS.map(o => {
            const count = words.filter(w => baseT(w) && (o.value === 'All' || wordTypeOf(w) === o.value)).length;
            return (
              <button key={o.value} id={`match-type-${o.value.toLowerCase()}`} type="button" aria-pressed={type === o.value} onClick={() => set({ type: o.value })} className={pill(type === o.value)}>{o.icon} {o.label} ({count})</button>
            );
          })}
        </Group>

        <div className="border-t-2 border-[var(--sb-ink-border)] pt-3">
          <Toggle id="match-speak" checked={speakOnMatch} onChange={v => set({ speakOnMatch: v })} label="Đọc từ khi ghép đúng" />
          {mode === 'quick' && <Toggle id="match-track" checked={trackLevel} onChange={v => set({ trackLevel: v })} label="Tính vào cấp độ" hint="Ghép đúng ngay lần đầu: lên một bậc tiến độ; từng nối nhầm: ôn lại." />}
        </div>
      </div>

      <p id="match-pool" className="text-xs font-bold text-[var(--sb-ink-soft)] mb-2">{pool.length} từ khớp bộ lọc</p>
      {!canStart && (
        <p id="match-empty" role="status" className="sb-paper-note px-4 py-3 mb-3 text-sm font-semibold text-[var(--sb-ink)]">
          {hardOnly ? 'Không đủ từ khó ⭐ khớp bộ lọc (cần ít nhất 2 từ khác nghĩa). Hãy đánh dấu thêm trong tab Vocabulary hoặc đổi bộ lọc.' : 'Không đủ từ khớp bộ lọc (cần ít nhất 2 từ khác nghĩa). Hãy đổi bộ lọc hoặc thêm từ trong tab Vocabulary.'}
        </p>
      )}
      <button id="match-start" type="button" disabled={!canStart} onClick={() => onStart({ ...prefs, pairType: effectivePairType })}
        className="vm-btn vm-btn-primary w-full min-h-[56px] rounded-2xl text-lg font-extrabold flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed">
        <Play size={20} aria-hidden="true" /> Bắt đầu
      </button>
    </div>
  );
}
