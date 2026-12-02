# Dictation (luyện nghe chép chính tả) — thiết kế kỹ thuật

Trạng thái (cập nhật 26/11/2026): mọi phần trong tài liệu này (mục 1–12) **đã ghép vào `main` (`652765f`) và deploy (Vercel Production Ready)**. Đồng bộ **đã cài và chạy với Apps Script/Vercel/Sheet thật** từ 25/11 tối (bằng chứng ở TRANG-THAI-DU-AN mục 18); các test tự động vẫn dùng mô phỏng. Cách cài/đổi secret: [DICTATION-SETUP.md](DICTATION-SETUP.md). Chưa xác minh: điện thoại thật, đồng bộ giữa hai thiết bị thật, Safari/Firefox.

## 1. File

| Lớp | File |
|---|---|
| Tab, tải lười | `src/components/Dictation.jsx`, `src/components/dictation/DictationPractice.jsx`, `DictationWords.jsx`, `DictationLibrary.jsx`, `DictationSyncStatus.jsx` |
| Listening (nguồn "Từ chép chính tả", tải lười) | `src/components/DictationWordListening.jsx`; nút chọn nguồn trong `ListeningReview.jsx` |
| Store (tạo ở `App.jsx`) | `src/hooks/useDictationStore.js` |
| Giọng đọc (dùng chung với Listening, mục 10) | `src/components/VoiceSettings.jsx`, `src/hooks/useVoices.js`, `src/utils/voiceSelection.js`, `voicePrefs.js`, `voiceSpeech.js` |
| Hàm thuần | `dictationCheck.js` (chấm câu), `dictationParse.js` (tách câu, đọc bài dán), `dictationModel.js` (sửa dữ liệu), `dictationSyncMerge.js` (kiểm tra + hợp nhất), `dictationStorage.js` (LocalStorage), `dictationCloud.js` (gọi proxy), `dictationExport.js` (Excel) |
| Máy chủ | `api/dictation-sync.js` (proxy Vercel), `dictation-apps-script.js` (Apps Script riêng) |
| Test | Node: `dictation-check`, `dictation-parse`, `dictation-transcript`, `dictation-word-import`, `dictation-model`, `dictation-backend` (+ `test/helpers/dictation-backend.js`). Trình duyệt: `dictation-browser`, `dictation-sync-browser` |

## 2. Mô hình dữ liệu

Snapshot `{ sentences, words }`. Bản ghi **không bao giờ bị xoá khỏi mảng**: xoá thì ghi `deletedAt` (tombstone).

**Bài** không có bản ghi riêng. Bài được suy ra từ các câu có cùng `lessonId`. Xoá bài nghĩa là tombstone mọi câu của bài đó. Từ đã lưu vẫn giữ lại.

**Câu** (`sentences[]`), id có dạng `<lessonId>_<order>`:

```
{ id, lessonId, lessonTitle, order, english, vietnamese, createdAt, updatedAt, deletedAt?,
  lastResult?: 'correct'|'wrong', lastResultAt?, attempts?: { [deviceId]: số lần nộp } }
```

**Từ đã lưu** (`words[]`):

```
{ id /* = normalizeWord(word), chữ thường */, word /* dạng hiển thị */, sentenceId /* '' ở bản ghi mới */, sentence /* '' ở bản ghi mới */,
  lessonTitle /* '' ở bản ghi mới */, savedAt, updatedAt, deletedAt?, listen?: { [deviceId]: { correct, wrong } },
  level? /* 1–5 */, currentStreak? /* ≥ 0 */, levelAt? /* ms */, hardMarked? /* boolean */, hardAt? /* ms */ }
```

- Level/sao (nhánh `feat/dictation-level-star`, mục 15): thiếu trường = L1, streak 0, không sao; không migrate.

- Từ nhánh `feat/dictation-levels-simple-words` (26/11): từ lưu mới để rỗng `''` cho `sentenceId`, `sentence`, `lessonTitle` (giữ nguyên schema và cấu trúc Google Sheet, không cần đổi Apps Script). Từ cũ có sẵn câu gốc/tên bài không bị migrate hay xoá trường cũ; giao diện chỉ không hiển thị các trường đó.
- Lưu lại một từ đã xoá dùng cùng `id`: bỏ `deletedAt`, tăng `updatedAt`, giữ bộ đếm `listen`; level/sao về mặc định (ghi `level:1, currentStreak:0, hardMarked:false` kèm `levelAt`/`hardAt` mới để bản cũ không thắng khi gộp).
- `deviceId` là chuỗi ngẫu nhiên riêng của từng trình duyệt (`vocabmaster_dictation_device`).

## 3. Quy tắc chấm (dictationCheck.js)

- Không phân biệt hoa/thường.
- Bỏ mọi dấu câu, kể cả dấu chấm và phẩy nằm trong từ: "U.S." thành "us", "1,000" thành "1000". Hai phía được xử lý như nhau.
- Giữ dấu nháy đơn và gạch nối ở giữa từ; ’ ‘ ʼ ` ´ đều coi là '.
- Khoảng trắng thừa không tính.
- So sánh bằng chuỗi con chung dài nhất (LCS). Kết quả gồm các loại `correct`, `wrong`, `missing`, `extra`.
- Câu chỉ đúng khi mọi từ đúng và không có từ thừa.
- Chip từ mở khi từ đó đã có trong phần gõ, đúng thứ tự (`matchedWordIndexes`).

## 4. Tách câu khi dán bài (dictationParse.js)

- Mỗi dòng là một câu. Viết `English | Tiếng Việt` để kèm bản dịch: chỉ dấu `|` đầu tiên được dùng để tách, phần sau giữ nguyên.
- Dòng không có `|` được tách tiếp tại `. ? ! …` khi theo sau là khoảng trắng và một ký tự không phải chữ thường.
- Không tách sau các từ viết tắt trong danh sách (Mr, Dr, etc, a.m.…), chữ cái viết tắt (U.S., e.g., J.) và số thập phân.
- Giới hạn đã biết: "9 a.m. Please…" không bị tách (an toàn hơn tách nhầm).
- Tối đa 500 câu mỗi bài, mỗi câu 1.000 ký tự.
- Bài dạng **JSON** (kết quả của "Prompt chuyển transcript", mục 13) được nhận trước mọi quy tắc trên và **không tách lại**: mỗi phần tử là một câu. Xem mục 13.

## 5. Hợp nhất (dictationSyncMerge.js = các hàm `dict*` trong Apps Script)

- Phần nội dung của mỗi bản ghi: bản nào có `updatedAt` lớn hơn thắng. Khi bằng nhau thì so JSON chuẩn hoá để chọn, nên kết quả không phụ thuộc thứ tự. Vì vậy xoá (cập nhật mới hơn) thắng bản cũ chưa xoá, và thiết bị cũ không hồi sinh được dữ liệu.
- `lastResult`: bản có `lastResultAt` lớn hơn thắng.
- Từ: hai nhóm riêng, thắng theo thời gian riêng, không dùng/không tăng `updatedAt`: nhóm level `{level, currentStreak, levelAt}` và nhóm sao `{hardMarked, hardAt}`. Bản có `*At` lớn hơn thắng cả nhóm; bằng nhau so JSON chuẩn hoá; một bên thiếu nhóm (bản ghi/app cũ) thì lấy nhóm của bên có.
- `attempts` và `listen`: lấy max theo từng `deviceId`. Lượt của hai thiết bị được cộng dồn, gửi lại không bị đếm gấp đôi.
- Phép hợp nhất có tính giao hoán và lặp lại không đổi kết quả (đã kiểm tra trong test). Hàm trong Apps Script được test là cho kết quả giống hệt hàm phía web.

## 6. Lưu trên máy

Mỗi lần sửa: ghi LocalStorage trước, thành công mới cập nhật giao diện. Ghi lỗi (đầy bộ nhớ) thì giữ nguyên trạng thái cũ và báo lỗi.

| Khóa | Nội dung |
|---|---|
| `vocabmaster_dictation_data` | `{ schema: 1, sentences, words }`. Nếu hỏng thì **khoá ghi và khoá đồng bộ**, không ghi đè |
| `vocabmaster_dictation_device` | `deviceId` |
| `vocabmaster_dictation_prefs` | tốc độ (hệ số 0.75/1/1.25 nhân vào tốc độ ở mục 10), tự phát, lặp, hiện bản dịch (riêng thiết bị, không đồng bộ) |
| `vocabmaster_dictation_prompt_level` | mức độ khó prompt AI đã chọn (`A1`/`A2`/`B1`/`B2`, mặc định `A2`; riêng thiết bị, không đồng bộ, không đưa vào bản sao `.json`) |
| `vocabmaster_dictation_words_masked` | ẩn chữ giữa trên 4 khung đáp án ở "Từ đã lưu" → "Luyện nghe" (`'on'`/`'off'`, mặc định `'off'` / hiện đủ chữ; riêng thiết bị, không đồng bộ, không đưa vào bản sao `.json`) |
| `vocabmaster_dictation_word_keys_v2` | bảng phím tắt tùy chỉnh (phím đơn và tổ hợp Ctrl/Alt) cho "Từ đã lưu" → "Luyện nghe" (JSON `{ replay, star0..star3, toggleMask, master, next }`; bỏ qua khóa cũ `vocabmaster_dictation_word_keys`; riêng thiết bị, không đồng bộ, không đưa vào bản sao `.json`) |
| `vocabmaster_voice_prefs` | giọng đã chọn, tốc độ cơ bản, Chế độ thi (mục 10; riêng thiết bị, không đồng bộ) |
| `vocabmaster_listening_autofocus` | dùng chung với Listening (`listeningPrefs.js`) |

Không đụng các khóa Vocabulary/Grammar/Structures.

**Sao lưu tay:** Thư viện bài → "Xuất bản sao (.json)" (gồm cả tombstone). "Nhập bản sao" chỉ **gộp** bằng phép hợp nhất ở trên, không xoá gì.

**Xuất Excel** (`dictationExport.js`, nhánh `feat/export-sentences-only`): file để đưa chatbot đọc, **không phải bản sao lưu**. Đúng một sheet "Câu tiếng Anh", một cột A rộng 100, mỗi dòng một câu tiếng Anh; không tiêu đề, bản dịch, tên bài, ngày giờ, kết quả, từ đã lưu hay công thức. Chỉ câu đang dùng; lấy phần trước dấu `|`; bỏ câu trùng (sau khi cắt khoảng trắng, không phân biệt hoa/thường, giữ câu đầu tiên); thứ tự theo bài rồi theo vị trí câu. Xuống dòng/khoảng trắng thừa được gộp thành một khoảng trắng. Không có câu nào thì không tải file. Tên file `Dictation-YYYY-MM-DD.xlsx`. File trên Google Drive (đồng bộ) vẫn có tab "Từ vựng" và "Câu hoàn chỉnh" như cũ. Test: `dictation-export` (cần Python), `dictation-export-browser`.

## 7. Đồng bộ

Theo mẫu Structures:

1. GET `/api/dictation-sync` để lấy `{ ok, schema: 1, revision, sentences, words }`.
2. Hợp nhất với dữ liệu trên máy và lưu lại trên máy.
3. Nếu Sheet đã chứa đủ mọi thứ thì xong. Nếu chưa, POST `{ action: 'save', schema: 1, expectedRevision, sentences, words }`.
4. Server ghi khi `revision` khớp **và** bản gửi lên đã chứa mọi bản ghi trên Sheet (`merge(payload, cloud) == merge(payload)`). Nếu không thì trả `conflict`, client GET lại và thử thêm một lần.
5. Client chỉ coi là đã lưu khi `revision === expected + 1` và số bản ghi ghi được khớp.

**Lúc tự đồng bộ:** khi mở app, khi có mạng lại, khi focus (cách nhau tối thiểu 30 giây), và 2,5 giây sau mỗi lần sửa. Thay đổi xảy ra trong lúc POST thì có vòng đồng bộ riêng sau đó.

**Trạng thái** hiện trong tab Dictation (`#dictation-sync-status`), không hiện ở thanh menu:

| Trạng thái | Ý nghĩa |
|---|---|
| `idle`, `syncing`, `pending`, `ok` | Bình thường |
| `unconfigured` | 503 `unconfigured`, hoặc `npm run dev` không có `/api` |
| `error` | Có lỗi khác |
| `locked` | Dữ liệu trên máy hỏng |

**Apps Script** (`dictation-apps-script.js`):

- Sheet "Từ vựng" và "Câu hoàn chỉnh": hàng 1 là tiêu đề tiếng Việt, cột 10 là JSON thật, các cột khác chỉ để đọc. Chữ bắt đầu bằng `= + - @` được thêm `'` để không thành công thức.
- "Meta": B1 revision, B2 thời điểm ghi, B3 cờ đang ghi, B4 schema.
- "Sao lưu": bản trước mỗi lần ghi.
- Có LockService và secret bắt buộc (`DICTATION_SYNC_SECRET`).
- Hàng JSON hỏng hoặc cờ đang ghi còn sót thì chặn đọc (`server_error` / `interrupted`) thay vì làm mất hàng.
- Giới hạn: 20.000 câu và 20.000 từ; mỗi JSON tối đa 45.000 ký tự.

**Proxy** `api/dictation-sync.js`:

- Bắt buộc `DICTATION_APPS_SCRIPT_URL` và `DICTATION_SYNC_SECRET`; thiếu thì trả 503 `unconfigured`.
- Không có CORS; timeout 25 giây; không trả nội dung lỗi nội bộ.
- Mã HTTP: 409 conflict, 401 unauthorized, 503 busy, 500 interrupted/server_error.

**Giới hạn chưa xử lý (suy luận):**

- Mỗi lần đồng bộ gửi cả kho dữ liệu, nên cũng chịu giới hạn body 4,5 MB của Vercel như Grammar (xem TRANG-THAI mục 14). Với vài nghìn câu thì vẫn nhỏ, chưa đo.
- Tombstone không bao giờ bị dọn.

## 8. Phím tắt (DictationPractice)

| Phím | Tác dụng |
|---|---|
| Enter | Nộp (nộp rồi thì sang câu sau) |
| Ctrl+Enter | Nghe lại |
| Shift+Enter | Phát/dừng |
| Ctrl+↑ / Ctrl+↓ | Câu trước/sau |
| Ctrl+/ | Gợi ý từ |

- Không dùng phím chữ đơn, Alt+mũi tên, Ctrl+R/W/K/H/J/G/B/F, nên không đụng phím của trình duyệt trên Windows.
- Phím tắt bỏ qua khi con trỏ đang ở ô nhập khác, và khi đang gõ bộ gõ (IME composing).
- Trên Mac, Ctrl+↑ có thể mở Mission Control (chưa thử).

## 9. Listening (nguồn "Từ chép chính tả")

- Chỉ gọi `recordWordListen(id, đúng/sai)`, tức là cộng `listen[deviceId]` trên bản ghi từ Dictation. Không gọi `updateWordLevel`, không đổi `vocabmaster_words`, L1–L5 hay ngày ôn (test `dictation-browser` kiểm tra).
- "Chỉ từ hay sai" lấy các từ có tổng `wrong > 0`.

## 10. Giọng đọc và Chế độ thi (từ nhánh `feat/voice-picker`, đã vào `main`)

Dùng chung cho **Dictation** (luyện câu, bấm từ, "Từ đã lưu"), **Listening** (cả hai nguồn) và **Grammar → Ôn tập** (nút "Nghe câu" + nút "Giọng đọc", `itemKey` dạng `grammar-review:<savedId>`, từ nhánh `feat/grammar-review-speak`). Flashcard, Vocabulary và Smart Quiz **không đổi**: vẫn gọi `playAudio` với giọng en-US mặc định, tốc độ 0.9. Test trên giả lập, **chưa nghe thử giọng thật trên điện thoại/Safari/Firefox**.

**File**

- `voiceSelection.js` — hàm thuần: lọc giọng `en*`, xếp hạng, nhãn, giọng mặc định, tìm giọng đã lưu, nhóm giọng cho Chế độ thi, bốc ngẫu nhiên (`createExamRotation`), `planSpeech`.
- `voicePrefs.js` — đọc/ghi khóa `vocabmaster_voice_prefs` = `{ voiceURI, name, rate, examMode }`. Lưu theo `voiceURI` + `name`, không theo số thứ tự. Giá trị hỏng/không đọc được → mặc định. Không đồng bộ, không backup.
- `voiceSpeech.js` — `speakWithSettings(text, { itemKey, speed, onEnd })`, `previewVoice()`; ghi lỗi thì giữ cài đặt trong phiên.
- `audio.js` — `playAudio(text, { onEnd, rate = 0.9, voice })`: `voice` là tuỳ chọn mới; không truyền thì như cũ. Không đặt `pitch`. Thêm `listSystemVoices`, `subscribeVoices`, `subscribeSpeechEngine` (biết đang dùng giọng máy hay Google dự phòng).
- `VoiceSettings.jsx` — nút "Giọng đọc" mở khung ngay trong trang (không phải overlay `fixed`): chọn giọng, "Nghe thử", thanh tốc độ 0.8–1.1, công tắc Chế độ thi.

**Quy tắc**

- Nhãn dạng "Microsoft Zira (Mỹ)". Giọng có chữ Natural/Online (Edge) đứng đầu; giọng "đồ chơi" của Apple (Zarvox, Bells, Eddy…) đứng cuối và **không** vào Chế độ thi.
- Giọng mặc định giữ quy tắc cũ: en-US đầu tiên, rồi en-GB, rồi giọng `en` bất kỳ. Giọng đã lưu không có trên máy → dùng mặc định, không báo lỗi, không ghi đè lựa chọn đã lưu.
- Chế độ thi: nhóm giọng en-US/GB/AU/CA/IN (nếu dưới 2 giọng thì lấy mọi giọng tiếng Anh thường). `itemKey` khác → giọng khác giọng liền trước (khi có ≥ 2) và tốc độ lệch ngẫu nhiên tối đa ±0.05 (không quá 1.1). `itemKey` giống (nghe lại, bấm từ trong câu) → giữ giọng và tốc độ.
- `itemKey`: Dictation `sentence:<id>` và `word:<id>`; Listening `listen:<số vòng>` và `dictword:<vòng>:<id>`. Quay lại một câu cũ được coi là lượt nghe mới.
- Không có giọng tiếng Anh nào (hoặc giọng máy lỗi) → Google Translate TTS (1 giọng): Chế độ thi không áp dụng và có ghi chú; ô chọn giọng bị khoá khi máy không có giọng.
- Danh sách giọng nạp bất đồng bộ: nghe `voiceschanged` và đọc lại sau 0/250/1000/2500 ms; sau 2,5 s vẫn trống thì báo "không có giọng đọc".

**Giới hạn:** giọng và chất lượng phụ thuộc máy/trình duyệt (điện thoại có bộ giọng khác máy tính); giọng "Online/Natural" cần mạng; câu rất dài với giọng Google của Chrome có thể bị ngắt giữa chừng (hiện tượng đã biết của Chrome, **chưa kiểm chứng** trên máy này). Nếu giọng chưa kịp nạp ở lần đọc đầu tiên thì lần đó dùng Google dự phòng.

**Test:** `voice-selection`, `voice-prefs` (Node); `voice-settings-browser` (trình duyệt, danh sách giọng giả).

## 11. Luyện nghe từ đã lưu ("Từ đã lưu" → "Luyện nghe", nhánh `feat/dictation-word-listening`)

"Từ đã lưu" có 2 tab con: **Luyện nghe** (mặc định) và **Danh sách** (lưới thẻ 2/3/4 cột chỉ gồm từ tiếng Anh + nút nghe + nút xoá; tìm kiếm chỉ lọc theo từ; ẩn câu gốc, tên bài và số lần nghe đúng/sai).

**Bố cục giống Listening Review:** thống kê đúng/%/đã chơi, "Tự mở bàn phím" (dùng chung cài đặt), "Giọng đọc", khung câu hỏi có Replay + ô gõ tự nộp, lưới 2 cột, Skip/Next Word. Ô đáp án chỉ có chữ; không ảnh, không cấp độ, không nút mắt.

**Phần lõi dùng chung** (`src/components/listening/`): `useListeningGame.js` (vòng chơi, đọc, chấm, tự chuyển sau 1,5 s, gõ đúng tự nộp), `useAutoFocusPref.js`, `ListeningParts.jsx`. `ListeningReview.jsx` dùng chung các phần này; hành vi Listening đã được so sánh trước/sau (18 trạng thái giống hệt). Nguồn "Từ chép chính tả" của Listening (`DictationWordListening.jsx`) không đổi.

**Quy tắc** (`dictationPractice.js`, `DictationWordPractice.jsx`):

- Nguồn: từ đã lưu đang dùng.
- Mỗi từ trong nhóm lọc được hỏi một lần trước khi lặp lại; không hỏi một từ hai lần liên tiếp (khi có từ 2 từ).
- Đáp án nhiễu: tối đa 3, không trùng đáp án và không trùng nhau (so theo quy tắc chấm ở mục 3); lấy trong nhóm lọc trước, thiếu thì lấy từ đã lưu khác. Có dưới 4 từ đã lưu thì ít ô hơn; chỉ 1 từ thì ô duy nhất chính là đáp án.
- Gõ: không phân biệt hoa/thường, dấu câu, kiểu dấu nháy. Gõ sai không bị nộp (giống Listening).
- Lọc: "Chỉ từ hay nghe sai" (tổng sai > 0), "Chưa luyện" (chưa có lần đúng/sai). Bộ lọc "Tên bài" đã bỏ từ nhánh `feat/dictation-levels-simple-words` vì từ không còn gắn với bài. Lọc không có dữ liệu thì ẩn (đang bật thì vẫn hiện để tắt). Lọc kết hợp là giao nhau; hết từ khớp thì có nút "Bỏ bộ lọc". Câu vừa trả lời làm rỗng nhóm vẫn hiện kết quả 1,5 s.
- Trả lời → `store.recordWordListen` (cùng cơ chế lưu và đồng bộ ở mục 6–7; không đổi cấu trúc dữ liệu hay Sheet). Chỉ cộng cho từ được hỏi.
- Giọng: `speakWithSettings` với `itemKey` `dictword-list:<số câu>` (Chế độ thi: mỗi câu một giọng, Replay giữ giọng).
- Phím: có bảng phím tắt tùy chỉnh riêng cho màn từ (mục dưới; tách biệt hoàn toàn với phím tắt cố định của màn câu ở mục 8); Enter trên ô đáp án đang chọn vẫn hoạt động bình thường.
- Thống kê đúng/% tính trong lần mở màn này.
- **Ẩn/Hiện chữ, sao trên từng khung và "Đã thuộc"** (nhánh `feat/dictation-listen-mask-star-master`):
  - Nút **Ẩn chữ / Hiện chữ** (`#dictation-practice-mask-toggle`, cao ≥ 44 px, `aria-pressed`) cạnh nút Skip: khi bật, 4 khung đáp án hiển thị bản che từ hàm `maskWord(text)` (`dictationPractice.js`, mỗi cụm chữ cái Unicode giữ chữ đầu và chữ cuối, giữa thay bằng `•`, cụm ≤ 2 chữ và khoảng trắng/dấu câu giữ nguyên; `aria-label` dùng bản che, cỡ chữ vẫn tính theo từ thật). Sau khi trả lời cả 4 khung hiện đủ chữ; sang câu mới che lại nếu vẫn bật; gợi ý "💡 Hint" và banner phản hồi luôn hiện từ thật. Nhớ theo thiết bị ở `vocabmaster_dictation_words_masked` (`'on'`/`'off'`, mặc định hiện đủ chữ, không đồng bộ, không vào backup).
  - Nút **⭐ trên mỗi khung từ** (`#dictation-card-star-N`, dùng lại `HardStarButton`): đặt ở góc trên-trái làm phần tử anh em với `<button id="dictation-card-N">` trong `<div class="relative">` (không lồng button), gọi `store.toggleWordHard(id)` mà không chọn đáp án, hoạt động cả trước/sau khi trả lời và không bị mờ khi khung ở trạng thái `disabled`. Trạng thái sao lấy từ danh sách `words` đang sống nên đồng bộ ngay với nút sao trong banner kết quả; khi bật "Chỉ từ khó ⭐" và bỏ sao từ đang hiện, câu hiện tại giữ đến khi sang câu mới (`useListeningGame` tùy chọn `holdRound: true`, không đổi hành vi ListeningReview).
  - Nút **Đã thuộc** (`#dictation-practice-master`, cao ≥ 44 px, đặt cạnh Skip): gọi `picker.master(round.correct.id)` rồi `game.handleNext()`. Đặt `need = seen` và xóa khỏi `queue` trong `createWordPicker` (thắng cả sau khi vừa trả lời sai), nên từ đó chỉ xuất hiện 1 lần trong nhóm hiện tại và được tính "xong" ngay trên dòng `Nhóm x/y · xong a/b từ`; nếu là từ cuối nhóm (kể cả kho 1 từ) thì chuyển sang nhóm mới không lỗi. Chỉ sống trong phiên hiện tại, không đổi level/streak/số lần nghe/sao, không ghi store hay đồng bộ; nút Skip giữ nguyên hành vi cũ.
- **Thanh nhắc nhở, giữ con trỏ ô gõ và bảng phím tắt tùy chỉnh** (nhánh `feat/dictation-word-keys-reminder`):
  - **Thanh nhắc nhở** (`#dictation-practice-reminder`, `role="note"`): nằm ngay trên thanh thống kê, nền `--sb-ochre-soft` viền ink 2 px, nội dung `"Nhớ làm: ① Nghe  ② Gõ từ  ③ Đọc to theo 1–2 lần"`, có nút `"Đã nhớ"` (`#dictation-practice-reminder-dismiss`, cao ≥ 44 px trên cảm ứng). Chỉ lưu trong state component (không ghi LocalStorage), nên hiện lại mỗi lần màn mount (chuyển tab hoặc chuyển giữa Luyện nghe/Danh sách); không hiện ở màn trống 0 từ.
  - **Giữ con trỏ ở ô gõ**: `onMouseDownCapture` trên phần tử bao ngoài chặn cướp focus (`preventDefault()`) khi `document.activeElement` đang là `#dictation-practice-input` và người dùng bấm chuột vào Replay (`#dictation-practice-replay`), Skip/Next (`#dictation-practice-next`), Đã thuộc, Ẩn chữ, nút sao trên khung (`#dictation-card-star-N`) hoặc khung đáp án (`#dictation-card-N`). Không ép focus khi ô gõ đang không có focus (điện thoại tắt "Tự mở bàn phím" không tự bật bàn phím) và không áp dụng cho VoiceSettings hay bộ lọc.
  - **Phím tắt tùy chỉnh** (`src/utils/dictationWordKeys.js`, bảng `<details id="dictation-word-shortcuts">` mặc định đóng ở cuối màn; cập nhật phím đơn ở nhánh `feat/dictation-word-keys-plain`): mặc định đều là **phím đơn** — Nghe lại `Enter` (chỉ chạy khi chưa trả lời, không submit form), Sao ô 1–4 `1` / `2` / `3` / `4`, Ẩn/Hiện chữ `↑` (`ArrowUp`), Đã thuộc `→` (`ArrowRight`), Bỏ qua / Từ kế tiếp `↓` (`ArrowDown`). Cho phép gán **phím đơn** thuộc danh sách an toàn không xuất hiện trong từ tiếng Anh (`0`–`9` hàng phím số, `Enter`, bốn mũi tên, `/` `\` `;` `[` `]` `=` `` ` ``) **hoặc** tổ hợp có `Ctrl`/`Alt` (như `Alt + W`, `Ctrl + Enter`). Từ chối phím chữ đơn `A`–`Z` (tránh gõ lẫn vào ô), phím `Space`/`Tab`/`Backspace`/`Delete`/`Escape`/`Home`/`End`/`PageUp`/`PageDown`/`'`/`-`/`,`/`.` làm phím đơn, `Shift` + phím không có `Ctrl`/`Alt`, phím trùng và phím trình duyệt/F-key. Quy tắc focus: **phím đơn** chỉ chạy khi con trỏ ở `#dictation-practice-input` hoặc không focus control nào (`document.body`), không chạy khi focus ở `<button>`/`<a>`/`<summary>`/`<select>`/ô khác (để `Enter`/mũi tên trên nút vẫn hoạt động chuẩn); tổ hợp `Ctrl`/`Alt` giữ quy tắc cũ (chạy cả khi focus ở nút, trừ ô nhập khác). Khớp theo `event.code` cho chữ/số/dấu câu và `event.key` cho Enter/mũi tên; phím đơn đòi đúng không có `Ctrl`/`Alt`/`Shift`/`Meta` (`Shift+1` không khớp `1`); bỏ qua `isComposing`, `repeat`, `metaKey`; sự kiện bộ gõ `key === 'Process'` khi không soạn chữ vẫn khớp theo `event.code` nhưng chỉ cho `Digit0`–`Digit9`, `Enter`, mũi tên (từ nhánh `fix/dictation-word-keys-capture`) và gọi `preventDefault()` khi khớp. Hiển thị phím hiện tại trong `<kbd>` và `title` từng nút (`PromptCard` thêm prop tùy chọn `replayTitle`, `SkipButton` thêm prop tùy chọn `title` tương thích ngược). Lưu riêng thiết bị ở khóa mới `vocabmaster_dictation_word_keys_v2` (không đọc khóa cũ `vocabmaster_dictation_word_keys`, xóa khóa cũ best-effort khi ghi; dữ liệu hỏng/thiếu/trùng tự quay về mặc định không đụng nhau; không đồng bộ, không backup). Chưa kiểm tra trên điện thoại thật, Mac, Safari, Firefox.
  - **Cách đổi phím** (nhánh `fix/dictation-word-keys-capture`, 02/12/2026, chưa ghép `main`): bấm **Đổi** → dưới dòng đó hiện chữ "Nhấn MỘT phím (số, mũi tên, Enter, / ; [ ] \ = `) — không cần Ctrl/Alt. Esc để hủy." và **hàng nút phím** (`#dictation-shortcut-choices-<id>`, `data-shortcut-choice`, 22 phím `PLAIN_KEY_CHOICES`, mỗi nút ≥ 44 px); bấm nút là gán ngay. Phím đang dùng cho chức năng khác thì nút bị tắt, ghi "đang dùng cho <tên>". Vẫn nhấn phím thật được (kể cả `Ctrl`/`Alt` như cũ, cùng danh sách cấm và kiểm tra trùng). Phím bị từ chối: lỗi `#dictation-shortcut-error` (`role="alert"`) hiện **ngay trong dòng đang đổi**, nói cách làm đúng; vẫn ở chế độ đổi. `Tab` và `Enter`/`Space` trên một nút trong hàng phím không bị bắt (dùng được bằng bàn phím). Bộ gõ: ở chế độ đổi, sự kiện `Process`/`isComposing` đọc phím từ `event.code`; không đọc được thì báo "Không đọc được phím này. Hãy chuyển bộ gõ sang tiếng Anh hoặc bấm vào một phím bên dưới." Đã kiểm tra bằng sự kiện giả `Process` + `code` trong Edge headless; **chưa thử với bộ gõ thật** (Unikey/EVKey/Telex của Windows), điện thoại thật, Mac, Safari, Firefox.

**Test:** `dictation-practice`, `dictation-word-keys` (Node), `dictation-word-practice-browser`.

## 12. Prompt cho AI (Thư viện bài → Sao lưu)

Cạnh nút "Sao chép prompt cho AI" có bộ chọn 4 mức độ khó **A1 | A2 | B1 | B2** (mặc định **A2**, lưu trên máy ở `vocabmaster_dictation_prompt_level`, không đồng bộ và không đưa vào bản sao `.json`). `src/utils/dictationAiPrompt.js` cung cấp `DICTATION_LEVELS`, `buildDictationAiPrompt(levelId)` (id lạ rơi về `A2`) và giữ `DICTATION_AI_PROMPT = buildDictationAiPrompt('A2')`. Nút "Sao chép prompt cho AI" chép đúng prompt của mức đang chọn và báo "Đã sao chép prompt.". Trình duyệt không cho chép (hoặc không có clipboard, ví dụ mở bằng http trên điện thoại) thì hiện ô chỉ đọc đã chọn sẵn để tự chép; đổi mức khi ô đang mở sẽ cập nhật nội dung ngay. Quy trình: Xuất Excel (mục 6) → gửi file kèm prompt này cho chatbot → dán khối kết quả `English sentence | Bản dịch tiếng Việt` vào "Nạp bài mới". App không gọi API AI và không tự kiểm tra câu mới có trùng câu cũ hay không.

**Test:** `dictation-ai-prompt` (Node), `dictation-ai-prompt-browser`.

## 13. Nạp bài nghe từ web khác (Nạp bài mới → "Prompt chuyển transcript", 01/12/2026 — mới sửa file, chưa commit/deploy)

Mục đích: lấy transcript của bài nghe ở website khác, nghe lại bằng giọng đọc và cách ôn của app. Transcript copy thẳng thường lẫn tên người nói (`Dr Baker:`, `Hannah:`) và dấu ngập ngừng `...`, nếu dán trực tiếp thì cách tách câu ở mục 4 sinh "câu" chỉ có tên người nói hoặc mảnh câu bắt đầu bằng `...`. Vì vậy AI làm sạch và trả JSON, app đọc JSON đúng từng câu.

- Quy trình: dán transcript vào ô "Nạp bài mới" → bấm **Prompt chuyển transcript** (`#dictation-copy-transcript-prompt`) → prompt được chép **kèm transcript đang có trong ô** (ô trống hoặc đang chứa JSON thì chép prompt với dòng `[Dán transcript vào đây]`) → dán vào chatbot → copy khối JSON AI trả về, dán đè vào ô → Thêm bài. Không có clipboard thì hiện ô chỉ đọc `#dictation-transcript-prompt` đã chọn sẵn.
- Prompt: `dictationAiPrompt.js::buildTranscriptPrompt(transcript)`. Yêu cầu giữ nguyên lời được nói; bỏ tên người nói, tiêu đề, mốc thời gian, ghi chú [music]; giữ cụm được đọc lên như "Tip two:"; bỏ tiếng ậm ừ (mm, uh, um) và `...`; mỗi phần tử một câu hoàn chỉnh; kèm dịch tiếng Việt và tên bài.
- Định dạng JSON: `{ "title": "…", "sentences": [ { "en": "…", "vi": "…" } ] }`. `dictationParse.js::parseLessonInput` còn nhận: mảng trần, chuỗi thay cho object, khóa `english`/`vietnamese`/`sentence`/`text`/`translation`, `items`/`lines` thay cho `sentences`, `{ "lessons": [một bài] }`, khối ```` ```json ```` có chữ thừa trước/sau, dấu phẩy thừa và nháy cong. JSON hỏng thì báo lỗi, không nạp như văn bản thường. Nhiều bài trong `lessons` thì báo lỗi (mỗi lần một bài).
- Nhận diện JSON (`isJsonLessonInput`): ô bắt đầu bằng `{`, bằng `[` theo sau là `{`/`"`/`]`, có khối code chứa JSON, hoặc có khóa `"sentences"`/`"items"`/`"lines"`. Transcript thường như `[Music] Hello.` vẫn đọc như văn bản.
- Tên bài: ô "Tên bài" nếu có nhập; nếu trống thì dùng `title` trong JSON (cắt còn 120 ký tự). Dòng xem trước ghi "JSON: Sẽ tạo N câu… Tên bài: “…”".
- Không đổi mô hình dữ liệu, đồng bộ hay bản sao `.json`: bài tạo ra giống hệt bài dán tay. App vẫn không gọi API AI.

**Test:** `dictation-transcript` (Node). Đã kiểm tra thêm bằng cách render `DictationLibrary` trong jsdom (dán transcript → chép prompt kèm transcript → dán JSON → Thêm bài; nhánh không có clipboard). **Chưa** có test trình duyệt Playwright cho nút mới, chưa thử trên chatbot thật.

## 14. Nhập từ vào "Từ đã lưu" từ JSON của AI (01/12/2026 — mới sửa file, chưa commit/deploy)

Mục đích: dùng prompt "AI Words" của VSTEP Owl (lưu từ khi nghe chép ở VSTEP Owl), nhưng dán JSON AI trả về vào web này.

- Vị trí: Dictation → Từ đã lưu → **Danh sách** → nút **Nhập từ (JSON từ AI)** (`#dictation-word-import-open`) mở ô dán `#dictation-word-import-text`, nút `#dictation-word-import-save`.
- `src/utils/dictationWordImport.js::parseWordImport(text)`: nhận mảng JSON kiểu VSTEP Owl `[{ "vocabulary": "tip", "viWord": …, "quiz": …, "collocations": … }]` và **chỉ lấy `vocabulary`** (Từ đã lưu cố ý chỉ là danh sách từ tiếng Anh; nghĩa, ví dụ, phiên âm, quiz, collocations… bị bỏ qua). Cũng nhận: chuỗi, khóa `word`/`english`/`term`/`phrase`, `{ "words": [...] }`, khối ```` ```json ````, chữ thừa quanh mảng, dấu phẩy thừa, nháy cong; không phải JSON thì tách theo dấu phẩy / chấm phẩy / xuống dòng. Bỏ dấu câu đầu/cuối (`displayWord`), bỏ trùng theo `normalizeWord`. JSON hỏng hoặc không có `vocabulary` thì báo lỗi. Tối đa 500 từ/lần.
- Lưu: `dictationModel.js::saveWords` + `useDictationStore().importWords(list)` lưu cả danh sách trong **một** lần ghi; từ đã có (kể cả khác hoa/thường) được đếm "đã có", không ghi đè. Đồng bộ như lưu từ bằng tay. Cụm nhiều từ (vd "go to bed") được lưu nguyên cụm.

**Test:** `dictation-word-import` (Node). Đã render `DictationWords` + `useDictationStore` thật trong jsdom: dán 8 mục JSON → lưu 8 từ vào `vocabmaster_dictation_data`, dán lại → "0 mới, 8 đã có". **Chưa** có test Playwright, chưa thử với JSON thật từ chatbot.

## 15. Level L1–L5 và dấu sao cho "Từ đã lưu" (02/12/2026 — nhánh `feat/dictation-level-star`, chưa ghép `main`, chưa deploy)

Chỉ áp dụng cho **từ đã lưu** của Dictation; câu/bài không đổi. Kho Vocabulary (`useVocabStore.js`) không bị sửa.

- **Luật level** (`dictationModel.js::nextWordLevel` / `recordWordLevel`): ngưỡng chép từ Vocabulary `{1:2, 2:4, 3:8, 4:15}` (`WORD_LEVEL_UP_THRESHOLD`). Đúng → streak +1, đạt ngưỡng thì lên một cấp và streak về 0; L5 đúng chỉ tăng streak. Sai → giảm một cấp (tối thiểu L1), streak về 0. Ghi `levelAt = max(now, levelAt cũ + 1)`, không đụng `updatedAt`.
- Chỉ **Dictation → Từ đã lưu → Luyện nghe** đổi level: `store.recordWordListen(id, đúng/sai, { level: true })` ghi bộ đếm `listen` và level trong **một** lần ghi. Nguồn "Từ chép chính tả" của tab Listening vẫn gọi `recordWordListen(id, đúng/sai)` không có tùy chọn → chỉ cộng bộ đếm như trước (mục 9).
- **Sao** (`toggleWordHard`): bật/tắt `hardMarked`, ghi `hardAt` mới. Bỏ sao lưu `hardMarked:false` (không xoá trường) để sao cũ ở thiết bị khác không sống lại.
- **Giao diện:** Luyện nghe có hàng chip `All Levels (n) · L1 New · L2 Familiar · L3 Learning · L4 Proficient · L5 Mastered` (`#dictation-practice-level-all|1..5`, số đếm trên toàn bộ từ đã lưu) và công tắc "Chỉ từ khó ⭐" (`#dictation-practice-hard`). Pool = giao của level, sao, "hay nghe sai", "Chưa luyện" (`dictationPractice.js::filterPracticeWords`, số đếm ở `practiceFilterOptions`); `resetKey` gồm cả bốn bộ lọc. Sau khi trả lời, khung kết quả hiện badge `L{n}` (`#dictation-practice-level-badge`, level đã cập nhật) và nút sao (`#dictation-practice-star`); trước khi trả lời không hiện để không lộ đáp án. Danh sách: mỗi thẻ có badge `L{n}` và nút sao (`aria-pressed`, `aria-label` "Đánh dấu từ khó: …"/"Bỏ đánh dấu từ khó: …"). Chip/công tắc/nút sao cao ≥ 44 px trên điện thoại, chữ 14 px.
- **Đồng bộ:** `validateDictationWord`/`mergeDictationWord` và `dictValidateWord`/`dictMergeWord` cập nhật giống hệt nhau (mục 5). Validate: `level` nguyên 1..5, `currentStreak` nguyên ≥ 0, `levelAt`/`hardAt` là thời gian hợp lệ, `hardMarked` boolean; đều tùy chọn. **Không** đổi `DICT_COLS`, tiêu đề/thứ tự cột, tên tab, `DICT_SCHEMA` (=1): trường mới nằm trong cột JSON cuối.

### Việc phải làm khi triển khai (KHÔNG tự động)

1. **Trước khi ghép nhánh vào `main`:** mở dự án Apps Script Dictation, dán lại **toàn bộ** `dictation-apps-script.js`, Triển khai → Quản lý triển khai → sửa → **Phiên bản mới** (giữ nguyên URL). Apps Script cũ không biết các trường mới nên sẽ cắt mất level/sao khi lưu (dữ liệu không hỏng nhưng level/sao không lên Sheet, và web sẽ đẩy lại mỗi lần đồng bộ).
2. Ghép/deploy web.
3. **Ctrl+F5 trên mọi thiết bị/tab.** Tab cũ chưa tải lại gửi bản thiếu level/sao; Apps Script mới thấy bản gửi lên thiếu dữ liệu đang có trên Sheet và trả **conflict** (an toàn, không mất dữ liệu) cho đến khi tải lại trang.

**Test:** Node `dictation-level-star` (luật level kể cả ngưỡng/L1 sai/L5 đúng; gộp hai thiết bị; bản cũ thiếu trường; bỏ sao rồi gộp với bản có sao cũ; lưu lại từ đã xoá; validate; hàm lọc; so sánh từng kết quả gộp/validate với `dictation-apps-script.js` thật nạp trong VM; backend giữ trường mới và từ chối bản thiếu). Trình duyệt `dictation-level-star-browser` (chip level, công tắc sao, L1→L2 sau 2 lần đúng, sai giảm cấp, sao ở Luyện nghe và Danh sách, tải lại vẫn giữ, chip/công tắc ≥ 44 px ở 375 px). **Chưa kiểm tra:** đồng bộ thật với Google Sheet (chỉ mô phỏng), điện thoại thật.
