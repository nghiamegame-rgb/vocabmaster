import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Bookmark, CheckCircle2, XCircle } from 'lucide-react';
import VoiceSettings from '../VoiceSettings';
import { useListeningGame } from '../listening/useListeningGame';
import { useAutoFocusPref } from '../listening/useAutoFocusPref';
import {
  StatsBar, AutoFocusToggle, PromptCard, AnswerFeedback, AnswerGrid, SkipButton,
} from '../listening/ListeningParts';
import {
  buildWordRound, createWordPicker, filterPracticeWords, isTypedWord, practiceFilterOptions,
} from '../../utils/dictationPractice';

/** Long words get smaller text so they rarely have to break on narrow phones. */
const choiceSize = text => (text.length > 14 ? 'text-sm sm:text-xl' : text.length > 9 ? 'text-base sm:text-2xl' : 'text-xl sm:text-3xl');

/** Answer choice without a picture: just the word, large and easy to tap. */
function WordChoice({ word, state, onClick, index }) {
  return (
    <button
      type="button" id={`dictation-card-${index}`} data-state={state} aria-label={`Choose ${word.word}`}
      onClick={() => onClick(word)} disabled={state !== 'idle'}
      className={`vm-card relative overflow-hidden rounded-2xl border-2 min-h-[96px] sm:min-h-[128px] px-2 sm:px-3 py-7 flex items-center justify-center text-center min-w-0
        ${state === 'idle' ? 'vm-card-interactive cursor-pointer active:scale-95' : 'cursor-default'}
        ${state === 'disabled' ? 'opacity-50' : ''}`}
    >
      {(state === 'correct' || state === 'wrong') && (
        <span aria-hidden="true" className={`absolute inset-0 rounded-[inherit] border-2 vm-scale-in ${state === 'correct'
          ? 'border-[var(--sb-forest)] bg-[var(--sb-forest-soft)]' : 'border-[var(--sb-berry)] bg-[var(--sb-berry-soft)]'}`} />
      )}
      <span lang="en" className={`relative min-w-0 font-bold text-[var(--sb-ink)] hyphens-auto [overflow-wrap:anywhere] ${choiceSize(word.word)}`}>{word.word}</span>
      {state === 'correct' && <CheckCircle2 size={22} aria-hidden="true" className="absolute top-2 right-2 text-[var(--sb-forest-text)]" />}
      {state === 'wrong' && <XCircle size={22} aria-hidden="true" className="absolute top-2 right-2 text-[var(--sb-berry-text)]" />}
    </button>
  );
}

function FilterSwitch({ id, label, count, checked, onToggle }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="flex items-center gap-2 flex-wrap min-w-0">
        <span className="text-[var(--sb-ink)] text-xs font-semibold">{label}</span>
        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[var(--sb-ochre-soft)] text-[var(--sb-ochre-text)] border border-[var(--sb-ochre-text)]/35">{count} từ</span>
      </span>
      <button
        id={id} type="button" onClick={onToggle} aria-pressed={checked} aria-label={label}
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-200 ${checked ? 'bg-[var(--sb-ochre-text)]' : 'bg-[var(--sb-ink-soft)]'}`}
      >
        <span className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform duration-200 ${checked ? 'translate-x-4' : 'translate-x-0.5'}`} />
      </button>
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
  const [picker] = useState(() => createWordPicker());
  const [autoFocusInput, toggleAutoFocus] = useAutoFocusPref();
  const inputRef = useRef(null);

  const options = practiceFilterOptions(words);
  const pool = filterPracticeWords(words, { wrongOnly, newOnly });
  // Offered while it has something to select, and kept while switched on so it can be switched off.
  const showWrong = options.wrongCount > 0 || wrongOnly;
  const showNew = options.newCount > 0 || newOnly;

  const game = useListeningGame({
    pool,
    minPool: 1,
    resetKey: JSON.stringify([wrongOnly, newOnly]),
    holdFeedback: true,
    buildRound: (current, previousId) => buildWordRound({ pool: current, words, previousId, picker }),
    textOf: word => word.word,
    isTypedMatch: isTypedWord,
    voiceKey: 'dictword-list',
    cycleVoices: true,
    onAnswer: (word, isCorrect) => {
      picker.record(word.id, isCorrect);
      store.recordWordListen(word.id, isCorrect);
    },
    autoFocusInput,
    inputRef,
  });
  const { round, answered } = game;

  // A word on screen was removed (e.g. by sync from another device): new question.
  const liveIds = words.map(w => w.id).join('|');
  useEffect(() => {
    if (round && !answered && round.cards.some(card => !words.some(w => w.id === card.id))) game.handleNext();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveIds]);

  if (words.length === 0) {
    return (
      <p id="dictation-practice-empty" className="vm-panel rounded-2xl p-5 text-sm text-[var(--sb-ink-soft)]">
        Chưa có từ nào đã lưu. Trong Luyện nghe, khi một từ mở, bấm biểu tượng lưu <Bookmark size={14} className="inline text-[var(--sb-plum-text)]" aria-hidden="true" />.
      </p>
    );
  }

  return (
    <div>
      {/* ── Stats bar + auto-open keyboard + voice ── */}
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <StatsBar score={game.score} total={game.totalPlayed} />
        <AutoFocusToggle id="dictation-words-autofocus-toggle" enabled={autoFocusInput} onToggle={() => toggleAutoFocus(inputRef.current)} />
        <VoiceSettings multiVoice />
      </div>

      {/* ── Filters (only those the saved words can use) ── */}
      {(showWrong || showNew) && (
        <div id="dictation-practice-filters" className="vm-panel rounded-2xl p-4 sm:p-5 mb-6 space-y-3.5">
          {showWrong && <FilterSwitch id="dictation-practice-wrong" label="Chỉ từ hay nghe sai" count={options.wrongCount} checked={wrongOnly} onToggle={() => setWrongOnly(v => !v)} />}
          {showNew && <FilterSwitch id="dictation-practice-new" label="Chưa luyện" count={options.newCount} checked={newOnly} onToggle={() => setNewOnly(v => !v)} />}
        </div>
      )}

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
                onClick={() => { setWrongOnly(false); setNewOnly(false); }}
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
              </AnswerFeedback>
            </div>
          )}

          <AnswerGrid>
            {round.cards.map((word, idx) => (
              <WordChoice key={word.id} word={word} state={game.cardState(word)} onClick={game.handleCardClick} index={idx} />
            ))}
          </AnswerGrid>

          <div className="flex items-center justify-between gap-3 flex-wrap">
            <SkipButton id="dictation-practice-next" answered={answered} onClick={game.handleNext} />
            {(() => {
              const s = picker.status();
              return (
                <span id="dictation-practice-group" className="text-xs text-[var(--sb-ink-soft)]">
                  Nhóm {s.group}{s.groups > 1 ? `/${s.groups}` : ''} · xong {s.done}/{s.size} từ · {pool.length} từ tất cả
                </span>
              );
            })()}
          </div>
        </>
      )}
    </div>
  );
}
