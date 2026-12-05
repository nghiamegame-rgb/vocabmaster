import { useCallback, useEffect, useRef, useState } from 'react';
import { addHighlight, removeHighlight, highlightSegments } from '../utils/vocabHighlight';

// Text is rendered as React text nodes (no innerHTML). Used by Vocabulary, Smart Quiz,
// Ghép cặp and Listening (never Dictation/Grammar). `strong` = weight 900 for already-bold text.
export function HighlightedWord({ text, highlight, strong = false }) {
  return highlightSegments(text, highlight).map((s, i) =>
    s.on ? <span key={i} className={strong ? 'vm-hl vm-hl-strong' : 'vm-hl'}>{s.text}</span> : s.text);
}

let ruler;
function textWidth(input, text) {
  ruler ||= document.createElement('canvas').getContext('2d');
  const style = getComputedStyle(input);
  ruler.font = style.font;
  return ruler.measureText(text).width;
}

// Text input + floating "Tô nổi bật / Bỏ tô" bar over the selected characters.
export default function HighlightField({ id, value, highlight, onTextChange, onHighlightChange, className, placeholder }) {
  const inputRef = useRef(null);
  const [bar, setBar] = useState(null); // { left } in px inside the wrapper

  const readSelection = useCallback(() => {
    const input = inputRef.current;
    if (!input || document.activeElement !== input || input.selectionStart === input.selectionEnd) return setBar(null);
    const style = getComputedStyle(input);
    const from = textWidth(input, input.value.slice(0, input.selectionStart));
    const to = textWidth(input, input.value.slice(0, input.selectionEnd));
    const raw = parseFloat(style.paddingLeft) + (from + to) / 2 - input.scrollLeft;
    setBar({ left: Math.min(Math.max(raw, 70), Math.max(input.clientWidth - 70, 70)) });
  }, []);

  useEffect(() => {
    document.addEventListener('selectionchange', readSelection);
    return () => document.removeEventListener('selectionchange', readSelection);
  }, [readSelection]);

  function apply(add) {
    const input = inputRef.current, { selectionStart: s, selectionEnd: e } = input;
    const len = value.length;
    onHighlightChange(add ? addHighlight(highlight, len, s, e) : removeHighlight(highlight, len, s, e));
    input.setSelectionRange(e, e); // collapse: bar disappears, focus (and mobile keyboard) stays
    setBar(null);
  }
  // Keep the text selection (and keyboard) when a bar button is pressed.
  const keepSelection = e => e.preventDefault();

  return (
    <div className="relative">
      {bar && (
        <div
          role="toolbar" aria-label="Tô nổi bật chữ"
          style={{ left: bar.left }}
          className="absolute bottom-full mb-1.5 -translate-x-1/2 z-20 flex gap-1 rounded-lg bg-black p-1 shadow-lg select-none whitespace-nowrap"
        >
          <button type="button" onMouseDown={keepSelection} onClick={() => apply(true)}
            className="rounded-md px-2.5 py-1 text-xs font-bold text-white hover:bg-white/20">Tô nổi bật</button>
          <button type="button" onMouseDown={keepSelection} onClick={() => apply(false)}
            className="rounded-md px-2.5 py-1 text-xs font-bold text-white hover:bg-white/20">Bỏ tô</button>
        </div>
      )}
      <input
        id={id} ref={inputRef} value={value} placeholder={placeholder} className={className}
        onChange={e => onTextChange(e.target.value)}
        onSelect={readSelection} onBlur={() => setBar(null)}
      />
    </div>
  );
}
