import { useState } from 'react';
import MatchSetup from './match/MatchSetup';
import MatchQuick from './match/MatchQuick';
import MatchFlip from './match/MatchFlip';
import MatchResult from './match/MatchResult';
import {
  PREFS_KEY, RECORDS_KEY, MIN_PAIRS, PAIR_COUNTS,
  readJson, writeJson, normalizePrefs, filterPool, hasImage, pickGameWords, retryWords,
  buildRound, computeScore, computeStars, applyRecord,
} from '../utils/matchGame';

/**
 * Ghép cặp. `words` may change at any time (updateWordLevel); a running game only uses
 * the snapshot stored in `game.round`, so level updates never reshuffle or reset it.
 */
export default function MatchGame({ words, updateWordLevel }) {
  const [prefs, setPrefsState] = useState(() => normalizePrefs(readJson(PREFS_KEY)));
  const [phase, setPhase] = useState('setup');       // 'setup' | 'play' | 'result'
  const [game, setGame] = useState(null);            // { round, cfg, runId }
  const [result, setResult] = useState(null);
  const [recent, setRecent] = useState(() => new Set());
  const [startError, setStartError] = useState('');

  function setPrefs(next) {
    setPrefsState(next);
    writeJson(PREFS_KEY, next);
  }

  function begin(cfg, roundWords) {
    const round = buildRound(roundWords, cfg.pairType);
    setRecent(new Set(roundWords.map(w => w.id)));
    setGame(g => ({ round, cfg, runId: (g?.runId ?? 0) + 1 }));
    setResult(null);
    setPhase('play');
  }

  function start(cfg = prefs) {
    let pool = filterPool(words, cfg);
    if (cfg.pairType === 'image-word') pool = pool.filter(hasImage);
    const picked = pickGameWords(pool, cfg.pairs, { recentIds: recent });
    if (picked.length < MIN_PAIRS) { setStartError('Không đủ từ khác nghĩa khớp bộ lọc để bắt đầu.'); setPhase('setup'); return; }
    setStartError('');
    begin(cfg, picked);
  }

  function finish({ state, seconds }) {
    const { round, cfg } = game;
    const pairs = round.pairs.length;
    const flip = cfg.mode === 'flip';
    const mistakes = state.mistakes ?? 0;
    const turns = state.turns ?? 0;
    const score = computeScore({ mode: cfg.mode, pairs, seconds, comboBonus: state.comboBonus });
    const stars = computeStars({ mode: cfg.mode, pairs, mistakes, turns });
    let best = null, brokeTime = false, brokeScore = false;
    if (PAIR_COUNTS.includes(pairs)) {            // retries with odd pair counts have no record slot
      const rec = applyRecord(readJson(RECORDS_KEY) || {}, cfg.mode, pairs, { seconds, score });
      writeJson(RECORDS_KEY, rec.records);
      ({ best, brokeTime, brokeScore } = rec);
    }
    const track = !flip && cfg.trackLevel;
    setResult({
      mode: cfg.mode, pairs, seconds, mistakes, turns, score, stars, maxCombo: state.maxCombo,
      trackLevel: track, best, brokeTime, brokeScore,
      entries: round.pairs.map(p => ({ word: p.word, wrong: Boolean(state.wrong?.[p.pairId]), recorded: track })),
    });
    setPhase('result');
  }

  function retryWrong() {
    const ids = new Set(result.entries.filter(e => e.wrong).map(e => e.word.id));
    const fresh = retryWords(result.entries.map(e => words.find(w => w.id === e.word.id) ?? e.word), ids);
    begin({ ...game.cfg, pairs: fresh.length }, fresh);
  }

  if (phase === 'play' && game) {
    const { round, cfg } = game;
    const common = { round, speakOnMatch: cfg.speakOnMatch, onFinish: finish, onQuit: () => setPhase('setup') };
    return cfg.mode === 'flip'
      ? <MatchFlip key={game.runId} {...common} />
      : <MatchQuick key={game.runId} {...common} trackLevel={cfg.trackLevel} onLevel={(english, ok) => updateWordLevel?.(english, ok)} />;
  }
  if (phase === 'result' && result) {
    return <MatchResult result={result} latestWords={words} onNew={() => start({ ...game.cfg, pairs: prefs.pairs })} onRetry={retryWrong} onSetup={() => setPhase('setup')} />;
  }
  return (
    <>
      <MatchSetup words={words} prefs={prefs} setPrefs={setPrefs} onStart={start} />
      {startError && <p role="alert" className="max-w-2xl mx-auto mt-3 text-sm font-bold text-[var(--sb-berry-text)]">{startError}</p>}
    </>
  );
}
