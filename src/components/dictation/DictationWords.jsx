import { useMemo, useState } from 'react';
import { Search, Volume2, Trash2, BookmarkCheck, Headphones, List, FileJson, Plus } from 'lucide-react';
import { speakWithSettings } from '../../utils/voiceSpeech';
import { parseWordImport } from '../../utils/dictationWordImport';
import { normalizeWord } from '../../utils/dictationCheck';
import VoiceSettings from '../VoiceSettings';
import DictationWordPractice, { HardStarButton, LevelBadge } from './DictationWordPractice';

const VIEWS = [
  { id: 'listen', label: 'Luyện nghe', Icon: Headphones },
  { id: 'list', label: 'Danh sách', Icon: List },
];

/** "Từ đã lưu": listening practice (default) or the searchable word grid. */
export default function DictationWords({ store }) {
  const [view, setView] = useState('listen');

  return (
    <div className={view === 'listen' ? 'max-w-2xl mx-auto space-y-5' : 'space-y-4'}>
      <div className="flex flex-wrap items-center gap-3">
        <div role="tablist" aria-label="Cách xem từ đã lưu" className="flex items-center gap-1 bg-[var(--sb-paper-deep)] border border-[var(--sb-ink-border)] rounded-xl p-1 w-fit max-w-full flex-wrap">
          {VIEWS.map(({ id, label, Icon }) => (
            <button
              key={id} id={`dictation-words-view-${id}`} role="tab" type="button" aria-selected={view === id} onClick={() => setView(id)}
              className={`vm-btn flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold ${view === id ? 'bg-[var(--sb-paper-card)] text-[var(--sb-ink)] border border-[var(--sb-ink)] shadow-sm' : 'text-[var(--sb-ink-soft)] hover:text-[var(--sb-ink)] hover:bg-[var(--sb-paper-card)]/60'}`}
            >
              <Icon size={14} /> {label}
            </button>
          ))}
        </div>
        {/* In practice the voice button sits in the stats row, like Listening Review. */}
        {view === 'list' && <VoiceSettings multiVoice />}
      </div>
      {view === 'listen' ? <DictationWordPractice store={store} /> : <DictationWordList store={store} />}
    </div>
  );
}

function DictationWordList({ store }) {
  const [query, setQuery] = useState('');
  const words = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = [...store.words].sort((a, b) => b.savedAt - a.savedAt);
    return q ? list.filter(w => w.word.toLowerCase().includes(q)) : list;
  }, [store.words, query]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[12rem] max-w-md">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--sb-ink-soft)] pointer-events-none" />
          <input
            id="dictation-word-search" type="search" value={query} onChange={e => setQuery(e.target.value)}
            placeholder="Tìm từ…" aria-label="Tìm từ đã lưu"
            className="w-full vm-input rounded-xl pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <span className="text-xs text-[var(--sb-ink-soft)]">{store.words.length} từ đã lưu</span>
      </div>

      <WordImport store={store} />

      {store.words.length === 0 ? (
        <p className="vm-panel rounded-2xl p-5 text-sm text-[var(--sb-ink-soft)]">
          Chưa có từ nào. Trong “Luyện nghe”, khi một từ đã mở, bấm biểu tượng <BookmarkCheck size={14} className="inline text-[var(--sb-plum-text)]" /> để lưu.
        </p>
      ) : words.length === 0 ? (
        <p className="text-sm text-[var(--sb-ink-soft)]">Không có từ khớp “{query}”.</p>
      ) : (
        <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3" aria-label="Từ đã lưu">
          {words.map(w => (
            <li key={w.id} id={`dictation-word-${w.id}`} className="vm-card vm-card-interactive rounded-2xl p-4 flex flex-col justify-between gap-3 min-w-0">
              <p lang="en" className="text-[var(--sb-ink)] font-bold text-base sm:text-lg leading-snug break-words">{w.word}</p>
              <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-[var(--sb-ink-border)]">
                <span className="mr-auto"><LevelBadge word={w} /></span>
                <HardStarButton word={w} onToggle={() => store.toggleWordHard(w.id)} />
                <button type="button" onClick={() => speakWithSettings(w.word, { itemKey: `word:${w.id}`, cycleVoices: true })} aria-label={`Nghe từ ${w.word}`} className="vm-btn p-2 rounded-xl text-[var(--sb-terracotta-text)] hover:text-[var(--sb-terracotta-hover)] hover:bg-[var(--sb-paper-deep)] shrink-0">
                  <Volume2 size={16} />
                </button>
                <button type="button" onClick={() => store.unsaveWord(w.id)} aria-label={`Xoá từ ${w.word}`} className="vm-btn p-2 rounded-xl text-[var(--sb-berry-text)] hover:bg-[var(--sb-berry-soft)] shrink-0">
                  <Trash2 size={16} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Paste the JSON an AI returned (VSTEP Owl "AI Words" prompt) or a plain list; only English words are kept. */
function WordImport({ store }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [message, setMessage] = useState('');
  const parsed = useMemo(() => parseWordImport(text), [text]);
  const savedIds = useMemo(() => new Set(store.words.map(w => w.id)), [store.words]);
  const fresh = parsed.words.filter(w => !savedIds.has(normalizeWord(w)));

  function submit() {
    if (parsed.errors.length) { setMessage(parsed.errors[0]); return; }
    const result = store.importWords(parsed.words);
    if (!result.ok) { setMessage(result.error); return; }
    setMessage(`Đã lưu ${result.saved} từ mới${result.exists ? `, ${result.exists} từ đã có sẵn` : ''}.`);
    if (result.saved || result.exists) setText('');
  }

  if (!open) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <button id="dictation-word-import-open" type="button" onClick={() => { setOpen(true); setMessage(''); }} className="vm-btn flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[var(--sb-plum-soft)] border border-[var(--sb-ink)] text-[var(--sb-plum-text)] hover:bg-[var(--sb-ochre-soft)]">
          <FileJson size={14} /> Nhập từ (JSON từ AI)
        </button>
        {message && <span role="status" className="text-xs font-semibold text-[var(--sb-forest-text)]">{message}</span>}
      </div>
    );
  }

  return (
    <section className="vm-panel rounded-2xl p-4 space-y-2" aria-labelledby="dictation-word-import-title">
      <h3 id="dictation-word-import-title" className="text-xs font-bold uppercase tracking-wider text-[var(--sb-terracotta-text)]">Nhập từ</h3>
      <p className="text-[11px] text-[var(--sb-ink-soft)]">Dán mảng JSON AI trả về (ví dụ từ prompt “AI Words” của VSTEP Owl), hoặc danh sách từ cách nhau bởi dấu phẩy / xuống dòng. Chỉ lấy chữ tiếng Anh ở khóa <code>"vocabulary"</code>; nghĩa, ví dụ, phiên âm được bỏ qua.</p>
      <textarea
        id="dictation-word-import-text" value={text} onChange={e => { setText(e.target.value); setMessage(''); }} rows={6}
        placeholder={'[\n  { "vocabulary": "tip", "viWord": "mẹo", … },\n  …\n]'} aria-label="JSON hoặc danh sách từ"
        className="w-full vm-input rounded-xl px-3 py-2 text-xs font-mono resize-y"
      />
      <div className="flex flex-wrap items-center gap-2">
        <button id="dictation-word-import-save" type="button" onClick={submit} disabled={!parsed.words.length} className="vm-btn vm-btn-primary flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold disabled:opacity-50">
          <Plus size={14} /> Lưu {fresh.length || ''} từ
        </button>
        <button type="button" onClick={() => { setOpen(false); setText(''); }} className="vm-btn px-3 py-1.5 rounded-xl text-xs font-semibold bg-[var(--sb-paper-card)] border border-[var(--sb-ink-border)] text-[var(--sb-ink)] hover:bg-[var(--sb-paper-deep)]">
          Đóng
        </button>
        <span id="dictation-word-import-preview" className="text-xs text-[var(--sb-ink-soft)]">
          {parsed.words.length
            ? `${parsed.format === 'json' ? 'JSON: ' : ''}${parsed.words.length} từ (${fresh.length} mới${parsed.words.length - fresh.length ? `, ${parsed.words.length - fresh.length} đã có` : ''}): ${parsed.words.slice(0, 8).join(', ')}${parsed.words.length > 8 ? '…' : ''}`
            : 'Chưa có từ nào.'}
        </span>
      </div>
      {parsed.errors.length > 0 && <p className="text-xs font-medium text-[var(--sb-ochre-text)]">{parsed.errors[0]}</p>}
      {message && <p role="status" className="text-sm font-semibold text-[var(--sb-forest-text)]">{message}</p>}
    </section>
  );
}
