import { useState } from 'react';
import { Settings, Volume2, Shuffle, Play } from 'lucide-react';
import { useVoices } from '../hooks/useVoices';
import { loadVoiceSettings, previewSpecificVoice, previewVoice, saveVoiceSettings } from '../utils/voiceSpeech';
import { normalizeVoicePrefs } from '../utils/voicePrefs';
import {
  examVoicePool, findSavedVoice, pickDefaultVoice, reorderVoiceSelection,
  resolveSelectedVoices, toggleVoiceSelection, toVoiceRef, voiceKey, voiceLabel, voiceLabels,
  VOICE_RATE_MAX, VOICE_RATE_MIN,
} from '../utils/voiceSelection';

/**
 * Compact "Giọng đọc" button + inline panel, shared by Dictation, Listening and Grammar.
 * Render it inside a flex-wrap row: the panel takes its own full-width line.
 * Pass `multiVoice` on Dictation screens to enable multi-voice checkboxes + priority order.
 */
export default function VoiceSettings({ multiVoice = false }) {
  const [open, setOpen] = useState(false);
  const [settings, setSettings] = useState(loadVoiceSettings);
  const [saveFailed, setSaveFailed] = useState(false);
  const { voices, english, status, googleFallback } = useVoices();

  function update(patch) {
    const next = normalizeVoicePrefs({ ...settings, ...patch });
    setSaveFailed(!saveVoiceSettings(next));
    setSettings(next);
  }

  const saved = findSavedVoice(voices, settings);
  // The option value is only a position in this list; what is saved is voiceURI + name.
  const selectedIndex = saved ? english.findIndex(v => voiceKey(v) === voiceKey(saved)) : -1;
  const labels = voiceLabels(english);
  const labelByKey = new Map(english.map((v, i) => [voiceKey(v), labels[i]]));
  const defaultVoice = pickDefaultVoice(voices);
  const examCount = examVoicePool(voices).length;

  // Multi-voice state (Dictation): active voices on this device in priority order (1..N).
  const activeVoices = multiVoice && status === 'ready' ? resolveSelectedVoices(voices, settings) : [];
  const rankByKey = new Map(activeVoices.map((v, i) => [voiceKey(v), i + 1]));

  function chooseVoice(value) {
    const voice = value === '' ? null : english[Number(value)];
    const ref = voice ? toVoiceRef(voice) : null;
    update({ voiceURI: ref?.voiceURI || '', name: ref?.name || '', voices: ref ? [ref] : [] });
  }

  function handleToggleVoice(voice) {
    const nextVoices = toggleVoiceSelection(settings.voices, voice, voices);
    update({ voices: nextVoices });
  }

  function handlePriorityChange(voice, nextRank) {
    const nextVoices = reorderVoiceSelection(settings.voices, voice, nextRank, voices);
    update({ voices: nextVoices });
  }

  const toggleLabel = settings.examMode
    ? 'Giọng đọc · Chế độ thi'
    : (multiVoice && activeVoices.length > 1 ? `Giọng đọc (${activeVoices.length} giọng)` : 'Giọng đọc');

  return (
    <>
      <button
        id="voice-settings-toggle" type="button" onClick={() => setOpen(v => !v)}
        aria-expanded={open} aria-controls="voice-settings-panel"
        title="Chọn giọng đọc, tốc độ và Chế độ thi"
        className={`vm-btn flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border max-w-full ${open || settings.examMode || (multiVoice && activeVoices.length > 1)
          ? 'bg-[var(--sb-terracotta-soft)] border-[var(--sb-ink)] text-[var(--sb-terracotta-text)] hover:bg-[var(--sb-ochre-soft)]'
          : 'bg-[var(--sb-paper-card)] border-[var(--sb-ink-border)] text-[var(--sb-ink)] hover:bg-[var(--sb-paper-deep)]'}`}
      >
        <Settings size={14} className="shrink-0" />
        <span>{toggleLabel}</span>
      </button>

      {settings.examMode && googleFallback && (
        <p id="voice-fallback-note" role="status" className="order-last basis-full text-xs font-semibold text-[var(--sb-ochre-text)]">
          Đang dùng giọng Google dự phòng (chỉ có 1 giọng) nên Chế độ thi không đổi giọng.
        </p>
      )}

      {open && (
        <section id="voice-settings-panel" aria-label="Cài đặt giọng đọc" className="vm-panel vm-feedback-in order-last basis-full w-full min-w-0 rounded-2xl p-4 space-y-3 text-left">
          {multiVoice ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--sb-ink-soft)]">
                  Giọng{status === 'ready' ? ` (${activeVoices.length} đã chọn)` : ''}
                </span>
                <button
                  id="voice-preview" type="button" onClick={previewVoice}
                  title="Nghe thử câu mẫu bằng giọng ưu tiên 1"
                  className="vm-btn vm-btn-primary flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold shrink-0"
                >
                  <Volume2 size={15} /> Nghe thử
                </button>
              </div>

              {status === 'ready' && activeVoices.length > 1 && (
                <p id="voice-order-summary" className="text-[11px] leading-relaxed text-[var(--sb-ink-soft)] bg-[var(--sb-paper-card)] border border-[var(--sb-ink-border)] rounded-xl px-3 py-1.5">
                  <span className="font-semibold text-[var(--sb-ink)]">Thứ tự xoay vòng: </span>
                  {activeVoices.map((v, idx) => `${idx + 1}. ${labelByKey.get(voiceKey(v)) || voiceLabel(v)}`).join(' → ')}
                </p>
              )}

              {status === 'ready' ? (
                <ul id="voice-checklist" aria-label="Danh sách giọng đọc" className="max-h-60 overflow-y-auto space-y-1.5 pr-0.5">
                  {english.map((voice, i) => {
                    const key = voiceKey(voice);
                    const label = labels[i];
                    const rank = rankByKey.get(key) || 0;
                    const checked = rank > 0;
                    const isLastChecked = checked && activeVoices.length <= 1;
                    return (
                      <li
                        key={key}
                        data-voice-row=""
                        data-voice-name={voice.name}
                        data-checked={checked ? 'true' : 'false'}
                        className={`flex items-center gap-2 px-2.5 py-2 rounded-xl border min-h-[44px] transition-colors ${checked
                          ? 'bg-[var(--sb-terracotta-soft)]/70 border-[var(--sb-ink)]'
                          : 'bg-[var(--sb-paper-card)] border-[var(--sb-ink-border)] hover:bg-[var(--sb-paper-deep)]/60'}`}
                      >
                        <label className="flex items-center gap-2.5 flex-1 min-w-0 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={isLastChecked}
                            onChange={() => handleToggleVoice(voice)}
                            title={isLastChecked ? 'Cần giữ ít nhất 1 giọng' : undefined}
                            className="w-4 h-4 shrink-0 accent-[var(--sb-terracotta-strong)] cursor-pointer disabled:cursor-not-allowed"
                          />
                          <span className="text-sm text-[var(--sb-ink)] font-medium leading-snug break-words min-w-0">{label}</span>
                        </label>

                        {checked && (
                          <select
                            aria-label={`Thứ tự ưu tiên của ${label}`}
                            data-voice-priority=""
                            value={String(rank)}
                            disabled={activeVoices.length <= 1}
                            onChange={e => handlePriorityChange(voice, Number(e.target.value))}
                            title="Thứ tự ưu tiên"
                            className="vm-input w-12 sm:w-14 h-9 rounded-lg px-1 text-center text-sm font-bold tabular-nums shrink-0 disabled:opacity-70"
                          >
                            {activeVoices.map((_, idx) => (
                              <option key={idx + 1} value={String(idx + 1)}>{idx + 1}</option>
                            ))}
                          </select>
                        )}

                        <button
                          type="button"
                          data-voice-preview=""
                          onClick={() => previewSpecificVoice(voice)}
                          aria-label={`Nghe thử ${label}`}
                          title={`Nghe thử ${label}`}
                          className="vm-btn w-9 h-9 rounded-lg flex items-center justify-center shrink-0 bg-[var(--sb-paper-card)] hover:bg-[var(--sb-paper-deep)] border border-[var(--sb-ink-border)] text-[var(--sb-terracotta-text)]"
                        >
                          <Play size={14} className="ml-0.5 fill-current" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div id="voice-checklist-empty" className="rounded-xl border border-[var(--sb-ink-border)] bg-[var(--sb-paper-card)] px-3 py-2.5 text-xs text-[var(--sb-ink-soft)]">
                  {status === 'loading' ? 'Đang tải danh sách giọng…' : 'Không có giọng tiếng Anh trên thiết bị này.'}
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-end gap-2">
              <label className="flex-1 min-w-0 block">
                <span className="block text-xs font-semibold uppercase tracking-wider text-[var(--sb-ink-soft)] mb-1">Giọng</span>
                <select
                  id="voice-select" value={selectedIndex === -1 ? '' : String(selectedIndex)}
                  onChange={e => chooseVoice(e.target.value)} disabled={status !== 'ready'}
                  className="w-full vm-input rounded-xl px-3 py-2 text-base sm:text-sm disabled:opacity-50"
                >
                  <option value="">{defaultVoice ? `Mặc định – ${voiceLabel(defaultVoice)}` : 'Mặc định'}</option>
                  {english.map((voice, i) => <option key={voiceKey(voice)} value={String(i)}>{labels[i]}</option>)}
                </select>
              </label>
              <button id="voice-preview" type="button" onClick={previewVoice} className="vm-btn vm-btn-primary flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold shrink-0">
                <Volume2 size={15} /> Nghe thử
              </button>
            </div>
          )}

          <label className="block">
            <span className="flex items-center justify-between text-xs font-semibold text-[var(--sb-ink)] mb-1">
              <span>Tốc độ đọc</span>
              <span id="voice-rate-value" className="tabular-nums text-[var(--sb-terracotta-text)] font-bold">{settings.rate.toFixed(2)}×</span>
            </span>
            <input
              id="voice-rate" type="range" min={VOICE_RATE_MIN} max={VOICE_RATE_MAX} step="0.05"
              value={settings.rate} onChange={e => update({ rate: Number(e.target.value) })}
              className="w-full accent-[var(--sb-terracotta-strong)]"
            />
          </label>

          <div className="flex items-center justify-between gap-3">
            <span id="voice-exam-label" className="flex items-center gap-2 text-xs font-semibold text-[var(--sb-ink)] min-w-0">
              <Shuffle size={14} className="text-[var(--sb-terracotta-text)] shrink-0" /> Chế độ thi (giọng ngẫu nhiên)
            </span>
            <button
              id="voice-exam-toggle" type="button" role="switch" aria-checked={settings.examMode} aria-labelledby="voice-exam-label"
              onClick={() => update({ examMode: !settings.examMode })}
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-200 ${settings.examMode ? 'bg-[var(--sb-terracotta-strong)]' : 'bg-[var(--sb-ink-soft)]'}`}
            >
              <span className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform duration-200 ${settings.examMode ? 'translate-x-4' : 'translate-x-0.5'}`} />
            </button>
          </div>

          <div id="voice-settings-notes" className="text-[11px] leading-relaxed text-[var(--sb-ink-soft)] space-y-1">
            {status === 'loading' && <p role="status">Đang tải danh sách giọng…</p>}
            {status === 'unavailable' && <p role="status" className="font-semibold text-[var(--sb-ochre-text)]">Thiết bị này không có giọng đọc tiếng Anh, web đang dùng giọng Google dự phòng (chỉ 1 giọng) nên không chọn được giọng.</p>}
            {status === 'ready' && settings.examMode && (
              <p>{examCount === 1
                ? 'Máy chỉ có 1 giọng tiếng Anh nên Chế độ thi dùng giọng này.'
                : `Mỗi câu mới dùng một giọng ngẫu nhiên trong ${examCount} giọng; nghe lại thì giữ giọng. Giọng chọn ở trên chỉ dùng khi tắt Chế độ thi.`}</p>
            )}
            {status === 'ready' && multiVoice && !settings.examMode && activeVoices.length > 1 && (
              <p>Bấm Nghe lại sẽ tự chuyển sang giọng kế tiếp theo thứ tự 1 → 2 → …; sang câu/từ mới sẽ bắt đầu lại từ giọng 1.</p>
            )}
            {saveFailed && <p role="status" className="font-semibold text-[var(--sb-ochre-text)]">Không lưu được cài đặt trên thiết bị này; chỉ dùng tới khi tải lại trang.</p>}
            <p>{multiVoice ? 'Xoay vòng nhiều giọng áp dụng trong Dictation và Listening. Chỉ lưu trên thiết bị này.' : 'Áp dụng cho Dictation và Listening. Chỉ lưu trên thiết bị này.'}</p>
          </div>
        </section>
      )}
    </>
  );
}
