import { useEffect, useRef, useState } from 'react';

/** Whole seconds for display plus read() for the exact value (call it from handlers, not render). */
export function useStopwatch() {
  const [start] = useState(Date.now);
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setSeconds(Math.floor((Date.now() - start) / 1000)), 500);
    return () => clearInterval(id);
  }, [start]);
  return { seconds, read: () => (Date.now() - start) / 1000 };
}

/** Timeouts that are all cleared on unmount. */
export function useTimeouts() {
  const ids = useRef(new Set());
  useEffect(() => { const s = ids.current; return () => { s.forEach(clearTimeout); s.clear(); }; }, []);
  return (fn, ms) => {
    const id = setTimeout(() => { ids.current.delete(id); fn(); }, ms);
    ids.current.add(id);
  };
}
