import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Bookmark, Check, CheckCircle2, ChevronDown, Eye, EyeOff, Keyboard, Mic, RotateCcw, Star, Volume2, XCircle } from 'lucide-react';
import VoiceSettings from '../VoiceSettings';
import { useListeningGame } from '../listening/useListeningGame';
import { useAutoFocusPref } from '../listening/useAutoFocusPref';
import {
  StatsBar, AutoFocusToggle, PromptCard, AnswerFeedback, AnswerGrid, SkipButton,
} from '../listening/ListeningParts';
import { safeLocalStorage } from '../../utils/listeningPrefs';
import {
  buildWordRound, createWordPicker, filterPracticeWords, isTypedWord, maskWord,
  practiceFilterOptions, readDictationWordsMasked, wordLevel, writeDictationWordsMasked,
} from '../../utils/dictationPractice';
import {
  DEFAULT_WORD_KEYS, WORD_SHORTCUT_ACTIONS, formatComboLabel, isModifierOnlyEvent,
  matchWordShortcut, normalizeEventToCombo, readDictationWordKeys, validateWordShortcut,
  PLAIN_KEY_CHOICES, UNREADABLE_KEY_ERROR,
  writeDictationWordKeys,
} from '../../utils/dictationWordKeys';

const INPUT_ID = 'dictation-practice-input';
const KEEP_TYPING_BUTTON_IDS = new Set([
  'dictation-practice-replay',
  'dictation-practice-next',
  'dictation-practice-master',
  'dictation-practice-mask-toggle',
]);

function isKeepTypingButton(target) {
  const button = target instanceof Element ? target.closest('button') : null;
  if (!button?.id) return false;
  return KEEP_TYPING_BUTTON_IDS.has(button.id) || button.id.startsWith('dictation-card-');
}

/** Long words get smaller text so they rarely have to break on narrow phones. */
const choiceSize = text => (text.length > 14 ? 'text-sm sm:text-xl' : text.length > 9 ? 'text-base sm:text-2xl' : 'text-xl sm:text-3xl');

/** Answer choice without a picture: just the word, large and easy to tap, with a sibling star toggle. */
function WordChoice({ word, liveWord, state, onClick, onToggleHard, masked, index, starShortcut = '' }) {
  const label = masked ? maskWord(word.word) : word.word;
  const starWord = liveWord ?? word;
  const starTarget = masked ? { ...starWord, word: label } : starWord;
  return (
    <div className="relative min-w-0">
      <button
        type="button" id={`dictation-card-${index}`} data-state={state} aria-label={`Choose ${label}`}
        onClick={() => onClick(word)} disabled={state !== 'idle'}
        className={`vm-card relative w-full h-full overflow-hidden rounded-2xl border-2 min-h-[96px] sm:min-h-[128px] px-2 sm:px-3 pt-9 pb-7 flex items-center justify-center text-center min-w-0
          ${state === 'idle' ? 'vm-card-interactive cursor-pointer active:scale-95' : 'cursor-default'}
          ${state === 'disabled' ? 'opacity-50' : ''}`}
      >
        {(state === 'correct' || state === 'wrong') && (
          <span aria-hidden="true" className={`absolute inset-0 rounded-[inherit] border-2 vm-scale-in ${state === 'correct'
            ? 'border-[var(--sb-forest)] bg-[var(--sb-forest-soft)]' : 'border-[var(--sb-berry)] bg-[var(--sb-berry-soft)]'}`} />
        )}
        <span lang="en" className={`relative min-w-0 font-bold text-[var(--sb-ink)] hyphens-auto [overflow-wrap:anywhere] ${choiceSize(word.word)}`}>{label}</span>
        {state === 'correct' && <CheckCircle2 size={22} aria-hidden="true" className="absolute top-2 right-2 text-[var(--sb-forest-text)]" />}
        {state === 'wrong' && <XCircle size={22} aria-hidden="true" className="absolute top-2 right-2 text-[var(--sb-berry-text)]" />}
      </button>
      <HardStarButton
        id={`dictation-card-star-${index}`}
        word={starTarget}
        onToggle={() => onToggleHard(word.id)}
        shortcutLabel={starShortcut}
        className="absolute top-0.5 left-0.5 z-10"
      />
    </div>
  );
}

// Same labels/colours as LEVEL_FILTER_OPTIONS / LEVEL_BG in ListeningReview.jsx (copied: that file is not changed).
const LEVEL_FILTER_OPTIONS = [
  { value: null, label: 'All Levels' },
  { value: 1, label: 'L1 New' },
  { value: 2, label: 'L2 Familiar' },
  { value: 3, label: 'L3 Learning' },
  { value: 4, label: 'L4 Proficient' },
  { value: 5, label: 'L5 Mastered' },
];
const LEVEL_BG = {
  1: 'bg-[var(--sb-berry-btn)]',
  2: 'bg-[var(--sb-clay-text)]',
  3: 'bg-[var(--sb-ochre-text)]',
  4: 'bg-[var(--sb-lagoon)]',
  5: 'bg-[var(--sb-forest-btn)]',
};

export function LevelBadge({ word, id }) {
  const level = wordLevel(word);
  return <span id={id} className={`px-2 py-0.5 rounded-full font-bold text-white text-sm ${LEVEL_BG[level]}`}>L{level}</span>;
}

/** Star toggle for one saved word (≥44 px tap target). */
export function HardStarButton({ word, onToggle, id, shortcutLabel = '', className = '' }) {
  const on = word.hardMarked === true;
  const baseTitle = on ? 'Bỏ đánh dấu từ khó' : 'Đánh dấu từ khó';
  return (
    <button
      id={id} type="button" onClick={onToggle} aria-pressed={on}
      aria-label={on ? `Bỏ đánh dấu từ khó: ${word.word}` : `Đánh dấu từ khó: ${word.word}`}
      title={shortcutLabel ? `${baseTitle} (${shortcutLabel})` : baseTitle}
      className={`vm-btn inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-xl text-[var(--sb-ochre-text)] hover:bg-[var(--sb-ochre-soft)] shrink-0 ${className}`}
    >
      <Star size={18} className={on ? 'fill-[var(--sb-ochre)]' : ''} aria-hidden="true" />
    </button>
  );
}

function FilterSwitch({ id, label, count, checked, onToggle, icon = null }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="flex items-center gap-2 flex-wrap min-w-0">
        {icon}
        <span className="text-[var(--sb-ink)] text-sm font-semibold">{label}</span>
        <span className="px-2 py-0.5 rounded-full text-sm font-bold bg-[var(--sb-ochre-soft)] text-[var(--sb-ochre-text)] border border-[var(--sb-ochre-text)]/35">{count} từ</span>
      </span>
      <button
        id={id} type="button" onClick={onToggle} aria-pressed={checked} aria-label={label}
        className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-0 items-center justify-center shrink-0"
      >
        <span className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors duration-200 ${checked ? 'bg-[var(--sb-ochre-text)]' : 'bg-[var(--sb-ink-soft)]'}`}>
          <span className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform duration-200 ${checked ? 'translate-x-4' : 'translate-x-0.5'}`} />
        </span>
      </button>
    </div>
  );
}

function LevelChips({ active, counts, total, onSelect }) {
  return (
    <div>
      <p className="text-[var(--sb-ink-soft)] text-sm font-semibold uppercase tracking-wider mb-2">Level</p>
      <div className="flex items-center gap-2 flex-wrap">
        {LEVEL_FILTER_OPTIONS.map(opt => (
          <button
            key={String(opt.value)} id={`dictation-practice-level-${opt.value ?? 'all'}`} type="button"
            onClick={() => onSelect(opt.value)} aria-pressed={active === opt.value}
            className={`vm-btn flex items-center gap-1.5 px-4 py-1.5 min-h-[44px] sm:min-h-0 rounded-full text-sm font-medium border ${active === opt.value
              ? 'vm-btn-primary border-[var(--sb-ink)]'
              : 'bg-[var(--sb-paper-card)] text-[var(--sb-ink)] hover:bg-[var(--sb-paper-deep)] border-[var(--sb-ink-border)]'}`}
          >
            <span>{opt.label}</span>
            <span className="ml-0.5 text-sm">({opt.value === null ? total : counts[opt.value]})</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Dictation → "Từ đã lưu" → "Luyện nghe": the Listening Review layout with the saved
 * Dictation words as text cards. Answers only change the word's listen counters
 * (store.recordWordListen, saved and synced like every other Dictation change).
 */
export default function DictationWordPractice({ store }) {
  const words = store.words;
  const [wrongOnly, setWrongOnly] = useState(false);
  const [newOnly, setNewOnly] = useState(false);
  const [level, setLevel] = useState(null);
  const [hardOnly, setHardOnly] = useState(false);
  const [picker] = useState(() => createWordPicker());
  const [wordsMasked, setWordsMasked] = useState(() => readDictationWordsMasked(safeLocalStorage()));
  const [showReminder, setShowReminder] = useState(true);
  const [shortcuts, setShortcuts] = useState(() => readDictationWordKeys(safeLocalStorage()));
  const [capturingId, setCapturingId] = useState(null);
  const [shortcutError, setShortcutError] = useState('');
  const [autoFocusInput, toggleAutoFocus] = useAutoFocusPref();
  const inputRef = useRef(null);
  const shortcutStateRef = useRef(null);

  function toggleWordsMasked() {
    setWordsMasked(prev => {
      const next = !prev;
      writeDictationWordsMasked(safeLocalStorage(), next);
      return next;
    });
  }

  const options = practiceFilterOptions(words);
  const pool = filterPracticeWords(words, { wrongOnly, newOnly, level, hardOnly });
  // Offered while it has something to select, and kept while switched on so it can be switched off.
  const showWrong = options.wrongCount > 0 || wrongOnly;
  const showNew = options.newCount > 0 || newOnly;

  const game = useListeningGame({
    pool,
    minPool: 1,
    resetKey: JSON.stringify([wrongOnly, newOnly, level, hardOnly]),
    holdFeedback: true,
    holdRound: true,
    buildRound: (current, previousId) => buildWordRound({ pool: current, words, previousId, picker }),
    textOf: word => word.word,
    isTypedMatch: isTypedWord,
    voiceKey: 'dictword-list',
    cycleVoices: true,
    onAnswer: (word, isCorrect) => {
      picker.record(word.id, isCorrect);
      store.recordWordListen(word.id, isCorrect, { level: true });
    },
    autoFocusInput,
    inputRef,
  });
  const { round, answered } = game;
  // The round keeps the word as it was asked; level/star shown after answering are the stored ones.
  const answeredWord = round && (words.find(w => w.id === round.correct.id) || round.correct);

  // A word on screen was removed (e.g. by sync from another device): new question.
  const liveIds = words.map(w => w.id).join('|');
  useEffect(() => {
    if (round && !answered && round.cards.some(card => !words.some(w => w.id === card.id))) game.handleNext();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveIds]);

  function resetShortcuts() {
    const defaults = { ...DEFAULT_WORD_KEYS };
    setShortcuts(defaults);
    writeDictationWordKeys(safeLocalStorage(), defaults);
    setCapturingId(null);
    setShortcutError('');
  }

  /** Validates and saves a key for an action; on refusal the error shows and the change mode stays open. */
  function assignShortcut(actionId, combo) {
    const check = validateWordShortcut(combo, actionId, shortcuts);
    if (!check.ok) { setShortcutError(check.error); return; }
    const next = { ...shortcuts, [actionId]: check.combo };
    setShortcuts(next);
    writeDictationWordKeys(safeLocalStorage(), next);
    setCapturingId(null);
    setShortcutError('');
  }

  useEffect(() => {
    shortcutStateRef.current = {
      hasWords: words.length > 0,
      shortcuts,
      capturingId,
      assign: assignShortcut,
      actions: {
        replay: () => { if (round && !answered) game.handleReplay(); },
        star0: () => { const card = round?.cards?.[0]; if (card) store.toggleWordHard(card.id); },
        star1: () => { const card = round?.cards?.[1]; if (card) store.toggleWordHard(card.id); },
        star2: () => { const card = round?.cards?.[2]; if (card) store.toggleWordHard(card.id); },
        star3: () => { const card = round?.cards?.[3]; if (card) store.toggleWordHard(card.id); },
        toggleMask: () => { if (round) toggleWordsMasked(); },
        master: () => { if (round) { picker.master(round.correct.id); game.handleNext(); } },
        next: () => { if (round) game.handleNext(); },
      },
    };
  });

  useEffect(() => {
    const onKeyDown = event => {
      const state = shortcutStateRef.current;
      if (!state?.hasWords) return;

      if (state.capturingId) {
        if (isModifierOnlyEvent(event)) return;
        // Keyboard users can still Tab to the key buttons below and press them.
        if (event.key === 'Tab') return;
        if ((event.key === 'Enter' || event.key === ' ') && event.target?.closest?.('[data-shortcut-choice]')) return;
        event.preventDefault();
        event.stopPropagation();
        const combo = normalizeEventToCombo(event);
        if (event.key === 'Escape' || combo === 'Escape') {
          setCapturingId(null);
          setShortcutError('');
          return;
        }
        if (!combo && (event.key === 'Process' || event.isComposing)) {
          setShortcutError(UNREADABLE_KEY_ERROR);
          return;
        }
        state.assign(state.capturingId, combo);
        return;
      }

      if (event.isComposing || event.repeat || event.metaKey) return;
      const target = event.target;
      const hasCtrlOrAlt = Boolean(event.ctrlKey || event.altKey);
      if (hasCtrlOrAlt) {
        const tag = target?.tagName;
        const otherField = (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) && target.id !== INPUT_ID;
        if (otherField) return;
      } else {
        const active = document.activeElement;
        const activeOk = !active
          || active === document.body
          || active === document.documentElement
          || active.id === INPUT_ID;
        const targetOk = !target
          || target === window
          || target === document
          || target === document.body
          || target === document.documentElement
          || target.id === INPUT_ID;
        if (!activeOk || !targetOk) return;
      }

      const actionId = matchWordShortcut(event, state.shortcuts);
      if (!actionId) return;
      event.preventDefault();
      state.actions[actionId]?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  if (words.length === 0) {
    return (
      <p id="dictation-practice-empty" className="vm-panel rounded-2xl p-5 text-sm text-[var(--sb-ink-soft)]">
        Chưa có từ nào đã lưu. Trong Luyện nghe, khi một từ mở, bấm biểu tượng lưu <Bookmark size={14} className="inline text-[var(--sb-plum-text)]" aria-hidden="true" />.
      </p>
    );
  }

  function keepTypingOnMouseDown(event) {
    if (document.activeElement?.id !== INPUT_ID) return;
    if (isKeepTypingButton(event.target)) event.preventDefault();
  }

  return (
    <div onMouseDownCapture={keepTypingOnMouseDown}>
      {showReminder && (
        <div
          id="dictation-practice-reminder"
          role="note"
          className="mb-4 flex items-center justify-between gap-3 flex-wrap bg-[var(--sb-ochre-soft)] border-2 border-[var(--sb-ink)] rounded-2xl px-4 py-3 shadow-[var(--sb-shadow-sm)]"
        >
          <p className="flex items-center gap-2 text-sm font-bold text-[var(--sb-ink)] min-w-0">
            <span className="inline-flex items-center gap-1 text-[var(--sb-ochre-text)] shrink-0" aria-hidden="true">
              <Volume2 size={17} />
              <Mic size={16} />
            </span>
            <span className="min-w-0">Nhớ làm: ① Nghe{'\u00A0 '}② Gõ từ{'\u00A0 '}③ Đọc to theo 1–2 lần</span>
          </p>
          <button
            id="dictation-practice-reminder-dismiss"
            type="button"
            onClick={() => setShowReminder(false)}
            className="vm-btn px-3.5 py-1.5 min-h-[44px] sm:min-h-0 rounded-xl text-xs font-bold bg-[var(--sb-paper-card)] border-2 border-[var(--sb-ink)] text-[var(--sb-ink)] hover:bg-[var(--sb-paper-deep)] shrink-0"
          >
            Đã nhớ
          </button>
        </div>
      )}

      {/* ── Stats bar + auto-open keyboard + voice ── */}
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <StatsBar score={game.score} total={game.totalPlayed} />
        <AutoFocusToggle id="dictation-words-autofocus-toggle" enabled={autoFocusInput} onToggle={() => toggleAutoFocus(inputRef.current)} />
        <VoiceSettings multiVoice />
      </div>

      {/* ── Filters: level and star always; the others only when the saved words can use them ── */}
      <div id="dictation-practice-filters" className="vm-panel rounded-2xl p-4 sm:p-5 mb-6 space-y-3.5">
          <LevelChips active={level} counts={options.levelCounts} total={words.length} onSelect={setLevel} />
          <FilterSwitch
            id="dictation-practice-hard" label="Chỉ từ khó ⭐" count={options.hardCount} checked={hardOnly} onToggle={() => setHardOnly(v => !v)}
            icon={<Star size={16} aria-hidden="true" className={hardOnly ? 'fill-[var(--sb-ochre)] text-[var(--sb-ochre-text)]' : 'text-[var(--sb-ochre-text)]'} />}
          />
          {showWrong && <FilterSwitch id="dictation-practice-wrong" label="Chỉ từ hay nghe sai" count={options.wrongCount} checked={wrongOnly} onToggle={() => setWrongOnly(v => !v)} />}
          {showNew && <FilterSwitch id="dictation-practice-new" label="Chưa luyện" count={options.newCount} checked={newOnly} onToggle={() => setNewOnly(v => !v)} />}
      </div>

      {!round ? (
        game.hasEnough ? (
          <div className="flex items-center justify-center py-20 text-[var(--sb-ink-soft)]">
            <div className="animate-spin mr-3 w-5 h-5 border-2 border-[var(--sb-ink-border)] border-t-[var(--sb-terracotta-strong)] rounded-full" />
            Loading…
          </div>
        ) : (
          <div id="dictation-practice-nomatch" className="flex items-start gap-3 bg-[var(--sb-ochre-soft)] border-2 border-[var(--sb-ink)] rounded-2xl p-5 animate-fade-in">
            <AlertCircle size={20} className="text-[var(--sb-ochre-text)] shrink-0 mt-0.5" />
            <div className="space-y-2">
              <p className="text-[var(--sb-ochre-text)] font-semibold text-sm">Không còn từ nào khớp bộ lọc.</p>
              <button
                id="dictation-practice-clear" type="button"
                onClick={() => { setWrongOnly(false); setNewOnly(false); setLevel(null); setHardOnly(false); }}
                className="vm-btn px-3 py-1.5 rounded-xl text-xs font-semibold bg-[var(--sb-paper-card)] border-2 border-[var(--sb-ink)] text-[var(--sb-ink)] hover:bg-[var(--sb-paper-deep)]"
              >Bỏ bộ lọc</button>
            </div>
          </div>
        )
      ) : (
        <>
          <PromptCard
            label="Which word do you hear…"
            hint={round.correct.word}
            isPlaying={game.isPlaying}
            listenCount={game.listenCount}
            answered={answered}
            replayId="dictation-practice-replay"
            onReplay={game.handleReplay}
            replayTitle={`Nghe lại (${formatComboLabel(shortcuts.replay)})`}
            voiceStatus={game.voiceStatus}
            inputId="dictation-practice-input"
            inputRef={inputRef}
            value={game.typingInput}
            onChange={game.handleTypingChange}
          />

          {answered && (
            <div id="dictation-practice-feedback" role="status">
              <AnswerFeedback isCorrect={game.isCorrectAnswer}>
                {game.isCorrectAnswer
                  ? <>Excellent! You heard <span className="underline underline-offset-2 ml-1">{round.correct.word}</span></>
                  : <>Wrong. The answer was <span className="font-bold ml-1">{round.correct.word}</span></>}
                {/* Level/star only after answering, next to the revealed word. */}
                <span className="ml-auto flex items-center gap-1">
                  <LevelBadge id="dictation-practice-level-badge" word={answeredWord} />
                  <HardStarButton id="dictation-practice-star" word={answeredWord} onToggle={() => store.toggleWordHard(answeredWord.id)} />
                </span>
              </AnswerFeedback>
            </div>
          )}

          <AnswerGrid>
            {round.cards.map((word, idx) => (
              <WordChoice
                key={word.id} word={word} liveWord={words.find(w => w.id === word.id) ?? word}
                state={game.cardState(word)} onClick={game.handleCardClick}
                onToggleHard={store.toggleWordHard} masked={wordsMasked && !answered} index={idx}
                starShortcut={formatComboLabel(shortcuts[`star${idx}`])}
              />
            ))}
          </AnswerGrid>

          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              <SkipButton
                id="dictation-practice-next"
                answered={answered}
                onClick={game.handleNext}
                title={`${answered ? 'Từ kế tiếp' : 'Bỏ qua'} (${formatComboLabel(shortcuts.next)})`}
              />
              <button
                id="dictation-practice-master"
                type="button"
                onClick={() => { picker.master(round.correct.id); game.handleNext(); }}
                title={`Đã thuộc từ này: trong nhóm hiện tại chỉ xuất hiện 1 lần (${formatComboLabel(shortcuts.master)})`}
                className="vm-btn inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl text-sm font-semibold bg-[var(--sb-forest-soft)] hover:bg-[var(--sb-paper-deep)] border-2 border-[var(--sb-forest)] text-[var(--sb-forest-text)]"
              >
                <Check size={16} aria-hidden="true" />
                <span>Đã thuộc</span>
              </button>
              <button
                id="dictation-practice-mask-toggle"
                type="button"
                onClick={toggleWordsMasked}
                aria-pressed={wordsMasked}
                title={`${wordsMasked ? 'Hiện đủ chữ trên các khung đáp án' : 'Ẩn chữ giữa trên các khung đáp án'} (${formatComboLabel(shortcuts.toggleMask)})`}
                className={`vm-btn inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl text-sm font-semibold border ${
                  wordsMasked
                    ? 'bg-[var(--sb-terracotta-soft)] border-[var(--sb-ink)] text-[var(--sb-terracotta-text)] hover:bg-[var(--sb-ochre-soft)]'
                    : 'bg-[var(--sb-paper-card)] border-[var(--sb-ink-border)] text-[var(--sb-ink)] hover:bg-[var(--sb-paper-deep)]'
                }`}
              >
                {wordsMasked ? <Eye size={15} aria-hidden="true" /> : <EyeOff size={15} aria-hidden="true" />}
                <span>{wordsMasked ? 'Hiện chữ' : 'Ẩn chữ'}</span>
              </button>
            </div>
            {(() => {
              const s = picker.status();
              return (
                <span id="dictation-practice-group" className="text-xs font-semibold text-[var(--sb-ink-soft)]">
                  Nhóm {s.group}{s.groups > 1 ? `/${s.groups}` : ''} · xong {s.done}/{s.size} từ · {pool.length} từ tất cả
                </span>
              );
            })()}
          </div>
        </>
      )}

      {/* ── Customizable keyboard shortcuts (collapsed by default) ── */}
      <details
        id="dictation-word-shortcuts"
        onToggle={e => {
          if (!e.currentTarget.open && capturingId) {
            setCapturingId(null);
            setShortcutError('');
          }
        }}
        className="group vm-panel rounded-2xl mt-6 p-4 min-w-0"
      >
        <summary
          id="dictation-word-shortcuts-summary"
          className="cursor-pointer select-none flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--sb-terracotta-text)] list-none [&::-webkit-details-marker]:hidden"
        >
          <Keyboard size={15} aria-hidden="true" className="shrink-0" />
          <span>Phím tắt</span>
          <ChevronDown size={15} aria-hidden="true" className="ml-auto shrink-0 transition-transform duration-150 group-open:rotate-180" />
        </summary>
        <ul className="mt-3 divide-y divide-[var(--sb-ink-faint)]">
          {WORD_SHORTCUT_ACTIONS.map(action => {
            const isCapturing = capturingId === action.id;
            return (
              <li
                key={action.id}
                id={`dictation-shortcut-row-${action.id}`}
                className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2 flex-wrap min-w-0"
              >
                <span className="text-sm font-semibold text-[var(--sb-ink)] min-w-0">{action.label}</span>
                <div className="flex items-center gap-2 ml-auto shrink-0 max-w-full flex-wrap justify-end">
                  {!isCapturing && (
                    <kbd
                      id={`dictation-shortcut-kbd-${action.id}`}
                      className="px-2 py-1 rounded-lg bg-[var(--sb-paper-deep)] border border-[var(--sb-ink-border)] text-[var(--sb-ink)] text-xs font-bold whitespace-nowrap"
                    >
                      {formatComboLabel(shortcuts[action.id])}
                    </kbd>
                  )}
                  <button
                    id={`dictation-shortcut-edit-${action.id}`}
                    type="button"
                    onClick={() => {
                      if (isCapturing) {
                        setCapturingId(null);
                        setShortcutError('');
                      } else {
                        setCapturingId(action.id);
                        setShortcutError('');
                      }
                    }}
                    className="vm-btn px-3 py-1.5 min-h-[44px] sm:min-h-[34px] rounded-xl text-xs font-semibold bg-[var(--sb-paper-card)] hover:bg-[var(--sb-paper-deep)] border border-[var(--sb-ink-border)] text-[var(--sb-ink)] shrink-0"
                  >
                    {isCapturing ? 'Hủy' : 'Đổi'}
                  </button>
                </div>
                {isCapturing && (
                  <div className="basis-full min-w-0 space-y-2 pt-1">
                    <p id={`dictation-shortcut-prompt-${action.id}`} className="text-sm font-semibold text-[var(--sb-terracotta-text)]">
                      Nhấn MỘT phím (số, mũi tên, Enter, / ; [ ] \ = `) — không cần Ctrl/Alt. Esc để hủy.
                    </p>
                    {shortcutError && (
                      <p
                        id="dictation-shortcut-error" role="alert"
                        className="px-3 py-2 rounded-xl bg-[var(--sb-berry-soft)] border border-[var(--sb-berry)] text-sm font-semibold text-[var(--sb-berry-text)]"
                      >
                        {shortcutError}
                      </p>
                    )}
                    <div id={`dictation-shortcut-choices-${action.id}`} role="group" aria-label={`Chọn phím cho "${action.label}"`} className="flex flex-wrap gap-1.5">
                      {PLAIN_KEY_CHOICES.map(key => {
                        const check = validateWordShortcut(key, action.id, shortcuts);
                        const owner = check.reason === 'duplicate' ? WORD_SHORTCUT_ACTIONS.find(a => a.id === check.conflictWith)?.label : '';
                        const label = formatComboLabel(key);
                        return (
                          <button
                            key={key} type="button" data-shortcut-choice={key} disabled={!check.ok}
                            onClick={() => assignShortcut(action.id, key)}
                            aria-label={owner ? `Phím ${label}, đang dùng cho ${owner}` : `Gán phím ${label}`}
                            title={owner ? `Đang dùng cho ${owner}` : `Gán phím ${label}`}
                            className="vm-btn inline-flex flex-col items-center justify-center min-h-[44px] min-w-[44px] px-2 py-1 rounded-xl border border-[var(--sb-ink-border)] bg-[var(--sb-paper-card)] hover:bg-[var(--sb-paper-deep)] text-[var(--sb-ink)] text-sm font-bold disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <span>{label}</span>
                            {owner && <span className="text-[11px] font-semibold text-[var(--sb-ink-soft)] leading-tight">đang dùng cho {owner}</span>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <div className="mt-3 pt-3 border-t border-[var(--sb-ink-faint)] flex items-center justify-between gap-2 flex-wrap">
          <p className="text-xs text-[var(--sb-ink-soft)]">Lưu trên máy này. Phím đơn chạy khi con trỏ ở ô gõ hoặc không ở nút nào; phím chữ không dùng được vì sẽ gõ vào ô.</p>
          <button
            id="dictation-shortcuts-reset"
            type="button"
            onClick={resetShortcuts}
            className="vm-btn inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[44px] sm:min-h-[34px] rounded-xl text-xs font-semibold bg-[var(--sb-paper-card)] hover:bg-[var(--sb-paper-deep)] border border-[var(--sb-ink-border)] text-[var(--sb-ink)] shrink-0"
          >
            <RotateCcw size={13} aria-hidden="true" />
            <span>Khôi phục mặc định</span>
          </button>
        </div>
      </details>
    </div>
  );
}
