// Transcript → AI → JSON lesson. Run: node test/dictation-transcript.test.js
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseLessonInput, isJsonLessonInput, MAX_TITLE_CHARS } from '../src/utils/dictationParse.js';
import { buildTranscriptPrompt, TRANSCRIPT_PLACEHOLDER } from '../src/utils/dictationAiPrompt.js';

const LESSON = {
  title: "A good night's sleep",
  sentences: [
    { en: 'Thank you.', vi: 'Cảm ơn.' },
    { en: "Tip two: Don't think too much before bedtime.", vi: 'Mẹo hai: Đừng suy nghĩ quá nhiều trước giờ ngủ.' },
    { en: 'What is so important that it can\'t wait until the morning?', vi: 'Có gì quan trọng đến mức không thể đợi tới sáng?' },
  ],
};

test('a JSON lesson loads sentence by sentence, with title and translations', () => {
  const r = parseLessonInput(JSON.stringify(LESSON, null, 2));
  assert.deepEqual(r.errors, []);
  assert.equal(r.title, "A good night's sleep");
  assert.deepEqual(r.items, LESSON.sentences.map(s => ({ english: s.en, vietnamese: s.vi })));
});

test('JSON sentences are never re-split (abbreviations, "..." and long sentences stay whole)', () => {
  const r = parseLessonInput(JSON.stringify({ sentences: [{ en: 'Dr. Brown said: "Wait. Then go." OK?' }] }));
  assert.deepEqual(r.items, [{ english: 'Dr. Brown said: "Wait. Then go." OK?', vietnamese: '' }]);
  assert.equal('title' in r, false);
});

test('accepts what chatbots really paste: code fence, text around it, trailing commas, curly quotes', () => {
  const fenced = 'Đây là kết quả:\n```json\n' + JSON.stringify(LESSON) + '\n```\nChúc bạn học tốt!';
  assert.equal(parseLessonInput(fenced).items.length, 3);
  const noFence = 'Kết quả: ' + JSON.stringify(LESSON) + ' — xong.';
  assert.equal(parseLessonInput(noFence).items.length, 3);
  const sloppy = '{ "title": "T", "sentences": [ { "en": "Hi there.", "vi": "Chào.", }, ], }';
  assert.deepEqual(parseLessonInput(sloppy).items, [{ english: 'Hi there.', vietnamese: 'Chào.' }]);
  const curly = '{ “sentences”: [ { “en”: “Hi there.” } ] }';
  assert.deepEqual(parseLessonInput(curly).items, [{ english: 'Hi there.', vietnamese: '' }]);
});

test('accepts other shapes: bare array, strings, english/vietnamese keys, one-item lessons[]', () => {
  assert.deepEqual(parseLessonInput('["One.", "Two?"]').items.map(i => i.english), ['One.', 'Two?']);
  assert.deepEqual(parseLessonInput('[{"english":"Hi.","vietnamese":"Chào."}]').items, [{ english: 'Hi.', vietnamese: 'Chào.' }]);
  const wrapped = parseLessonInput(JSON.stringify({ lessons: [LESSON] }));
  assert.equal(wrapped.items.length, 3);
  assert.equal(wrapped.title, LESSON.title);
  assert.match(parseLessonInput(JSON.stringify({ lessons: [LESSON, LESSON] })).errors[0], /mỗi lần chỉ dán một bài/);
});

test('reports broken JSON instead of loading it as plain sentences', () => {
  const r = parseLessonInput('{ "title": "T", "sentences": [ { "en": "Hi." ');
  assert.deepEqual(r.items, []);
  assert.match(r.errors[0], /JSON chưa hợp lệ/);
  assert.match(parseLessonInput('{ "title": "T" }').errors[0], /thiếu danh sách "sentences"/);
  assert.match(parseLessonInput('{ "sentences": [ { "vi": "Chỉ có tiếng Việt" } ] }').errors[0], /thiếu câu tiếng Anh/);
  const many = JSON.stringify({ sentences: Array.from({ length: 501 }, (_, i) => `Line ${i}.`) });
  assert.ok(parseLessonInput(many).errors.some(e => /tối đa/.test(e)));
  const longTitle = parseLessonInput(JSON.stringify({ title: 'x'.repeat(300), sentences: ['Hi.'] }));
  assert.equal(longTitle.title.length, MAX_TITLE_CHARS);
});

test('plain transcripts are still read as text, not JSON', () => {
  for (const text of ['Hannah: No, I\'ve got two brothers.', '[Music] Hello everyone. Welcome!', 'I like tea. | Tôi thích trà.']) {
    assert.equal(isJsonLessonInput(text), false, text);
  }
  assert.deepEqual(parseLessonInput('[Music] Hello everyone. Welcome!').items.map(i => i.english),
    ['[Music] Hello everyone.', 'Welcome!']);
  assert.equal(isJsonLessonInput(JSON.stringify(LESSON)), true);
});

test('transcript prompt embeds the transcript and asks for the JSON the app reads', () => {
  const transcript = 'Dr Baker:\r\nThank you. It\'s great to be here.\r\nHost:\r\nThank you, Doctor.';
  const prompt = buildTranscriptPrompt(transcript);
  assert.ok(prompt.includes('<transcript>\nDr Baker:\nThank you. It\'s great to be here.\nHost:\nThank you, Doctor.\n</transcript>'));
  assert.ok(!prompt.includes('\r'));
  assert.ok(prompt.includes('"Host:"') && prompt.includes('Tip two:'));
  assert.ok(prompt.includes('\\"'), 'tells the AI how to escape quotes');
  assert.ok(buildTranscriptPrompt('').includes(TRANSCRIPT_PLACEHOLDER));
  assert.ok(buildTranscriptPrompt(null).includes(TRANSCRIPT_PLACEHOLDER));

  // The example object inside the prompt is itself a valid lesson for the app.
  const example = prompt.slice(prompt.indexOf('{\n  "title"'), prompt.indexOf('\n}\n') + 2);
  const r = parseLessonInput(example);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.items, [{ english: 'English sentence.', vietnamese: 'Bản dịch tiếng Việt.' }]);
});
