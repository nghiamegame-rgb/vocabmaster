// Speaking with the per-device voice settings (Dictation + Listening).
// Other screens keep calling playAudio() directly and sound as before.
import { playAudio, listSystemVoices } from './audio.js';
import { safeLocalStorage } from './listeningPrefs.js';
import { readVoicePrefs, writeVoicePrefs, normalizeVoicePrefs } from './voicePrefs.js';
import { createExamRotation, createVoiceCycle, planSpeech, resolveSelectedVoice } from './voiceSelection.js';

export const SAMPLE_SENTENCE = 'Attention, please. The next train to London will leave at half past nine.';

const rotation = createExamRotation();
const voiceCycle = createVoiceCycle();
const interruptListeners = new Set();
let unsaved = null; // settings that could not be saved are kept for this session

export function loadVoiceSettings() {
  return unsaved ?? readVoicePrefs(safeLocalStorage());
}

/** Returns false when the settings could not be saved (they still apply until reload). */
export function saveVoiceSettings(next) {
  const settings = normalizeVoicePrefs(next);
  const ok = writeVoicePrefs(safeLocalStorage(), settings);
  unsaved = ok ? null : settings;
  return ok;
}

/**
 * Speak `text` with the chosen voice(s) and speed.
 * `itemKey` identifies the sentence/word being practised:
 *  - in exam mode: same key keeps its voice (replay), new key gets another voice;
 *  - when `cycleVoices` is true (Dictation): new key starts at priority 1, each
 *    replay of the same key advances to the next priority voice and wraps around.
 * `speed` multiplies the chosen rate (Dictation's 0.75× / 1× / 1.25×).
 * Returns `{ cancel, info }` where `info` describes the voice used.
 */
export function speakWithSettings(text, { itemKey, speed = 1, onEnd, cycleVoices = false } = {}) {
  const plan = planSpeech({
    voices: listSystemVoices(),
    prefs: loadVoiceSettings(),
    itemKey,
    rotation,
    cycleVoices,
    voiceCycle,
  });
  const handle = playAudio(text, { onEnd, rate: plan.rate * speed, voice: plan.voice });
  return { cancel: handle.cancel, info: plan };
}

/** "Nghe thử": priority-1 voice (does not alter rotation). */
export function previewVoice() {
  interruptListeners.forEach(listener => listener()); // stop loops before talking over them
  const settings = loadVoiceSettings();
  return playAudio(SAMPLE_SENTENCE, { rate: settings.rate, voice: resolveSelectedVoice(listSystemVoices(), settings) });
}

/** Preview one specific voice row without altering rotation state. */
export function previewSpecificVoice(voice) {
  interruptListeners.forEach(listener => listener());
  const settings = loadVoiceSettings();
  return playAudio(SAMPLE_SENTENCE, { rate: settings.rate, voice: voice || null });
}

export function resetVoiceCycle() {
  voiceCycle.reset();
}

export function onSpeechInterrupt(listener) {
  interruptListeners.add(listener);
  return () => interruptListeners.delete(listener);
}
