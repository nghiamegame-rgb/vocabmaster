# VocabMaster — Trạng thái dự án (bàn giao cho AI/agent phiên sau)

**Cập nhật lần cuối: 2026-11-26 ~01:50 (giờ Việt Nam).** File này mô tả tình hình *hiện tại* của dự án sau các phiên làm việc dài (24/11, đêm 24→25/11 và 25/11 chiều–đêm). Nếu nó mâu thuẫn với `docs/HANDOFF.md`, `docs/PROJECT_CONTEXT.md` hay `docs/QUIZ-FEEDBACK.md`, **file này và mã nguồn thật thắng** (các file kia có chỗ đã cũ, xem mục 11).

## 0. Người dùng và cách làm việc

- Chủ dự án tên **Nghĩa**, **không phải lập trình viên**, giao tiếp **tiếng Việt**. Giải thích ngắn, từng bước đơn giản, đưa lệnh chép-dán được. Tránh thuật ngữ nếu không cần.
- Web là SPA học tiếng Anh "VocabMaster" (thư mục `C:\web toiec`, tên package `web-toiec`). Mục tiêu học hiện tại là **VSTEP**: prompt Grammar cố định **VSTEP B1, khoảng 5,0–5,5 điểm**, không còn nút chọn mức (mục 33; trước đó là B1 / B1+ / B1–B2 ở mục 31), Smart Quiz (kể cả Structures) vẫn **B1–B2** (chữ "TOEIC" chỉ còn ở dữ liệu cũ).
- Quy trình quen thuộc: AI (Claude Code hoặc Gemini) sửa mã **trên một nhánh** và push nhánh đó → người dùng tự **ghép nhánh vào `main` và push** bằng terminal → Vercel tự deploy `main`. Không tự merge/push/deploy `main` nếu người dùng chưa bảo.
- Với việc lớn, Claude (trong chat) viết **prompt cho Claude Code** (chia 2–3 giai đoạn, nhánh riêng `feat/...`, có mục "KHÔNG ĐƯỢC ĐỤNG"); người dùng gửi cho Claude Code rồi dán báo cáo lại; Claude (chat) kiểm tra bản chạy thật bằng trình duyệt tích hợp. Skill `vocabmaster-deploy` có sẵn cho việc triển khai Vercel/Apps Script.
- Người dùng cho phép Claude thao tác Vercel/Google Sheet/Apps Script thay mình bằng trình duyệt (đã đăng nhập sẵn), **trừ việc gõ secret/mật khẩu: người dùng tự dán** (đã làm với secret Dictation). Người dùng muốn ghi chú tiến độ nằm trong các file `.md` của thư mục dự án để AI/agent phiên sau đọc tiếp.

## 1. Tóm tắt trong một phút

- Web đang chạy production trên **Vercel** (tự deploy từ nhánh `main` của repo GitHub `nghiamegame-rgb/vocabmaster`, repo private) và đồng bộ dữ liệu qua **Google Apps Script + Google Sheets**.
- Ngày 24/11 đã hoàn thành và ghép vào `main`: (1) 17 mục sửa lỗi theo báo cáo phân tích; (2) triển khai Vercel + Apps Script; (3) nâng cấp giao diện "Midnight Indigo & Glass Slate" kèm hiệu ứng; (4) Smart Quiz Multiple Choice tự đọc từ đúng và hiện ảnh; (5) chuyển khung ảnh vào trong thẻ câu hỏi; (6) Grammar → Ôn tập giữ trạng thái "Hiện ghi chú" khi sang câu tiếp.
- Không có việc dở dang về mã. Việc còn mở chủ yếu là việc người dùng tự làm (mục 9) và vài điều chưa được xác minh (mục 10).
- **Ngày 25/11 (đã ghép vào `main`, đã push, người dùng báo web chạy chuẩn):** nút "Tự mở bàn phím" ở Listening và chip thông báo đồng bộ trong thanh menu (mục 3a); phân tích quy mô/chi phí khi lên ~5.000 từ (mục 14).
- **Ngày 25/11 (chiều → đêm): toàn bộ phần Dictation đã ghép vào `main`, đã push và đang chạy trên production (kiểm tra 26/11 ~01:45).** Bốn nhánh `feat/dictation`, `feat/voice-picker`, `feat/export-sentences-only`, `feat/dictation-word-listening` → `main` = `origin/main` = `652765f`. Vercel: bản Production mới nhất là `652765f` ("Dictation: nút Sao chép prompt cho AI"), trạng thái **Ready** (mục 2). Gồm: tab **Dictation** (mục 3b), chọn giọng đọc + Chế độ thi (3c), file Excel chỉ chứa câu tiếng Anh (16), luyện nghe từ đã lưu trong Dictation + nút sao chép prompt cho AI (17).
- **Dictation đã được cài đặt đồng bộ Google Sheet thật (25/11 tối)** theo `docs/DICTATION-SETUP.md`: Sheet "VocabMaster - Dictation", Apps Script "VocabMaster - Dictation Backend" (Web app, deployment "Dictation v1"), Script Property `DICTATION_SYNC_SECRET`, 2 biến Vercel `DICTATION_APPS_SCRIPT_URL` + `DICTATION_SYNC_SECRET` (Production, loại Secret). Production hiện dòng "Đã đồng bộ với Google Sheet." và Sheet đã nhận bản ghi thật. Chi tiết và bằng chứng: mục 18. **Secret và URL Web app không ghi trong tài liệu.**
- **Gợi ý bắt đầu ngày mai:** xem mục 15. Chưa có việc nào được người dùng giao sẵn.

- **Flashcard đã bị xóa, thay bằng game "Ghép cặp" (tab `match`)** — chưa commit (xem AGENTS.md và PROJECT_CONTEXT). Các mục lịch sử bên dưới còn nhắc Flashcard là ảnh chụp thời điểm cũ.

## 2. Trạng thái git và triển khai

**Hiện tại (đọc từ `.git/logs/HEAD` và trang Vercel, 26/11 ~01:45):** `main` = `origin/main` = `652765f`, nhánh đang đứng là `main`. Chuỗi trên `main` hôm 25/11: `f4e19dd` → `98b5ba3` (FF `feat/dictation`, 20:50: commit `054b013`, `18bd71c`, `743efbc`, `6c5b7c0`, `98b5ba3`) → `d549392` (FF `feat/voice-picker`: `2ba7806`, `d549392`) → `ab94f57` (**merge commit** `feat/export-sentences-only`: `173b6a5`, `b656550`; 21:39) → `652765f` (FF `feat/dictation-word-listening`, ~22:18: `ac2a019`, `652765f`). Cả bốn nhánh Dictation đã vào `main`, có thể xóa (không bắt buộc).

**Vercel (Deployments, đọc 26/11 ~01:45 bằng trình duyệt tích hợp đã đăng nhập):** các bản **Production** từ nhánh `main` đều **Ready**: `652765f`, `ab94f57`, `98b5ba3`, `f4e19dd`, `99a25d6`, … Domain production: `vocabmaster-kappa.vercel.app`. Bản Preview cho từng nhánh `feat/*` cũng có. Dự án Vercel: `1thanhvien/vocabmaster`.

Bảng dưới là **ảnh chụp cũ lúc ~01:15 ngày 25/11 (chỉ để tham khảo lịch sử; hash `main` đã đổi, xem đoạn trên)**:

| Mục | Giá trị |
|---|---|
| Nhánh hiện tại | `main` |
| `main` = `origin/main` | `f4e19dd` — ghép kiểu **fast-forward** (không có merge commit) lúc 01:04 ngày 25/11 và đã push. Gồm 3 commit: `f19518e` (nút Tự mở bàn phím), `576ed98` (chip đồng bộ), `f4e19dd` (tài liệu) |
| Các merge trước đó trên `main` | `99a25d6` (fix/review-notes-persist, 00:01 ngày 25/11) · `8bffdbd` (fix/quiz-image-slot, 23:24) · `e0028c8` (feat/quiz-feedback, 23:06) · `70c0cc4` (fix/audit-2026-11, 18:16 ngày 24/11) |
| Nhánh phụ | Đã ghép vào `main` (theo reflog): `feat/quiz-feedback` (đã chứa `feat/theme-animation`), `fix/quiz-image-slot`, `fix/review-notes-persist`, `fix/listening-autofocus-sync-toast`, `fix/audit-2026-11` (đầu nhánh hiện `b78928a`; chưa đối chiếu có commit nào sau merge `70c0cc4` hay không). `feature/toeic-grammar` là nhánh cũ (merge ngày 02/11): bản local `a87d6be` khác bản `origin` `4a4aff0` — **đừng xóa hay force-push khi chưa kiểm tra**. Tham chiếu git nằm trong `.git/packed-refs` (file `refs/heads/main` loose có thể không tồn tại — bình thường). Các nhánh đã ghép có thể xóa, không bắt buộc |

**Cảnh báo trung thực:**
- Trạng thái "Ready" của Vercel **đã được kiểm tra độc lập ngày 26/11** (xem đoạn trên). Người dùng cũng báo web chạy ổn sau mỗi lần ghép (ảnh chụp màn hình tab Dictation, Từ đã lưu, Thư viện bài trên production). Chưa có ai báo đã thử riêng trên **điện thoại thật** (mục 10).
- Tài liệu: các commit tài liệu của Claude Code đã vào `main` (tới `652765f`). **Bản cập nhật tài liệu 26/11 (Claude chat ghi thẳng vào file, gồm file này, `docs/HANDOFF.md`, `docs/DICTATION.md`, `docs/DICTATION-SETUP.md`) có thể chưa commit** — chạy `git status`; nếu các file đó hiện "modified" thì `git add docs` → `git commit -m "Docs: cập nhật trạng thái dự án 26/11"` → `git push origin main`. Nên commit trước khi ghép nhánh mới, vì nhánh của Claude Code cũng sửa `TRANG-THAI-DU-AN.md` và Git sẽ chặn ghép nếu file đang sửa dở chưa commit.
- Thư mục làm việc có thể hiện `src/components/Grammar.jsx` bị sửa "ảo" (BOM/xuống dòng, xem mục 7). Không phải thay đổi thật.

## 3. Những gì đã làm ngày 24/11 (theo thứ tự)

1. **Báo cáo phân tích web** → `docs/BAO-CAO-PHAN-TICH-WEB.md` (đã gắn quyết định của người dùng cho 3 mục còn lại).
2. **17 mục sửa lỗi** (nhánh `fix/audit-2026-11`, đã ghép): bảo mật proxy Grammar (secret bắt buộc), sheet `Review` cho tiến độ ôn, tombstone khi bỏ lưu câu, store Grammar mount ở `App`, `ErrorBoundary`, kiểm tra `answerIndex` của Smart Quiz, `WordInitialTile` thay ảnh Unsplash, v.v. Chi tiết: `docs/BAO-CAO-SUA-LOI.md` và HANDOFF mục 17.
3. **Triển khai**: Vercel (env `GRAMMAR_SYNC_SECRET`, `GRAMMAR_APPS_SCRIPT_URL`) và Apps Script Grammar (Script Property `GRAMMAR_SYNC_SECRET`, đã deploy "Version 7"); sheet `Review`/`ReviewBackup` tạo ra, `Meta!B1` = `migrated-to-Review-sheet`. Chi tiết quy trình ở HANDOFF mục 17.
4. **Theme + animation** (`feat/theme-animation`, do Gemini làm, mình đã duyệt diff): xem `docs/THEME-ANIMATION.md`.
5. **Smart Quiz đọc từ + hiện ảnh** (`feat/quiz-feedback`): xem mục 4.
6. **Chuyển khung ảnh quiz** vào trong thẻ câu hỏi (`fix/quiz-image-slot`): người dùng thấy ảnh nổi giữa màn hình che đáp án nên đổi.
7. **Giữ "Hiện ghi chú" khi sang câu** ở Grammar → Ôn tập (`fix/review-notes-persist`): xem mục 5.

## 3a. Việc ngày 25/11 — nhánh `fix/listening-autofocus-sync-toast`

Tách từ `main` `99a25d6`. **Đã ghép vào `main` (fast-forward → `f4e19dd`) và push lúc 01:04 ngày 25/11**; Vercel đã deploy và người dùng báo web chạy chuẩn.

1. **Listening — nút "Tự mở bàn phím: Bật/Tắt"** (commit `f19518e`): nằm cạnh thanh thống kê đầu tab, icon `Keyboard`, `aria-pressed`, `title` giải thích.
   - Tắt: sang từ mới không gọi `focus()` (bàn phím điện thoại không tự bật); ô gõ vẫn hiện, chạm vào vẫn gõ được. Chuyển sang tắt thì `blur()` ô gõ; chuyển sang bật thì focus ngay.
   - Mặc định: màn cảm ứng (`matchMedia('(pointer: coarse)')`) **tắt**, máy tính **bật**; lựa chọn đã lưu thắng mặc định.
   - Lưu ở khóa riêng `vocabmaster_listening_autofocus` (`'on'`/`'off'`), bọc try/catch; **không** thuộc words/stats, không đồng bộ cloud, không vào backup. Logic thuần: `src/utils/listeningPrefs.js`.
   - Không đổi: tự phát âm, Replay, auto-submit, chấm điểm, L1–L5, bộ lọc, tự chuyển câu.
   - **Smart Quiz → Listening & Typing** (`Quiz.jsx`, effect "Reset dictation state") **cũng tự focus** ô `#dictation-input` sau 80 ms mỗi câu mới, không có nút tắt. Chưa sửa (người dùng chỉ yêu cầu kiểm tra).
2. **Thanh menu — chip thông báo đồng bộ** (commit `576ed98`): bỏ khung nổi `fixed top-[72px]` giữa màn hình. Câu thông báo (giữ nguyên chữ và quy tắc hiện/ẩn, `push_error` ưu tiên) giờ là chip `text-xs` một dòng, `truncate`, ngay bên trái PushIndicator/nút Sync.
   - Hiện từ `md` (768 px). Dưới `md` cùng phần tử là `role="status" aria-live="polite"` dạng `sr-only`; nút Sync có `title` chứa câu thông báo.
   - **Sửa kèm lỗi có sẵn:** ở 640–1023 px hàng menu đã tràn ngang (768 px tràn ~200 px, nút Sync bị đẩy ra ngoài màn hình). Giờ chữ trên tab chỉ hiện từ `lg` (1024 px), chữ "VocabMaster" cạnh logo chỉ hiện từ `xl` (1280 px); tab có `shrink-0 whitespace-nowrap` nên không co/nhảy khi chip hiện. Ở 1024 px chip bị cắt chữ (rê chuột để xem đủ câu).
   - Không đổi trạng thái đồng bộ riêng của Grammar và khối lỗi chi tiết trong `App.jsx`.
3. **Test mới:** `listening-prefs.test.js`, `navbar-sync-chip.test.js` (Node); `listening-autofocus-browser.test.js`, `navbar-sync-chip-browser.test.js` (trình duyệt). Không phải sửa test cũ nào (`vocab-quota-browser` vẫn tìm thấy chữ "Vocabulary synced successfully!" trong chip).

## 3b. Việc ngày 25/11 (chiều) — nhánh `feat/dictation` (đã ghép vào `main`)

Tách từ `main` `f4e19dd`; 3 commit mã + 1 commit tài liệu. Chi tiết kỹ thuật: [DICTATION.md](DICTATION.md).

1. **Tab Dictation** (commit `054b013`): 3 mục Luyện nghe · Từ đã lưu · Thư viện bài; chip từ mở khi gõ đúng, lưu từ bằng bookmark, lưới câu, phím tắt (Enter, Ctrl+Enter, Shift+Enter, Ctrl+↑/↓, Ctrl+/), tốc độ 0.75/1/1.25×, nút "Tự mở bàn phím" dùng chung với Listening. Kho riêng `vocabmaster_dictation_*`, xoá = tombstone. Thanh menu có 7 tab: **chữ trên tab giờ chỉ hiện từ 1280 px** (trước là 1024 px) và lề tab hẹp hơn dưới 360 px để không tràn.
2. **Đồng bộ Google Sheet** (commit `18bd71c`): `dictation-apps-script.js` (dự án Apps Script + Sheet riêng, tab "Từ vựng", "Câu hoàn chỉnh", "Meta", "Sao lưu"), proxy `api/dictation-sync.js` (env `DICTATION_APPS_SCRIPT_URL`, `DICTATION_SYNC_SECRET`), trạng thái trong tab, xuất Excel 2 sheet, bản sao .json. **Đã cài đặt thật ngày 25/11 tối** (mục 18); trên production dòng trạng thái hiện "Đã đồng bộ với Google Sheet.". Nếu một bản deploy thiếu 2 biến Vercel thì tab báo "Chưa cài đặt đồng bộ".
3. **Listening** (commit `743efbc`): chọn "Nguồn: Từ vựng chính | Từ chép chính tả"; nguồn mới ẩn bộ lọc Level/Type/Khó/Due, đọc từ đơn, gõ lại, "Chỉ từ hay sai"; chỉ cộng bộ đếm nghe trên từ Dictation, không đụng Vocabulary/L1–L5.
4. Bundle chính 509 → 529 kB (gzip 152 → 159 kB); tab Dictation và phần nghe từ Dictation là chunk tải lười riêng (35 kB + 5 kB).

## 3c. Việc ngày 25/11 (tối) — nhánh `feat/voice-picker` (đã vào `main`)

Tách từ `main` `98b5ba3`. **Đã ghép vào `main` (fast-forward `d549392`) và deploy cùng `ab94f57`.** Chi tiết: [DICTATION.md](DICTATION.md) mục 10.

- Nút "Giọng đọc" (Dictation và Listening): danh sách giọng tiếng Anh của máy (tên + accent, Natural/Online lên đầu), "Nghe thử", thanh tốc độ 0.8–1.1 (mặc định 0.9), công tắc "Chế độ thi".
- Chế độ thi: mỗi câu/mỗi lượt nghe mới một giọng khác giọng trước; nghe lại giữ giọng; tốc độ lệch ±0.05; ưu tiên Mỹ/Anh/Úc/Canada/Ấn Độ, bỏ giọng "đồ chơi" của Apple. Không đổi pitch. Dùng Google dự phòng thì bỏ qua và có ghi chú.
- Lưu ở `vocabmaster_voice_prefs` (theo `voiceURI` + tên), chỉ trên máy, không đồng bộ.
- `playAudio` thêm tuỳ chọn `voice`; các chỗ gọi cũ (Flashcard, Vocabulary, Smart Quiz) không đổi.

## 4. Smart Quiz — phản hồi sau khi chọn đáp án

Chỉ áp dụng cho **Multiple Choice của từ vựng** (không áp dụng Listening & Typing, không áp dụng Structures).

- Khi bấm đáp án (đúng hay sai đều vậy) → màu xanh/đỏ như cũ **và** tự đọc to `q.wordEnglish` **và** hiện ảnh của từ (`wordObj.imageUrl`; không có ảnh/ảnh lỗi → `WordInitialTile` chữ cái đầu).
- Khung ảnh nằm ở **cột phải của thẻ câu hỏi**, giữ chỗ từ đầu câu (không làm layout nhảy), **không hiện đáp án trước khi trả lời**.
- Sang câu mới khi đồng thời: đã qua ≥ `FEEDBACK_MIN_MS` (1800 ms) **và** đọc xong **và** ảnh hiện ≥ `FEEDBACK_IMAGE_MS` (1000 ms); trần an toàn `FEEDBACK_MAX_MS` (4000 ms) nếu máy không báo đọc xong. Ba hằng số ở đầu `src/components/Quiz.jsx`.
- Logic thời gian là hàm thuần `evaluateFeedbackAdvance` trong `src/utils/quizFeedback.js` (có test Node).
- Ảnh được preload khi câu hỏi hiện ra; giọng đọc bị hủy khi sang câu/hết bài/đổi tab.
- Chấm điểm, cảnh báo sai lần đầu, lên/xuống cấp L1–L5 **không đổi**.
- `docs/QUIZ-FEEDBACK.md` còn mô tả ảnh là "khung nổi `position: fixed` giữa-dưới"; **điều đó đã cũ**, hiện là ô trong thẻ câu hỏi.

## 5. Grammar → Ôn tập — giữ trạng thái "Hiện ghi chú"

- `GrammarReview` giữ state `notesShown` (mặc định `false`, reset về `false` khi bắt đầu phiên ôn mới trong `start()`).
- Truyền xuống qua `hideNotesInitially={!notesShown}` và `onNotesShownChange={setNotesShown}` → `GrammarSentenceCard` (trong `GrammarAnalysis.jsx`) → `UnderlinedSentence`. Bấm "Hiện/Ẩn ghi chú" cập nhật cả state cục bộ lẫn state cha; sang câu tiếp thì giữ nguyên lựa chọn.
- **"Hiện phân tích" cố ý vẫn reset mỗi câu** (người dùng chưa yêu cầu giữ).
- Trạng thái chỉ sống trong phiên ôn, **không lưu qua lần mở sau** (không dùng localStorage).
- Test cũ `sentence-notes-browser.test.js` từng khẳng định "ghi chú ẩn sau Câu tiếp"; đã sửa theo hành vi mới. Test mới: `grammar-review-notes-persist-browser.test.js`.

## 6. Kiến trúc nhanh (chi tiết ở AGENTS.md và PROJECT_CONTEXT)

- **Stack**: React 19, Vite 8, Tailwind CSS 4 (token trong `src/index.css`, khối `@theme`), lucide-react, oxlint, write-excel-file. JavaScript/JSX, không TypeScript, không router (đổi tab bằng state trong `src/App.jsx`).
- **Vercel Functions**: `api/vocab-sync.js`, `api/grammar-sync.js` (proxy tới Apps Script, giấu secret phía server). Frontend gọi đường dẫn tương đối `/api/vocab-sync`, `/api/grammar-sync`.
- **Apps Script** (mã trong repo, bản chạy thật có thể khác): `google-apps-script.js` (Vocabulary), `grammar-apps-script.js` (Grammar + Structures).
- **Ba kho dữ liệu tách biệt**, không chuyển trạng thái học giữa chúng:
  - *Vocabulary*: LocalStorage `vocabmaster_words/stats` + IndexedDB backup; sync kiểu generation/revision/tombstone, three-way merge.
  - *Câu Grammar*: khóa `vocabmaster_grammar_*`; sync CAS theo revision, tiến độ ôn ở sheet `Review`.
  - *Structures*: khóa `vocabmaster_grammar_structures`; event-sourced, chung endpoint Grammar nhưng khác scope/revision.
- **Smart Quiz / Grammar không gọi API AI**: tạo prompt, người dùng dán JSON AI trả về, app kiểm tra dữ liệu.
- **Theme**: bảng màu "Midnight Indigo & Glass Slate" (nền `#070b14`/`#0d1424`/`#131d33`/`#1b2844`, nhấn indigo `#6366f1` và violet `#8b5cf6`). Hiệu ứng chỉ bằng CSS (transform/opacity, 160–280 ms) và tôn trọng `prefers-reduced-motion`. Class tiện ích: `vm-page-enter`, `vm-btn`, `vm-card-interactive`, `vm-scale-in`, `vm-toast-enter`, `vm-feedback-in`, `vm-skeleton`, `progress-fill`.

## 7. Cạm bẫy đã gặp (đọc trước khi sửa)

- **PowerShell chặn `npm`**: dùng `npm.cmd` (ví dụ `npm.cmd run dev`, `npm.cmd test`, `npm.cmd run build`) hoặc mở cmd.exe. Không khuyên người dùng đổi chính sách thực thi. `git` chạy bình thường.
- **`Grammar.jsx` có BOM ở đầu trong bản đã commit.** Trên Windows (autocrlf) thư mục làm việc hay hiện file này "đã sửa" chỉ vì BOM/CRLF. Trước khi `git checkout`/merge nếu bị chặn: `git restore src/components/Grammar.jsx`. Đừng "sửa" BOM trong commit nếu không có lý do.
- **`npm run dev` (Vite thuần) không có `/api`** và LocalStorage trống theo từng origin → Smart Quiz ở `localhost` không có dữ liệu, sync báo lỗi vô hại. Muốn thấy dữ liệu thật phải xem bản Vercel (preview hoặc production). Trình duyệt tích hợp của Claude không mở được `localhost`.
- **Thanh menu gần kín chỗ**: từ 25/11 (nhánh `feat/dictation`) có 7 tab; chữ trên tab chỉ hiện từ `xl` (1280 px), dưới 360 px lề tab là `px-1`. Thêm tab hay chữ vào navbar thì chạy lại `navbar-sync-chip-browser` (đo tràn ngang ở 1280/1024/768/640/375/320 px).
- **Python cho test Excel**: `grammar-export` và `grammar-export-browser` gọi lệnh `python`. Ngày 25/11 lệnh `python` trên máy trỏ vào lối tắt Microsoft Store (chưa cài) nên hai test này hỏng vì môi trường; Python thật cài qua `uv` (`py` chạy được). Khi chạy test, thêm thư mục của `py -c "import sys,os;print(os.path.dirname(sys.executable))"` vào đầu PATH.
- **Listening tự focus ô gõ (khi bật) sẽ cuộn trang** tới ô gõ; test đo bố cục cần `scrollTo(0, 0)` trước.
- **Phần lõi Listening dùng chung** (`src/components/listening/`): đổi `useListeningGame`/`ListeningParts` là đổi cả Listening Review lẫn Dictation → Từ đã lưu; chạy `listening-autofocus-browser`, `voice-settings-browser`, `vocab-star-browser`, `dictation-word-practice-browser`. Vòng chơi phân biệt bằng `round.key`, không có thì bằng id từ đúng (Listening giữ cách cũ).
- **Đọc giọng**: Dictation/Listening gọi `speakWithSettings` (`voiceSpeech.js`); chỗ khác gọi thẳng `playAudio` và phải giữ nguyên hành vi (giọng en-US mặc định, 0.9). `speechSynthesis` giả trong test cũ không có `addEventListener`; `audio.js` chỉ dùng `onvoiceschanged` (một chủ sở hữu) — muốn nghe thay đổi thì `subscribeVoices`.
- **`.vm-page-enter` dùng `transform`**, nên phần tử `position: fixed` bên trong sẽ neo theo nó chứ không theo cửa sổ. Đây là lý do overlay quiz bị lệch trên điện thoại và đã bỏ overlay.
- **Không đổi layout/DOM của khối gạch chân và ghi chú Grammar**: `sentenceGeometry.js`, `UnderlinedSentence.jsx`, `SentenceNoteEditor.jsx`, `UnderlineToolbar.jsx`, `GrammarReadingNotes.jsx` đo hình học DOM thật; chỉ sửa logic/state, không đổi cấu trúc.
- Ảnh Unsplash/dịch vụ ảnh ngoài đã bỏ; từ không có ảnh dùng `WordInitialTile`.
- `error.log` (101 byte) ở gốc repo là rác cũ, không quan trọng.

## 8. Chạy và kiểm tra

- Lệnh: `npm.cmd run dev` · `npm.cmd run build` · `npm.cmd run lint` · `npm.cmd test`.
- **`npm test`** chạy **file test Node** không cần trình duyệt, không có framework, qua `test/run-node-tests.js` (40 trên `main`; xem mục 17 cho nhánh đang làm). Cần Python trong PATH.
- **Test trình duyệt (Playwright + Edge headless) KHÔNG nằm trong `npm test`** — chạy riêng từng file `node test/<tên>.test.js`. Hiện có 16 trên `feat/voice-picker`: `grammar-corpus-browser`, `grammar-export-browser`, `grammar-review-browser`, `grammar-topic-browser`, `sentence-notes-browser`, `underline-rendering`, `vocab-quota-browser`, `vocab-star-browser`, `vocab-sync-browser`, `quiz-feedback-browser`, `grammar-review-notes-persist-browser`, `listening-autofocus-browser`, `navbar-sync-chip-browser`, `dictation-browser`, `dictation-sync-browser`, `voice-settings-browser`. Lần cuối Claude Code chạy (25/11 tối): 16/16 đạt. Cách thiết lập Playwright: HANDOFF (cài vào thư mục TEMP, không vào repo).
- **Lint**: 0 lỗi, 34 cảnh báo (mốc cơ sở; đừng làm tăng). **Build** (`feat/voice-picker`): JS chính ~540 kB + chunk Dictation ~36 kB, CSS ~108 kB (Vite cảnh báo vượt 500 kB, đã biết).
- Test Grammar/annotation dùng mô phỏng; "pass" không chứng minh sync thật.
- Mình (Claude trong chat) không có shell trên máy người dùng nên **không tự chạy lại test**; kết quả test do Claude Code/Gemini báo, mình chỉ duyệt diff.

## 9. Việc còn mở (người dùng tự làm hoặc cần xác nhận)

1. ~~Xác nhận deploy mới nhất của `main`~~ — người dùng báo web chạy chuẩn (25/11 ~01:10). Vẫn nên thử riêng trên điện thoại: nút "Tự mở bàn phím" (mặc định phải là Tắt), giọng đọc quiz, Grammar → Ôn tập giữ ghi chú.
2. Trên mọi thiết bị: đóng tab web cũ, tải lại cứng (Ctrl+F5) để khỏi chạy frontend cũ (thiết bị cũ có thể làm câu Grammar đã xóa hiện lại).
3. Xóa các dự án Apps Script thừa/rác (gồm backend Vocabulary cũ). Chỉ xóa sau khi chắc chắn không còn dùng.
4. Kiểm tra repo GitHub đang ở chế độ **Private**.
5. ~~Commit và push các file tài liệu mới (mục 2).~~ Đã commit (`f4e19dd`) và vào `main` cùng lần ghép 25/11.
6. ~~Ghép nhánh `fix/listening-autofocus-sync-toast`~~ — đã ghép và push (25/11 01:04).
7. ~~Commit bản cập nhật tài liệu~~: các sửa đổi ~01:15 của file này đã được commit cùng tài liệu Dictation trên nhánh `feat/dictation` (sẽ vào `main` khi ghép).
8. Dictation: ~~ghép vào `main` và push~~ (xong 25/11) và ~~cài đồng bộ Sheet/Apps Script/Vercel~~ (xong 25/11 tối, mục 18). Còn: thử trên **điện thoại thật** (đồng bộ giữa thiết bị, lưu từ, phím).
9. Giọng đọc: ~~ghép và push~~ (xong 25/11). Còn: nghe thử giọng thật trên điện thoại (đặc biệt Chế độ thi); trên máy tính người dùng đã thấy danh sách giọng (Google US/UK, Microsoft David/Mark/Zira).
10. ~~Ghép `feat/dictation-word-listening` vào `main`, push~~ (xong, `652765f`). Còn: thử luyện nghe từ đã lưu và nút "Sao chép prompt cho AI" trên điện thoại.
11. Commit và push các sửa tài liệu 26/11 nếu `git status` còn báo modified (mục 2).
12. Google Drive: lần thao tác đầu ngày 25/11 có thể tạo nhầm một Google Sheet trống "Bảng tính không có tiêu đề"; 26/11 tìm bằng connector Drive không thấy file nào (chưa chắc tuyệt đối). Nếu người dùng thấy trong Drive thì xóa file trống đó, **không** xóa "VocabMaster - Dictation".

## 10. Chưa xác minh / rủi ro đã chấp nhận

- **Chưa xác minh (giọng đọc, 25/11 tối)**: giọng thật trên Windows/Edge/Chrome/điện thoại (test dùng danh sách giọng giả); chất lượng giọng Natural/Online khi mất mạng; Safari/iOS; câu dài với giọng Google của Chrome có thể bị ngắt (hiện tượng đã biết của Chrome, chưa thử).
- **Dictation (đồng bộ thật)**: ghi/đọc Sheet **đã chạy thật** (mục 18, bằng chứng `Meta!B1` = revision 187). **Chưa xác minh**: đồng bộ giữa hai thiết bị thật (điện thoại ↔ máy tính); giọng đọc và tốc độ 0.75/1.25× trên điện thoại; Safari/Firefox; phím tắt trên Mac (Ctrl+↑ có thể trùng Mission Control).
- **Chưa xác minh (25/11)**: bàn phím **thật** trên điện thoại khi bật/tắt "Tự mở bàn phím" (chỉ test Edge headless giả lập cảm ứng; iOS Safari thường không tự bật bàn phím khi `focus()` không do người dùng chạm, Android Chrome thường có — đây là suy luận, chưa thử); chip đồng bộ trên máy thật/Safari/Firefox.
- **Chưa xác minh**: giọng đọc **thật** trên điện thoại (iOS Safari, Android Chrome) — test chỉ dùng `speechSynthesis`/`Audio` giả; Safari/Firefox/màn cảm ứng thật; mã Apps Script **Grammar/Vocabulary** trong repo có khớp bản đang chạy hay không (riêng Dictation đã đối chiếu SHA-256, mục 18). Trạng thái "Ready" của Vercel đã kiểm tra 26/11 (mục 2).
- **Rủi ro đã chấp nhận**: proxy `/api/*` chưa xác thực từng người dùng nên ai biết URL đều đọc/ghi được (secret chỉ chặn gọi thẳng Apps Script). Người dùng biết và chấp nhận; nếu muốn siết thêm cần thiết kế đăng nhập, là việc riêng.
- Đừng gọi endpoint production để thử ghi/xóa, đừng xóa LocalStorage hay dữ liệu cloud khi kiểm tra.

## 11. Tài liệu trong repo và độ tin cậy

| File | Nội dung | Độ mới |
|---|---|---|
| `AGENTS.md` | Quy tắc bảo trì, kiến trúc, an toàn dữ liệu | Phần lớn đúng; dòng nói Vocabulary protocol "chưa triển khai production" **có thể đã cũ** (ngày 24/11 đã triển khai Vercel/Apps Script; chưa đối chiếu riêng backend Vocabulary) |
| `docs/PROJECT_CONTEXT.md` | Bản đồ file, luồng học, test | Dựa trên ảnh chụp trước ngày 24/11; có chỗ ghi "chưa deploy" đã cũ; **chưa nói** tới quiz feedback, theme, review-notes |
| `docs/HANDOFF.md` | Nhật ký bàn giao theo mục (mới nhất ở trên cùng: mục 17) | Đầu file ghi "chưa push/deploy" — **đã cũ** |
| `docs/BAO-CAO-PHAN-TICH-WEB.md`, `docs/BAO-CAO-SUA-LOI.md` | Báo cáo phân tích và 17 mục sửa | Chính xác cho thời điểm 24/11 chiều |
| `docs/THEME-ANIMATION.md` | Theme/animation do Gemini | Đúng |
| `docs/QUIZ-FEEDBACK.md` | Quiz feedback do Gemini | Đúng trừ vị trí ảnh (mục 4) |
| `docs/DICTATION.md` | Thiết kế kỹ thuật tab Dictation (dữ liệu, chấm, đồng bộ, giọng đọc, luyện nghe từ, prompt AI) | Đúng tới `652765f` |
| `docs/DICTATION-SETUP.md` | Cài đồng bộ Dictation (Sheet, Apps Script, secret, Vercel) + đổi secret/cập nhật mã | Đúng; việc cài đã làm xong 25/11 |
| `docs/VOCABULARY-RECOVERY.md`, `STRUCTURES-SYNC-SETUP.md`, `GRAMMAR-VSTEP.md` | Runbook phục hồi, thiết lập, prompt VSTEP | Dùng khi cần |

Khi cập nhật tài liệu: chỉ ghi điều đã xác minh, đánh dấu phần suy luận và chưa kiểm tra (đúng quy ước của `AGENTS.md`).

## 12. Hoàn tác khi có sự cố

- Ghép nhánh bằng merge commit: hoàn tác bằng `git revert -m 1 <hash merge>` rồi `git push origin main` (Vercel tự deploy lại). Hash các merge ở mục 2.
- **Ngoại lệ — lần ghép 25/11 là fast-forward, không có merge commit** nên `-m 1` không dùng được. Hoàn tác phần mã bằng `git revert --no-edit 576ed98 f19518e` rồi `git push origin main` (giữ nguyên commit tài liệu `f4e19dd`).
- **Hoàn tác phần Dictation (25/11):** `ab94f57` là merge commit → `git revert -m 1 ab94f57` (bỏ cả export Excel mới); các phần còn lại vào bằng fast-forward → revert từng commit mã (ví dụ `git revert --no-edit 652765f ac2a019` cho luyện nghe từ đã lưu + nút prompt), rồi `git push origin main`. Revert mã **không** xóa dữ liệu trong Google Sheet Dictation.
- Chỉ thay đổi giao diện/logic; **dữ liệu trong Google Sheet không bị ảnh hưởng** bởi việc revert mã giao diện.
- Với thay đổi backend Grammar (sheet `Review`): **không** đưa Apps Script về bản cũ sau khi đã chuyển (xem HANDOFF mục 17).

## 13. Ý tưởng có thể làm tiếp (người dùng CHƯA yêu cầu)

- Lưu lựa chọn "Hiện ghi chú" qua các phiên bằng localStorage; cân nhắc giữ luôn "Hiện phân tích".
- Nếu người dùng không thích vị trí ảnh trong thẻ quiz: thử đặt ở vị trí khác (đã bỏ overlay nổi vì che đáp án).
- Giảm kích thước bundle (~507 kB) bằng code-splitting nếu muốn hết cảnh báo Vite.
- Thêm đăng nhập/xác thực người dùng cho proxy nếu sau này chia sẻ web cho người khác.
- Thêm test trình duyệt vào quy trình chạy một lệnh (hiện phải chạy từng file).
- Cho Smart Quiz → Listening & Typing dùng chung nút "Tự mở bàn phím" (hiện vẫn tự focus ô gõ mỗi câu, xem mục 3a).
- Cảnh báo trong app khi dữ liệu gần chạm giới hạn ở mục 14; cơ chế dọn snapshot Vocabulary cũ trên Drive.

## 14. Quy mô và chi phí khi dữ liệu lớn (phân tích 25/11, người dùng hỏi về ~5.000 từ vựng + ngữ pháp)

**Chi phí:** web dùng Vercel **Hobby (miễn phí)**. Hobby không tự tính tiền khi vượt hạn mức; dịch vụ bị tạm dừng tới khi mức dùng trong cửa sổ 30 ngày giảm xuống (https://vercel.com/docs/accounts/plans/hobby). Chỉ mất tiền nếu người dùng tự nâng lên Pro. Hobby chỉ cho dùng cá nhân, phi thương mại (https://vercel.com/docs/plans/hobby-plan).

**Mức dùng ngày 25/11** (ảnh chụp Vercel, 30 ngày, đã gồm nhiều deploy/test): Fast Origin Transfer 630 MB / 10 GB (cao nhất, ~6%); Function Invocations 8,6K / 1M; Fluid Active CPU 10 phút 33 giây / 4 giờ; Fast Data Transfer 498 MB / 100 GB; CDN Requests 9,3K / 1M; Deployment Storage 21 MB / 10 GB.

**Giới hạn kỹ thuật (không phải tiền) cần nhớ khi dữ liệu lớn — đọc từ mã, kích thước thật chưa đo:**
1. **Grammar: `MAX_QUESTIONS = 5000`** trong `grammar-apps-script.js` — backend từ chối ghi khi `savedQuestions` vượt 5.000 (chưa kiểm tra tombstone câu đã xóa có tính vào không). Muốn lớn hơn phải sửa hằng số và triển khai lại Apps Script (việc cần người dùng cho phép).
2. **Vocabulary: tối đa 20.000 mục** (từ + tombstone) trong `google-apps-script.js`; 5.000 từ là ổn.
3. **Vercel Functions giới hạn body 4,5 MB cho cả request lẫn response** (https://vercel.com/docs/errors/FUNCTION_PAYLOAD_TOO_LARGE). App gửi/nhận cả kho dữ liệu trong một lượt qua `/api/vocab-sync` và `/api/grammar-sync`. Ước tính (chưa đo): 5.000 từ ≈ 1,5–2,5 MB (OK). Grammar đã đo từ câu thật (mục 36): ~2,8 KB/câu kể cả tiến độ, 188 câu ≈ 524 KB, chạm 4,5 MB vào khoảng ~1.600 câu (trước `MAX_QUESTIONS`). Chạm giới hạn thì đồng bộ báo lỗi (không tính tiền); cách chữa là đổi thiết kế (chia nhỏ/nén).
4. **Fast Origin Transfer** là hạn mức nên theo dõi đầu tiên: mỗi lần đồng bộ tải cả kho nên tăng gần tỉ lệ với kích thước dữ liệu (suy luận, chưa đo).
5. **Google Drive**: backend Vocabulary tạo thêm một file `Vocabulary-<generation>-r<revision>.json` mỗi lần lưu và **không xóa file cũ** (chú thích đầu `google-apps-script.js`). Với dữ liệu vài MB và lưu nhiều lần mỗi ngày có thể chiếm vài GB/năm trong 15 GB Drive miễn phí. Chưa gấp; cần cơ chế dọn bản cũ (việc riêng, phải giữ bản mới nhất và các bản archive/conflict).

**Cách đo thật:** xem dung lượng một file `Vocabulary-*.json` trong Drive rồi chia cho số từ; đếm số hàng sheet `SavedQuestions` (= số câu Grammar đã lưu); theo dõi Fast Origin Transfer ở Vercel → Usage.

## 15. Gợi ý bắt đầu ngày mai (người dùng CHƯA giao việc nào)

Theo thứ tự hợp lý, chỉ làm khi người dùng đồng ý:
1. Hỏi người dùng đã thử trên điện thoại chưa: nút "Tự mở bàn phím" (mặc định Tắt trên điện thoại), giọng đọc quiz, ghi chú Ôn tập; có gì khó chịu thì sửa trước.
2. Smart Quiz → Listening & Typing vẫn tự bật bàn phím mỗi câu: đề xuất dùng chung nút tắt với Listening (nhánh riêng, prompt cho Claude Code).
3. Nếu người dùng thấy dữ liệu đang lớn lên nhanh: đo kích thước thật (mục 14), rồi cân nhắc cảnh báo gần giới hạn / nâng `MAX_QUESTIONS` / dọn snapshot Drive.
4. Dọn các việc tay còn mở ở mục 9 (Apps Script rác, repo Private, Ctrl+F5 mọi thiết bị).
5. Dictation: hỏi người dùng đã thử trên điện thoại chưa (đồng bộ bài, luyện nghe từ đã lưu, Chế độ thi) và giọng đọc có dễ nghe không; nếu muốn thêm giọng Úc/Canada thì phải xem danh sách giọng của thiết bị đó (hiện máy tính chỉ có giọng Mỹ và Anh). Bộ câu luyện: người dùng xuất Excel (một cột câu) → nút "Sao chép prompt cho AI" → chatbot khác viết thêm câu mức VSTEP ≤ 5 điểm (≈ A2–B1) → dán vào "Nạp bài mới".

## 16. Ngày 25/11 (đêm) — nhánh `feat/export-sentences-only`

Tách từ `main` `98b5ba3` (độc lập với `feat/voice-picker`). **Đã ghép vào `main` (merge commit `ab94f57`) và deploy.**

- Dictation → Thư viện bài → "Xuất Excel (.xlsx)": file chỉ còn **một sheet "Câu tiếng Anh", một cột, mỗi dòng một câu tiếng Anh** (bỏ câu đã xoá và câu trùng) để đưa chatbot đọc. Không có câu thì không tải file. Bản sao .json và tab trên Google Sheet không đổi.
- Kiểm tra trên nhánh này: `npm test` 38/38 (thêm `dictation-export`, cần Python), trình duyệt 16/16 (thêm `dictation-export-browser`), lint 34/0, build đạt.
- Chưa mở file bằng Excel/Google Sheets thật.
- Đã xong: người dùng ghép và push (25/11 21:39). Việc còn lại: xác nhận bằng file thật (WPS/Excel) sau khi đổi — ảnh file người dùng gửi ngày 25/11 là của bản cũ (2 sheet); bản mới (một sheet, một cột) chưa có xác nhận.

## 17. Ngày 25/11 (đêm) — nhánh `feat/dictation-word-listening`

Tách từ `main` `ab94f57`. **Đã ghép vào `main` (fast-forward `652765f`, ~22:18) và deploy; trên production có "Luyện nghe/Danh sách" trong Từ đã lưu và nút "Sao chép prompt cho AI" (kiểm tra 26/11).**

- **Phần A:** Dictation → Từ đã lưu mở thẳng "Luyện nghe" (giống Listening Review, ô chỉ có chữ, lọc theo Tên bài / hay nghe sai / chưa luyện); danh sách cũ ở tab "Danh sách". Listening Review không đổi hành vi. Chi tiết: [DICTATION.md](DICTATION.md) mục 11.
- **Phần B:** Thư viện bài có nút "Sao chép prompt cho AI" (nội dung ở `src/utils/dictationAiPrompt.js`).
- Kiểm tra sau phần B (mới nhất): `npm test` 42/42, trình duyệt 19/19, lint 32/0, build đạt. Chưa thử trên điện thoại thật.
- Kiểm tra sau phần A: `npm test` 41/41, trình duyệt 18/18 (thêm `dictation-word-practice-browser`), lint 32 cảnh báo/0 lỗi (mốc mới, đừng làm tăng), build JS chính ~541 kB + chunk Dictation ~44 kB.

## 18. Dictation — cài đặt đồng bộ thật và kiểm tra production (25–26/11)

**Đã tạo (do Claude thao tác trong trình duyệt tích hợp, người dùng đã đăng nhập sẵn; tên để tìm lại, không ghi ID/URL/secret):**
- Google Sheet **"VocabMaster - Dictation"** (tab "Từ vựng", "Câu hoàn chỉnh", "Meta", "Sao lưu" do Apps Script tự tạo).
- Dự án Apps Script **"VocabMaster - Dictation Backend"** gắn với Sheet đó; mã dán từ `dictation-apps-script.js` (đối chiếu SHA-256 sau khi dán: khớp file trong repo; file trên Windows là CRLF nên lớn hơn ~362 byte so với bản LF, nội dung giống). Triển khai **Web app** (deployment "Dictation v1"; Thực thi bằng tài khoản người dùng, Quyền truy cập: Bất kỳ ai). Script Property `DICTATION_SYNC_SECRET`.
- Vercel (`1thanhvien/vocabmaster`): 2 biến Production loại **Secret** `DICTATION_APPS_SCRIPT_URL` (URL Web app) và `DICTATION_SYNC_SECRET` (**phải trùng** Script Property). Biến chỉ có tác dụng với bản deploy **sau** khi thêm; bản `652765f` trên `main` đã dùng chúng.
- Secret do **người dùng tự dán** vào cả hai nơi (Claude không nhập secret). Claude chỉ so sánh hai nơi bằng mã băm để chắc hai giá trị giống hệt, không đọc/ghi lại secret.

**Bằng chứng kiểm tra:**
- 25/11 20:52 (Claude, trình duyệt tích hợp) và 21:43/21:44/22:19 (ảnh người dùng gửi): production, tab Dictation hiện **"Đã đồng bộ với Google Sheet."**
- 26/11 ~01:45 (Claude, đọc Sheet đã đăng nhập, chỉ lấy số liệu, không in nội dung): `Meta` có `Revision` = **187**, `Đang ghi` trống (không có lần ghi dở), `Schema` = 1; tab "Sao lưu" có bản lưu mới nhất `revision 186` lúc `2026-11-25T18:08Z` (≈ 01:08 ngày 26/11 giờ Việt Nam); hai tab "Từ vựng" và "Câu hoàn chỉnh" có hàng dữ liệu (dữ liệu thử của người dùng, không ghi số lượng vì có thể gồm hàng đã xóa). Nghĩa là đường **ghi** lên Sheet đã chạy thật, không chỉ đọc.
- Vercel Deployments: `652765f` Production **Ready** (mục 2). Trên production có các nút/tab mới: "Giọng đọc", "Từ đã lưu" → "Luyện nghe"/"Danh sách", "Thư viện bài" → "Xuất Excel (.xlsx)" và "Sao chép prompt cho AI" (kiểm tra bằng DOM, không bấm ghi dữ liệu).

**Việc cần nhớ khi sửa tiếp:**
- Sửa `dictation-apps-script.js` trong repo **không** tự cập nhật bản đang chạy: phải dán lại mã vào dự án Apps Script, lưu, rồi **Triển khai → Quản lý các bản triển khai → sửa → Phiên bản mới → Triển khai** (URL Web app giữ nguyên). Đổi cấu trúc Sheet là việc cần người dùng cho phép.
- Đổi secret: đổi Script Property **và** biến Vercel cùng một giá trị rồi deploy lại Vercel (hoặc đẩy commit mới). Lệch secret → tab báo "Máy chủ từ chối: secret … chưa khớp" (bảng lỗi trong `DICTATION-SETUP.md`).
- Đừng gọi endpoint production để thử ghi/xóa, đừng xóa dữ liệu trong Sheet hay LocalStorage khi kiểm tra. Trình duyệt tích hợp của Claude có LocalStorage riêng (trống), không phải dữ liệu thật của người dùng; chip "Vocabulary: đang tạm dừng ghi cloud / có bản sao cũ" thấy ở đó là bảo vệ dữ liệu của trình duyệt đó, đừng bấm "Bật đồng bộ thiết bị" ở đó.
- Thao tác trình duyệt tích hợp (kinh nghiệm 25/11): tab mới chỉ mở được khi chính người dùng bấm; ảnh chụp màn hình có thể cũ khi pane bị ẩn → ưu tiên `find`/`read_page` (bấm theo ref) và đọc DOM bằng JavaScript; menu Apps Script cần bấm bằng ref; ô React nhập qua native setter + sự kiện `input`/`change`; đặt lại khung nhìn bằng `resize_window` preset `desktop` khi xong.

## 19. Ngày 26/11 (chiều) — nhánh `feat/dictation-levels-simple-words` (chưa ghép `main`)

Tách từ `main` (`15ccb24`). **Chưa ghép vào `main`, chưa push, chưa deploy.**

- **Việc 1 — Chọn độ khó A1–B2 cho "Sao chép prompt cho AI":** thêm `DICTATION_LEVELS` (A1/A2/B1/B2, mặc định A2) và `buildDictationAiPrompt(levelId)` trong `src/utils/dictationAiPrompt.js`; thêm bộ chọn 4 nút cạnh nút copy trong `DictationLibrary.jsx`, lưu trên máy ở khóa `vocabmaster_dictation_prompt_level` (không đồng bộ cloud, không đưa vào bản sao `.json`). Chi tiết: [DICTATION.md](DICTATION.md) mục 12.
- **Việc 2 — Đơn giản hóa "Từ đã lưu":** từ lưu mới để rỗng `''` cho `sentenceId`/`sentence`/`lessonTitle` (giữ nguyên schema và cấu trúc Google Sheet; đã kiểm tra chỉ-đọc `dictationSyncMerge.js`, `dictationStorage.js`, `dictation-apps-script.js` đều chấp nhận chuỗi rỗng, không cần sửa hay triển khai lại Apps Script). Dữ liệu cũ giữ nguyên không migrate. "Danh sách" đổi sang lưới thẻ 2/3/4 cột chỉ hiện từ tiếng Anh + nút nghe + nút xoá, tìm kiếm chỉ theo từ; "Luyện nghe" bỏ bộ lọc "Tên bài" (giữ "Chỉ từ hay nghe sai" và "Chưa luyện"). Chi tiết: [DICTATION.md](DICTATION.md) mục 2, 11.
- **Đã kiểm tra:** `npm.cmd run build` đạt, `npm.cmd run lint` 0 lỗi / 32 cảnh báo sẵn có, `npm.cmd test` **42/42**, 7 test trình duyệt liên quan **7/7** đạt (`dictation-browser`, `dictation-sync-browser`, `dictation-word-practice-browser`, `dictation-ai-prompt-browser`, `dictation-export-browser`, `voice-settings-browser`, `navbar-sync-chip-browser`).
- **Chưa kiểm tra:** điện thoại thật, giọng đọc thật, đồng bộ Google Sheet thật với bản ghi mới, mở file Excel thật bằng Excel/WPS.

## 20. Ngày 26/11 (tối) — nhánh `feat/grammar-review-speak` (chưa ghép `main`)

Tách từ `main` (`21433b1`). **Chưa ghép vào `main`, chưa push, chưa deploy.**

- **Grammar → Ôn tập:** thêm hàng nút **"Nghe câu"** (`#grammar-review-speak`) và **`<VoiceSettings />`** ngay trên thẻ câu trong phiên ôn (`src/components/grammar/GrammarReview.jsx`), dùng chung cài đặt `vocabmaster_voice_prefs` (giọng, tốc độ, Chế độ thi) qua `speakWithSettings(getGrammarSentence(q), { itemKey: 'grammar-review:' + q.savedId })`. Câu rỗng ẩn nút "Nghe câu", vẫn hiện nút "Giọng đọc". Không tự đọc khi sang câu mới; tự dừng tiếng khi bấm "Câu tiếp"/"Hoàn tất", "Kết thúc phiên" hoặc rời màn hình. Không đụng `GrammarSentenceCard`, `UnderlinedSentence` hay bất kỳ file đo gạch chân/giọng đọc nào.
- **Đã kiểm tra:** `npm.cmd run build` đạt, `npm.cmd run lint` 0 lỗi / 32 cảnh báo sẵn có, `npm.cmd test` **42/42** (đã thêm `globalThis.window ??= {}` cho 2 test SSR `grammar-store-app`, `grammar-topic`), 8 test trình duyệt liên quan **8/8** đạt (`grammar-review-speak-browser`, `grammar-review-browser`, `grammar-review-notes-persist-browser`, `sentence-notes-browser`, `underline-rendering`, `grammar-topic-browser`, `voice-settings-browser`, `navbar-sync-chip-browser`).
- **Chưa kiểm tra:** điện thoại thật, giọng đọc thật, Safari/iOS.

## 21. Ngày 26/11 (tối) — nhánh `feat/storybook-theme-phase1` (chưa ghép `main`)

Tách từ `main` (`9df68cf`). **Đã push riêng nhánh `feat/storybook-theme-phase1` để tạo bản Preview Vercel; CHƯA ghép vào `main`, CHƯA push `main`.** Chi tiết thiết kế: [STORYBOOK-THEME.md](STORYBOOK-THEME.md).

- **Giai đoạn 1 (chỉ 3 phần rồi dừng):**
  1. **Nền tảng thiết kế (`src/index.css`, `src/styles/fonts.css`, `src/main.jsx`):** chuyển sang bảng màu giấy kem ấm (`#f6efe2` / `#fbf7ee` / mực `#2b2a33`), viền mực 2 px và bóng nhãn dán; bỏ link Google Fonts CDN, tự host `@fontsource-variable/fraunces` và `@fontsource-variable/nunito` (chỉ import subset `vietnamese` + `latin`). Giữ nguyên toàn bộ class `.vm-*` cũ và thêm các class `.sb-*` mới cùng lớp cầu nối **`.sb-legacy`** để bọc 6 tab chưa chuyển (`Vocabulary`, `Flashcard`, `Smart Quiz`, `Listening`, `Grammar`, `Dictation`) giữ nguyên nền tối cũ — **cần gỡ dần ở Giai đoạn 2–5**.
  2. **Navbar & App shell (`src/components/Navbar.jsx`, `src/App.jsx`, `src/components/ErrorBoundary.jsx`):** đổi thanh menu sang giấy kem viền mực, logo "V" kiểu nhãn dán, chip đồng bộ và nút Sync chữ đậm tương phản cao (`text-*-900` trên nền sáng), giữ nguyên 7 tab, nhãn, `id`, `aria-label`, `PushIndicator`, `SyncStatusChip` và khung `vocab-sync-controls`.
  3. **Dashboard "Bản đồ hành trình" (`src/components/Dashboard.jsx`, `src/components/storybook/StorybookArt.jsx`):** minh họa SVG gốc **Cáo nhỏ lữ khách** + bản đồ 5 chặng L1–L5 (`JourneyMapSvg`, `EmptyTrailScene`, `CompassBadge`), giữ nguyên 4 thẻ số liệu, 5 thanh `MasteryBar`, mẹo học và Quick Tips, thêm 6 thẻ chỉ đường tới các vùng đất (gọi `setActiveTab`).
- **Không đổi:** toàn bộ logic học/chấm điểm, dữ liệu, đồng bộ cloud, `src/hooks/`, `src/utils/`, `api/`, `*-apps-script.js`, nội dung trong 6 tab chưa chuyển, `UnderlinedSentence.jsx` và các file đo hình học Grammar.
- **Đã kiểm tra:**
  - `npm.cmd run build` đạt (JS chính `541,94 → 557,42 kB`, gzip `163,54 → 167,46 kB`, tăng `+3,92 kB` gzip; CSS `108,85 → 110,35 kB`; chỉ xuất 4 file font `.woff2` `vietnamese` + `latin`).
  - `npm.cmd run lint` 0 lỗi / 31 cảnh báo (giảm 1 so với mốc 32).
  - `npm.cmd test` **42/42** (có Python trong PATH).
  - 9 test trình duyệt Playwright + Edge headless **9/9** đạt: `navbar-sync-chip-browser` (1280/1024/768/640/375/320 px), `dictation-browser`, `vocab-quota-browser`, `vocab-star-browser`, `quiz-feedback-browser`, `listening-autofocus-browser`, `grammar-review-browser`, `voice-settings-browser`, `vocab-sync-browser`. Lưu ý: 2 test chip navbar (`navbar-sync-chip.test.js`, `navbar-sync-chip-browser.test.js`) đổi assert màu chữ chip từ `text-*-200` sang `text-*-900` do nền navbar chuyển từ tối sang sáng.
  - Tự chụp & kiểm tra ảnh màn hình trên Edge headless (dữ liệu mẫu cục bộ) ở 1440/1024/768/375 px cho Dashboard (có dữ liệu & rỗng) và 6 tab cũ trong `.sb-legacy` ở 1440 & 375 px: 0 tràn ngang, 0 lỗi trang, chữ tiếng Việt đủ dấu với `Fraunces Variable` và `Nunito Variable`.
- **Chưa kiểm tra:** điện thoại thật, Safari/iOS, Firefox, nhiều cỡ màn hình thật ngoài giả lập Edge.

## 22. Ngày 26/11 (đêm) — nhánh `feat/twilight-theme` (chưa ghép `main`)

Tách từ `main` (`2398fcb` — bản giấy kem sáng cũ vẫn nằm ở commit này). **Chỉ mới sửa trên nhánh `feat/twilight-theme`; CHƯA ghép `main`, CHƯA push `main`.** Chi tiết: [STORYBOOK-THEME.md](STORYBOOK-THEME.md).

- **Chuyển sang bảng màu Hoàng Hôn (Twilight / Blue Hour):**
  - `src/index.css`: đổi toàn bộ biến `--sb-*` sang nền gradient `#0f0b2e → #1a1446`, thẻ `#221b5a`/`#2b246b`, viền lavender 46–62%, chính periwinkle `#5b6ee1` (nút chữ trắng tinh chỉnh thành `--sb-primary-btn: #4c5ed1` để đạt tương phản 5,48:1), nhấn vàng hổ phách `#f2b45a`, hồng đào `#e8809a`/`#f0a38b`, ánh sao `#cfe0ff`, chữ `#f4efff`/`#b9b2e6`. Thay bóng cứng lệch đen đặc bằng bóng glow lavender/amber nhẹ. Hòa quyện `.sb-legacy` và các class `.vm-*`/`.field` vào tông chàm-tím hoàng hôn.
  - `src/App.jsx`, `src/components/ErrorBoundary.jsx`, `src/components/Navbar.jsx`, `src/components/Dashboard.jsx`: xóa mã màu giấy kem viết cứng, chuyển sang dùng token `var(--sb-*)` (Navbar chip dùng tông sáng `-200` trên nền tối).
  - `src/components/storybook/StorybookArt.jsx`: tô lại `JourneyMapSvg`, `EmptyTrailScene`, `CompassBadge` và `FoxBody` theo cảnh hoàng hôn (trời gradient chàm → tím → hồng đào → cam hổ phách, sao, trăng lưỡi liềm, mây tím viền đào, núi viền sáng vàng, cột mốc L1–L5 sáng). Không thêm animation mới.
- **Không đổi:** logic học/chấm điểm, dữ liệu, đồng bộ cloud, `src/hooks/`, `src/utils/`, `api/`, `*-apps-script.js`, nội dung trong 6 tab cũ, `UnderlinedSentence.jsx` và các file đo hình học Grammar.
- **Đã kiểm tra:**
  - `npm.cmd run build` đạt (JS chính `557,50 → 561,76 kB`, gzip `167,47 → 168,16 kB`, tăng `+0,69 kB` gzip; CSS `110,42 → 113,40 kB`, gzip `17,51 → 17,52 kB`).
  - `npm.cmd run lint` 0 lỗi / 31 cảnh báo (không tăng).
  - `npm.cmd test` **42/42** (có Python trong PATH).
  - 9 test trình duyệt Playwright + Edge headless **9/9** đạt (`navbar-sync-chip-browser`, `dictation-browser`, `vocab-quota-browser`, `vocab-star-browser`, `quiz-feedback-browser`, `listening-autofocus-browser`, `grammar-review-browser`, `voice-settings-browser`, `vocab-sync-browser`). Đã cập nhật 2 dòng assert màu chip trong `navbar-sync-chip.test.js` và `navbar-sync-chip-browser.test.js` (`-900` → `-200`).
  - Rà tương phản WCAG AA bằng script tính toán: mọi cặp chữ/nền chính đạt **5,48:1 – 15,12:1**.
  - Chụp và đọc ảnh màn hình ở 1440 px & 375 px cho Dashboard (có dữ liệu & rỗng) và tất cả 6 tab cũ trong `.sb-legacy`: 0 tràn ngang, 0 lỗi trang. Ghi nhận lệch màu nhẹ ở 6 tab cũ chưa chuyển: Flashcard (mặt thẻ chính dùng `bg-slate-*` xám lạnh) và vài nút pill/ô phụ `bg-slate-800/900` trong Vocabulary/Quiz/Listening/Grammar/Dictation vẫn giữ tông xám xanh cũ nhưng chữ vẫn rõ, sẽ đồng bộ hoàn toàn khi gỡ `.sb-legacy` ở Giai đoạn 2–5.
- **Chưa kiểm tra:** điện thoại thật, Safari/iOS, Firefox, chưa mở modal/toast phức tạp ngoài các test tự động.

## 23. Ngày 26/11 (đêm muộn) — nhánh `feat/storybook-light-all` (chưa ghép `main`)

Tách từ `main` (`3240dd8`). **Chỉ mới sửa và commit theo từng bước trên nhánh `feat/storybook-light-all`; CHƯA ghép `main`, CHƯA push `main`.** Chi tiết bảng màu & token: [STORYBOOK-THEME.md](STORYBOOK-THEME.md).

- **Khôi phục theme giấy kem sáng & áp dụng đồng nhất cho toàn bộ trang web (Bước A → Bước B từng tab → Bước C gỡ `.sb-legacy`):**
  1. **Bước A:** Khôi phục nền tảng giấy kem ấm từ `2398fcb` (`src/index.css`, `App.jsx`, `Navbar.jsx`, `ErrorBoundary.jsx`, `Dashboard.jsx`, `StorybookArt.jsx`, 2 test `navbar-sync-chip*`). Giao diện Hoàng Hôn cũ được giữ nguyên tại commit **`cbca927`** trên `main` nếu cần xem lại.
  2. **Bước B (mỗi tab một commit):** Lần lượt chuyển toàn bộ 6 tab còn lại (`Vocabulary`, `Flashcard`, `Smart Quiz` + `WordInitialTile`, `Listening` + `VoiceSettings` + `ListeningParts` + `DictationWordListening`, `Grammar` 15 file + `grammar-topic.test.js`, `Dictation` 6 file) sang biến `--sb-*` / `.vm-*` nền sáng giấy kem, chữ mực `#2b2a33` / `#575361`, viền mực và trạng thái đúng/sai/cảnh báo/vô hiệu hóa đạt WCAG AA.
  3. **Bước C:** Gỡ bỏ hoàn toàn lớp cầu nối `.sb-legacy`, biến `--color-vm-*` và các quy tắc CSS nền tối khỏi `src/App.jsx` và `src/index.css`. Rà soát `src/` không còn class tối (`bg-slate-*`, `text-slate-*`, `#070b14`, `.sb-legacy`).
- **Không đổi:** toàn bộ logic học, chấm điểm, L1–L5, đồng bộ Google Sheets, `src/hooks/`, `src/utils/`, `api/`, `*-apps-script.js`, kích thước/bố cục ô ảnh Smart Quiz (`#quiz-mc-image-slot`, `.vm-card`), logic đo hình học gạch chân/ghi chú Grammar (`UnderlinedSentence.jsx`), cơ chế tự mở bàn phím Listening, phát âm.
- **Đã kiểm tra sau Bước C:**
  - `npm.cmd run build` đạt (`index-*.js`: `570,00 kB` / gzip `167,41 kB` so với `main` `561,76 kB` / gzip `168,16 kB`; CSS giảm từ `113,40 kB` gzip `17,52 kB` xuống **`74,96 kB`** gzip `13,18 kB` sau khi gỡ `.sb-legacy`; chunk `Dictation-*.js`: `52,93 kB`).
  - `npm.cmd run lint` **0 lỗi / 31 cảnh báo** (giữ nguyên mốc).
  - `npm.cmd test` **42/42** đạt (có Python thật trong `PATH`).
  - **20/20** test trình duyệt Playwright + Edge headless (`*browser*.test.js` + `underline-rendering.test.js`) đạt, bao gồm toàn bộ test đo hình học (`quiz-feedback-browser`, `underline-rendering`, `sentence-notes-browser`, `navbar-sync-chip-browser`), `grammar-*`, `dictation-*`, `vocab-*`, `listening-autofocus-browser`, `voice-settings-browser`.
  - Ảnh chụp màn hình trên Edge headless (dữ liệu mẫu cục bộ) ở **1440 px & 375 px** trên cả 7 khu vực (`Dashboard` có dữ liệu & rỗng, `Vocabulary`, `Flashcard` mặt trước/sau, `Smart Quiz` cấu hình/câu hỏi MC đã chọn đáp án, `Listening` + `VoiceSettings`, `Grammar` Luyện tập/Câu đã lưu/Ôn tập, `Dictation` Luyện nghe/Thư viện bài): **0 lỗi JS, 0 tràn ngang**, không còn mảng/khung tối sót lại.
- **Chưa kiểm tra:** điện thoại thật, Safari/iOS, Firefox.

## 24. Ngày 27/11 (đêm) — nhánh `feat/readability-fonts-underline` (chưa ghép `main`)

Tách từ `main` (`0257319`). **Đã hoàn tất 3 giai đoạn trên nhánh `feat/readability-fonts-underline` và push nhánh riêng; CHƯA ghép `main`, CHƯA push `main`.** Chi tiết bảng màu & phông chữ: [STORYBOOK-THEME.md](STORYBOOK-THEME.md).

1. **Gạch chân Grammar Trắng → Đen (`src/utils/sentenceUnderline.js`, `src/components/grammar/UnderlineToolbar.jsx`):** Xóa tùy chọn `white` khỏi `UNDERLINE_COLORS` và thay bằng `black` (`#17161D`, `"Đen"`, `DEFAULT_UNDERLINE_COLOR = 'black'`). Dữ liệu cũ lưu `'white'` được ánh xạ sang `'black'` khi đọc/render (`normalizeUnderlineColor` trong `validateSegment`/`buildSpans`) mà không tự ghi đè LocalStorage khi chỉ xem. Không đụng cấu trúc DOM hay logic đo hình học. Ghi nhận 4 màu còn lại (`yellow` 1.43:1, `green` 1.63:1, `blue` 2.00:1, `pink` 2.48:1 trên `#fbf7ee`) tương phản thấp — chưa tự đổi vì chưa có yêu cầu.
2. **Phông chữ ôn từ vựng (`src/index.css`, `Flashcard.jsx`, `Vocabulary.jsx`, `Quiz.jsx`, `ListeningReview.jsx`, `ListeningParts.jsx`):** Khai báo `--font-sans: 'Nunito Variable', ...` trong `@theme`, thêm `.sb-font-body`, `.sb-vocab-meaning`, `.sb-vocab-annotation`, `.sb-vocab-meta`. Tách chú thích Flashcard (`data-testid="flashcard-annotation"`) khỏi `<h2>` (nơi từng kế thừa `tracking-tight` và rơi fallback `font-sans`) xuống dòng riêng bên dưới với Nunito 16 px. *(Lúc đó vẫn tạm giữ Fraunces cho tiêu đề lớn; từ mục 25 đã bỏ hoàn toàn Fraunces — mọi chữ dùng Nunito.)*
3. **Đậm màu mực toàn web (`src/index.css`, `App.jsx`, `Navbar.jsx`, `ErrorBoundary.jsx`, `Dashboard.jsx`, `StorybookArt.jsx`, gỡ `opacity-*` mờ chữ):** Đổi `--sb-ink` `#2b2a33` → `#17161d` (15,71–16,80:1 trên nền kem/thẻ), `--sb-ink-soft` `#575361` → `#383542` (9,84–11,18:1), `--sb-disabled-text` `#595462` → `#3e3a48` (7,57:1).
- **Đã kiểm tra sau Giai đoạn 3:**
  - `npm.cmd run build` đạt (4 file `.woff2` `vietnamese` + `latin`, CSS `74,82 kB` gzip `13,22 kB`, JS chính `570,23 kB` gzip `167,46 kB`).
  - `npm.cmd run lint` **0 lỗi / 31 cảnh báo** (giữ nguyên mốc).
  - `npm.cmd test` **42/42** đạt (có Python thật trong `PATH`).
  - **21/21** test trình duyệt Playwright + Edge headless đạt (thêm `flashcard-typography-browser.test.js`, cập nhật `sentence-underline.test.js` và `underline-rendering.test.js`).
  - Ảnh chụp màn hình ở **1440 px & 375 px** (Dashboard, Vocabulary, Flashcard mặt trước/sau, Smart Quiz, Listening, Grammar → Ôn tập với gạch chân `white` cũ): 0 tràn ngang, chữ rõ, gạch chân cũ hiện đen `#17161D`.
- **Chưa kiểm tra:** điện thoại thật, Safari/iOS, Firefox.

## 25. Ngày 27/11 — nhánh `feat/remove-fraunces-font` (chưa ghép `main`)

Tách từ `main` (`51975c4`, đã chứa `feat/readability-fonts-underline`). **Đã hoàn tất các bước trên nhánh `feat/remove-fraunces-font` và push nhánh riêng; CHƯA ghép `main`, CHƯA push `main`, CHƯA deploy.** Chi tiết phông chữ: [STORYBOOK-THEME.md](STORYBOOK-THEME.md).

- **Fraunces đã bỏ theo yêu cầu người dùng; mọi chữ dùng Nunito.**
  1. **Gỡ gói & đổi token phông (`package.json`, `package-lock.json`, `src/styles/fonts.css`, `src/index.css`):** Gỡ `@fontsource-variable/fraunces`, xóa 2 khối `@font-face` Fraunces trong `src/styles/fonts.css` (chỉ còn 2 subset `vietnamese` + `latin` của `Nunito Variable`). Đổi `.sb-font-display` (và thêm `--font-display`, `.sb-heading`) trong `src/index.css` sang `'Nunito Variable'` + fallback sans-serif hệ thống, `letter-spacing: normal`.
  2. **Chuẩn hóa độ đậm, khoảng cách chữ & chống tràn (`Flashcard.jsx`, `Vocabulary.jsx`, `Dashboard.jsx`, `Navbar.jsx`, `ListeningReview.jsx`, `Quiz.jsx`, `Dictation.jsx`, `WordInitialTile.jsx`, `StorybookArt.jsx`):** Đổi từ chính trên thẻ Vocabulary từ weight 700 lên `800` (`font-extrabold`), giữ weight `800` cho các tiêu đề lớn; gỡ `tracking-tight` trên các tiêu đề để `letter-spacing = normal`; thêm `w-full max-w-full break-words` và cỡ chữ responsive (`text-3xl sm:text-4xl md:text-5xl`) trên Flashcard để từ dài (`responsibilities`, `enthusiastic`, `congestion`) không tràn thẻ ở 375 px; gắn `fontFamily` Nunito rõ ràng trên `JourneyMapSvg`. Không đụng logic học, đồng bộ, Grammar DOM/hình học hay ô ảnh Smart Quiz.
  3. **Test (`test/flashcard-typography-browser.test.js`):** Cập nhật từ khẳng định Fraunces sang khẳng định Nunito (weight ≥ 800 cho từ chính), kiểm tra từ dài không tràn ở 375 px, kiểm tra nhãn SVG vừa khung, kiểm tra không có request tải Fraunces và quét toàn bộ phần tử hiển thị trên cả 7 tab không còn `Fraunces` hay `serif`.
- **Đã kiểm tra:**
  - `npm.cmd run build` đạt: `0` file Fraunces trong `dist` (chỉ còn 2 file `.woff2` Nunito `vietnamese` 13,09 kB + `latin` 39,12 kB; giảm `48,19 kB` font); CSS `74,86 → 74,16 kB` (gzip `13,23 → 13,15 kB`); JS chính `570,23 → 570,47 kB` (gzip `167,46 → 167,53 kB`); chunk Dictation `52,92 → 52,91 kB` (gzip `14,90 → 14,89 kB`).
  - `npm.cmd run lint` **0 lỗi / 31 cảnh báo** (giữ nguyên mốc).
  - `npm.cmd test` **42/42** đạt (có Python thật trong `PATH`).
  - **21/21** test trình duyệt Playwright + Edge headless đạt (gồm `flashcard-typography-browser`, `underline-rendering`, `sentence-notes-browser`, `grammar-review-browser`, `quiz-feedback-browser`, `navbar-sync-chip-browser` ở 1280/1024/768/640/375/320 px, `voice-settings-browser`, `dictation-*`, `vocab-*`).
  - Đã chụp và đọc ảnh màn hình 1440 px & 375 px (Flashcard mặt trước/sau, Vocabulary lưới thẻ, Dashboard, Smart Quiz, Listening, Grammar → Ôn tập, Dictation): không còn chữ serif, không tràn ngang, đủ dấu tiếng Việt.
- **Chưa kiểm tra:** điện thoại thật, Safari/iOS, Firefox.

## 26. Ngày 27/11 (tối) — lọc từ mục tiêu VSTEP B1 cho prompt Grammar (chưa commit)

Đang sửa cục bộ trên `main` (`4de9031`), **chưa commit, chưa push, chưa deploy**.

- **Chỉ sửa nội dung prompt (không đổi schema JSON, không đổi logic đếm corpus):**
  1. `src/utils/grammarBatch.js` (`buildBatchInstructions`): chèn khối `VSTEP B1 TARGET FILTER` ngay sau câu `"Use ONLY the supplied Vocabulary as target-word candidates."` (chấm thầm 1–3 sao mức độ hữu ích VSTEP B1, chỉ chọn từ 2–3 sao làm target, loại hoàn toàn từ 1 sao / hiếm / chuyên ngành / sai chính tả kể cả khi count = 0, ưu tiên count thấp và từ 3 sao trong nhóm 2–3 sao, không fallback sang từ 1 sao). Bỏ hai câu cũ buộc giữ mọi từ học thuật/chuyên ngành làm target; sửa ví dụ `debris` thành `if "debris" IS a saved 2-3 star target, use it normally`; giữ nguyên yêu cầu khung ngữ pháp B1–B2 (đã đổi sang B1, xem mục 29) và từ nền A2–B1.
  2. `src/utils/grammarPrompt.js` (`buildGrammarPrompt`): cập nhật mục `FINAL SELF-CHECK` số 6 để kiểm tra chỉ dùng từ 2–3 sao làm target, không dùng từ 1 sao/sai chính tả làm target hay từ nền, và `readingItems` không highlight từ 1 sao/sai chính tả.
  3. `test/grammar-b1-prompt.test.js`: cập nhật các chuỗi bắt buộc/cấm theo prompt mới và thêm kiểm tra khối `VSTEP B1 TARGET FILTER` xuất hiện đúng 1 lần cho cả chế độ inline và Excel (`WORKBOOK`).
- **Đã kiểm tra:**
  - `npm.cmd test`: **42/42** đạt (có Python trong `PATH`, gồm `grammar-b1-prompt.test.js`).
  - `npm.cmd run lint`: **0 lỗi / 31 cảnh báo** (giữ nguyên mốc).
  - Dựng thử prompt với `data.vocab` gồm từ 3 sao (`opinion`, `appreciate`) và từ 1 sao/sai chính tả (`pottery`, `drainage`, `asume`) ở cả hai chế độ inline và Excel (`WORKBOOK`): khối `VSTEP B1 TARGET FILTER` xuất hiện đúng 1 lần ở mỗi chế độ, không bị nhân đôi.
- **Chưa kiểm tra:** hiệu quả tuân thủ thực tế khi dán prompt mới vào chatbot AI thật.

## 27. Ngày 27/11 (tối) — phân trang và tối ưu tìm kiếm cho Grammar → "Câu đã lưu" (chưa commit)

Đang sửa cục bộ trên `main` (`4de9031`, cùng với mục 26), **chưa commit, chưa push, chưa deploy**.

- **Thay đổi:**
  1. Tách component phân trang dùng chung ra `src/components/Pagination.jsx` (kèm `export const PAGE_SIZE = 24`), thêm prop `label` và `selectLabel` với mặc định giữ nguyên các `aria-label` cũ của Vocabulary (`Vocabulary pages (top/bottom)`, `Vocabulary page`, `Previous page`, `Next page`). Cập nhật `src/components/Vocabulary.jsx` dùng component chung này (gỡ `ChevronLeft`/`ChevronRight` thừa).
  2. Cập nhật `src/components/grammar/GrammarSaved.jsx`:
     - Phân trang với `const PAGE_SIZE = 10;`, chỉ render `visibleQuestions`, hiện `Pagination` ở trên và dưới danh sách khi `pageCount > 1` (`label="Saved sentence pages"`, `selectLabel="Saved sentence page"`), đổi dòng kết quả sang `"N kết quả (hiển thị a–b)"` (khi `filtered.length === 0` giữ `"0 kết quả"`).
     - Reset `page` về `1` khi đổi ô tìm kiếm, bộ lọc chủ đề hoặc nút "Khó (⭐)". Khi xóa câu cuối của trang cuối, `currentPage = Math.min(page, pageCount)` tự lùi về trang trước, không để trang rỗng.
     - Khi đổi trang: cuộn lên đầu danh sách (`listRef`), đóng toàn bộ phân tích đang mở (`setExpanded({})`) và thoát chế độ sửa ghi chú (`setEditingNote(null)`).
     - Tối ưu tìm kiếm bằng `useMemo` tính sẵn chuỗi viết thường cho mỗi câu theo `savedQuestions` (giữ nguyên toàn bộ các trường được tìm trước đó), tránh gọi `JSON.stringify` lặp lại mỗi phím gõ.
     - Không đổi store/storage/sync (`savedQuestions`, `underlines`, `sentenceNotes`), gạch chân, ghi chú theo đoạn chọn/cả câu, đánh dấu Khó hay badge Cloud/Lưu cục bộ.
  3. Thêm 2 test mới: `test/grammar-saved-pagination.test.js` (Node SSR: 0/1/10/11/25/254 câu) và `test/grammar-saved-pagination-browser.test.js` (Playwright + Edge: 25 câu chuyển trang, đóng phân tích & thoát sửa ghi chú khi đổi trang, tìm kiếm đưa về trang 1, xóa hết trang cuối tự lùi trang trước, kèm kiểm tra 254 câu).
- **Đã kiểm tra:**
  - `npm.cmd test`: **43/43** đạt (có Python trong `PATH`, gồm `vocabulary-render.test.js` và `grammar-saved-pagination.test.js`).
  - `npm.cmd run lint`: **0 lỗi / 31 cảnh báo** (giữ nguyên mốc).
  - `npm.cmd run build`: đạt (`dist/assets/index-*.js` `575,85 kB` / gzip `169,94 kB`).
  - **7/7** test trình duyệt Playwright + Edge headless đạt trên Vite dev server thật: `grammar-saved-pagination-browser` (254 câu: mở tab ~450 ms, tìm kiếm ~29 ms, chỉ mount 10 thẻ), `grammar-topic-browser`, `sentence-notes-browser`, `grammar-review-notes-persist-browser`, `underline-rendering`, `grammar-review-browser`, `vocab-star-browser`. Các test cũ đều có ≤ 8 câu nên không cần sửa.
- **Chưa kiểm tra:** điện thoại thật, Safari/iOS, Firefox, và thao tác tay trực tiếp với dữ liệu thật trên trình duyệt của người dùng.

## 28. Ngày 28/11 — chống lỗi JSON nháy kép cho Grammar (prompt + tự sửa nhẹ + ngữ cảnh lỗi, chưa commit)

Đang sửa cục bộ trên `main` (`9289ca8`), **chưa commit, chưa push, chưa deploy**.

- **Thay đổi:**
  1. **Prompt (`src/utils/grammarPrompt.js`, `test/grammar-b1-prompt.test.js`):** thêm khối `JSON SAFETY` ngay sau câu `"Return exactly ONE valid JSON array..."` (cấm ký tự `"` trong mọi giá trị chuỗi, bọc từ/cụm tiếng Anh trong nháy đơn `'...'`, chỉ dùng nháy thẳng ASCII làm delimiter, không xuống dòng/tab/backslash trong chuỗi, không dấu phẩy thừa/comment); bổ sung `"no double-quote character inside any string value"` ở `FINAL SELF-CHECK` mục 1; đổi dòng cuối thành ``OUTPUT: JSON array only, inside a single ```json code block, with no text before or after it.``. Cập nhật `test/grammar-b1-prompt.test.js` kiểm tra các chuỗi bắt buộc mới cho cả chế độ inline và Excel (`WORKBOOK`).
  2. **Parser (`src/utils/grammarImport.js`, `src/components/grammar/GrammarPractice.jsx`):** giữ nguyên đường chính `JSON.parse` (và `scanJsonContainers` cho JSON hợp lệ kèm chữ xung quanh / từ chối nhiều khối hoặc root là object) để dữ liệu hợp lệ không bị đụng tới. Chỉ khi parse thất bại mới thử `repairLooseJson(content)` (hàm thuần, export để test: cắt `[`..`]`, đổi nháy cong `“ ”` thành `"`, escape `"` chưa đóng chuỗi nếu ký tự không-khoảng-trắng kế tiếp không phải `,` `:` `}` `]`, escape xuống dòng/tab thô trong chuỗi, bỏ dấu phẩy thừa trước `}`/`]` ngoài chuỗi). Khi dùng bản sửa, `prepareGrammarImport` ghi thêm thông báo nhẹ vào `normalizations`: `"Đã tự sửa dấu nháy/dấu phẩy trong JSON"` (`GrammarPractice.jsx` hiển thị riêng dòng này trong khung kiểm tra, không gộp vào số lượng chuẩn hóa trích dẫn). Các bước kiểm tra `phrase`/`text` nguyên văn và câu tiếng Anh bất biến giữ nguyên.
  3. **Thông báo lỗi có ngữ cảnh (`src/utils/grammarImport.js`):** khi vẫn không parse được, đọc `position N` từ thông báo lỗi và nối thêm ~60 ký tự quanh vị trí hỏng (`Lỗi gần: "…"`).
  4. **Test (`test/grammar-json-repair.test.js`, `test/grammar-import.test.js`):** thêm 7 test cho nháy kép chưa escape trong `explanation`, nháy cong, dấu phẩy thừa (kể cả dấu phẩy nằm trong chuỗi), xuống dòng/tab thô, JSON hợp lệ không bị sửa, lỗi không sửa được có đoạn `Lỗi gần: "..."`, và `phrase` sai vẫn bị báo lỗi. Cập nhật 1 mẫu lỗi cũ có dấu phẩy thừa trong `test/grammar-import.test.js` sang lỗi thiếu dấu phẩy giữa 2 thuộc tính.
- **Đã kiểm tra:**
  - `npm.cmd test`: **44/44** đạt (có Python trong `PATH`, gồm `grammar-b1-prompt.test.js`, `grammar-import.test.js`, `grammar-json-repair.test.js`, `quiz-parse.test.js`).
  - `npm.cmd run lint`: **0 lỗi / 31 cảnh báo** (giữ nguyên mốc).
  - `npm.cmd run build`: đạt (`dist/assets/index-DpeT9T0m.js` `579,02 kB` / gzip `170,93 kB`).
- **Chưa kiểm tra:** thử trực tiếp trên trình duyệt với JSON lỗi thực tế từ chatbot AI (ChatGPT/Gemini/Claude).

## 29. Ngày 28/11 — prompt Grammar chỉ nhắm B1, quy tắc đa dạng, quy trình đọc Excel (chưa commit)

Sửa cục bộ trên `main` (`574490a` = `origin/main`; commit này đã gồm phần của mục 26–28, nên chữ "chưa commit" ở các mục đó đã cũ — chưa kiểm tra trạng thái deploy). Phần của mục 29 **chưa commit, chưa push, chưa deploy**.

- **Quyết định có chủ đích của chủ dự án, thay chính sách B1–B2 cũ** (chỉ cho prompt Grammar):
  1. `src/utils/grammarPrompt.js`: khối `LEVEL` (chỉ CEFR B1; cấm đảo ngữ, câu chẻ, điều kiện loại 3/hỗn hợp, mệnh đề rút gọn; khoảng 10–20 từ) thay hai đoạn độ khó cũ; bỏ tỉ lệ 70/30; rút gọn `FINAL SELF-CHECK` 4–5; sửa câu cấm code fence cho khớp dòng `OUTPUT` (một khối ```json).
  2. `src/utils/grammarBatch.js`: bỏ `GRAMMAR SELECTION PRIORITY`; thêm `VARIETY RULES` (cả inline và Excel); thêm `WORKBOOK PROCEDURE` (chỉ Excel, thay đoạn đọc hai sheet cũ; dòng "Usually incorporate 1–2…" chỉ còn ở inline); bộ lọc từ đổi sang "prefer lower counts (0-2)… count 0 không làm từ hữu ích hơn". Dữ liệu tham khảo và cách đếm không đổi.
  3. `GrammarStats.jsx`: nhãn "VSTEP B1". Không đổi dữ liệu, schema, validate.
  4. Smart Quiz, Structures quiz, `index.html`, Dictation **giữ nguyên B1–B2**.
  5. Tài liệu: `AGENTS.md`, file này, một dòng ở `PROJECT_CONTEXT.md` và `GRAMMAR-VSTEP.md`. Test cập nhật: `grammar-b1-prompt` (chạy cả inline và Excel cho mọi topic × count), `grammar-export`, `grammar-import`, `grammar-reading-items`, `vstep-labels`.
- **Đã kiểm tra:** `npm.cmd test` **44/44**; `npm.cmd run lint` 0 lỗi / 31 cảnh báo; `npm.cmd run build` đạt. In thử: `WORKBOOK PROCEDURE` chỉ có ở Excel, `VARIETY RULES` và `LEVEL` có đúng 1 lần ở cả hai. Độ dài prompt (10 câu, Mixed, dữ liệu rỗng): inline 16.125 → 14.608 ký tự (−9%); Excel 16.787 → 16.446 ký tự (−2%, số từ gần như không đổi vì quy trình mới dài hơn đoạn cũ).
- **Đã giải quyết (mục 30):** mâu thuẫn giữa khối `LEVEL` và chủ đề "Participles & Reduced Clauses".
- **Chưa kiểm tra:** chất lượng câu AI thật sinh ra từ prompt mới; test trình duyệt (không chạy).

## 30. Ngày 28/11 — ngoại lệ chủ đề mệnh đề rút gọn và viết lại phần sửa dấu nháy JSON (chưa commit)

Cùng bộ thay đổi cục bộ với mục 29, **chưa commit, chưa push, chưa deploy**.

- `grammarPrompt.js`: chỉ khi chủ đề là "Participles & Reduced Clauses", thêm dòng `TOPIC EXCEPTION` ngay sau khối `LEVEL` (chỉ dạng rút gọn đơn giản, câu 10–16 từ, không "Having + P2"). Chủ đề khác và Mixed không đổi.
- `grammarImport.js::repairLooseJson` (thay mô tả quy tắc đóng chuỗi ở mục 28): dấu `"` trong chuỗi chỉ là dấu đóng khi theo sau là `}`/`]`; `:` (chuỗi là key và sau đó là giá trị JSON); hoặc `,` rồi xuống dòng / giá trị không phải chuỗi / `}`/`]` / `"key":` (trong object) / `"` (trong mảng). Còn lại được escape.
- **Chốt chống đoán dữ liệu** (trả nguyên nội dung → báo lỗi): chuỗi đóng khi số dấu nháy bên trong là lẻ; hoặc dấu nháy "mở" bên trong có khoảng trắng, `,`, `:` ngay sau. Số lẻ cũng chặn việc coi `,` cùng dòng là dấu đóng. Hệ quả: **một dấu `"` lẻ (ví dụ `5"`) giờ báo lỗi**, trước đây được tự sửa.
- Thông báo lỗi: khi Node không trả `position`, `Lỗi gần: "…"` lấy từ đoạn trích trong thông báo lỗi.
- **Đã kiểm tra:** `npm.cmd test` **44/44**; `npm.cmd run lint` 0 lỗi / 31 cảnh báo; `npm.cmd run build` đạt. Thử ngẫu nhiên (script tạm, không lưu trong repo): chuỗi kiểu văn xuôi có nháy đi theo cặp — 199.586 mẫu hỏng đều khôi phục đúng nguyên văn; chuỗi cố tình rối có nhiều nháy lẻ — trong 200.000 mẫu có **121 mẫu sửa ra JSON hợp lệ nhưng sai nội dung**, phần lớn còn lại bị từ chối.
- **Chưa kiểm tra:** JSON lỗi thật từ chatbot AI; test trình duyệt (không chạy).

## 31. Ngày 28/11 — mức độ Grammar, "LEARNING VALUE", ghi chú bắt buộc (chưa commit)

Mục 29–30 đã được commit trong `5e6588c` (`main` = `origin/main` khi bắt đầu mục này; chữ "chưa commit" ở đó đã cũ, chưa kiểm tra trạng thái deploy). Phần của mục 31 sửa cục bộ trên `main`, **chưa commit, chưa push, chưa deploy**. Lý do: chủ dự án thấy câu tạo ra quá dễ.

- **Mức độ** (thay quyết định "chỉ B1" ở mục 29): nút `B1` / `B1+` (mặc định) / `B1–B2` cạnh Số câu và Chủ đề (`GrammarPractice.jsx`). `B1`: khối `LEVEL` cũ, câu 12–20 từ. `B1+`: 15–24 từ, được hai mệnh đề, ~30% câu có yếu tố "stretch". `B1–B2`: chính sách 70/30 lấy nguyên văn từ `574490a`. Thiếu/sai `level` → `B1+`. Mức nằm trong snapshot/key Excel nên đổi mức làm gói cũ lỗi thời. Cài đặt (số câu, chủ đề, mức) chỉ là state của màn Grammar, **không lưu qua lần mở sau** (như trước).
- **Prompt (mọi mức):** thêm `LEARNING VALUE` sau `LEVEL` (và sau `TOPIC EXCEPTION` nếu có); `readingItems` 2–4 mục mỗi câu; `readingNotes` bắt buộc đúng 2 ghi chú (`Lỗi hay gặp:`, `Mẹo đọc hiểu:`); từ phụ đổi từ "A2–B1" sang "B1 (not only A2)". Schema và `validateGrammarJSON` không đổi.
- **Cảnh báo mềm:** `prepareGrammarImport` trả `warnings` ("Câu N: ít nội dung học") khi câu có dưới 2 `readingItems` hợp lệ hoặc thiếu một trong hai ghi chú; không chặn, hiện phía trên bài luyện.
- **Đã kiểm tra:** `npm.cmd test` **45/45** (thêm `grammar-learning-warnings`); `npm.cmd run lint` 0 lỗi / 31 cảnh báo; `npm.cmd run build` đạt; 7 test trình duyệt Edge headless đạt (`grammar-corpus`, `grammar-export`, `grammar-topic`, `grammar-review`, `grammar-saved-pagination`, `sentence-notes`, `underline-rendering`; hai test đầu có thêm kiểm tra nút Mức độ và dòng cảnh báo).
- **Còn lưu ý:** ngoại lệ chủ đề "Participles & Reduced Clauses" vẫn ghi 10–16 từ ở mọi mức (ngắn hơn `B1+`); tiêu đề giao diện vẫn ghi "VSTEP B1" ở mọi mức.
- **Chưa kiểm tra:** chất lượng câu AI thật sinh ra từ prompt mới; giao diện trên điện thoại.

## 32. Ngày 28/11 — nhánh `feat/grammar-vocab-coverage` (chưa ghép `main`)

Tách từ `main` (`be0390f`). **Đã push nhánh `feat/grammar-vocab-coverage` để tạo Preview; CHƯA ghép `main`, CHƯA push `main`.**

- **Commit 1 (`2be929f`, phần chống lặp sẵn có do Claude chuẩn bị):** thêm `analyzeRepetition`, `pickScenarioPool`, `buildRepetitionGuard` và quy tắc `(e)` trong `VARIETY RULES` (`src/utils/grammarBatch.js`), truyền `count` từ `src/utils/grammarPrompt.js`, test `test/grammar-repetition.test.js`, ghi chú `AGENTS.md`.
- **Commit 2 (`449a19a`, hai nguồn từ vựng trong prompt Grammar):**
  1. **Từ của người học (`src/utils/grammarBatch.js`, `src/utils/grammarPrompt.js`):** làm rõ cả chế độ dán trực tiếp (`INLINE PROCEDURE`) và Excel (`WORKBOOK PROCEDURE`): đối chiếu từ Vocabulary 2–3 sao với toàn bộ câu Grammar kể cả biến thể hình thái/phái sinh (`adopt/adopted/adopting`, `recruit/recruitment`), ưu tiên từ xuất hiện 0–1 câu, mỗi từ mục tiêu tối đa 1 lần/batch; hết từ phù hợp thì giảm xuống 0–1 từ/câu. Giữ nguyên `VSTEP B1 TARGET FILTER` và cách đếm bảo thủ trong `grammarCorpus.js`.
  2. **Từ mới do AI chọn (`NEW WORD PER SENTENCE`):** thêm đúng 1 từ/cụm mới mỗi câu không nằm trong Vocabulary (kể cả biến thể), chưa có hoặc rất hiếm trong Grammar, đúng trần mức đang chọn (`B1` chỉ B1; `B1+` B1–B1+ với tối đa 30% từ B2 rất phổ biến; `B1–B2` tối đa B2, không C1; cấm từ 1 sao/chuyên ngành/văn chương/hiếm), rải nhiều chủ đề, bắt buộc có 1 `readingItems` với `usefulness` bắt đầu bằng `Từ mới B1:` / `Từ mới B1+:` / `Từ mới B1–B2:`. Bỏ qua nếu không tự nhiên.
  3. **Sửa mâu thuẫn & giữ nguyên phần bị khóa:** sửa câu cấm đề xuất từ mới, `SUPPORTING VOCABULARY` (riêng từ đệm vẫn quen thuộc) và `FINAL SELF-CHECK` mục 6. Giữ nguyên `readingItems` 2–4 mục/câu (vừa cho 1 từ mới + 1–2 từ mục tiêu + tối đa 1 mẫu câu, nên không sửa `src/utils/grammarReadingItems.js`). Không đổi `GRAMMAR_LEVELS`, `levelPolicy`, `B1_GRAMMAR`, `BANNED_B2`, tỉ lệ 70/30, ngoại lệ `Participles & Reduced Clauses`, schema JSON, `JSON SAFETY`, hay đồng bộ. Cập nhật `test/grammar-b1-prompt.test.js` (thêm khóa nguyên văn `levelPolicy` cả 3 mức).
- **Commit 3 (`7945894`, sửa test trình duyệt lệch sau `be0390f`):** cập nhật selector chọn chủ đề từ `select` sang `#grammar-topic-picker` trong `test/grammar-corpus-browser.test.js` và `test/grammar-export-browser.test.js` (do `be0390f` đã đổi sang `GrammarTopicPicker`; không sửa mã ứng dụng).
- **Đã kiểm tra:** `npm.cmd test` **47/47** (có Python trong `PATH`), `npm.cmd run lint` **0 lỗi / 31 cảnh báo** (giữ nguyên mốc), `npm.cmd run build` đạt, 3 test trình duyệt liên quan **3/3** đạt (`grammar-corpus-browser`, `grammar-export-browser`, `grammar-topic-browser`).
- **Chưa kiểm tra:** chất lượng câu và từ mới do chatbot AI thật sinh ra từ prompt mới.

## 33. Ngày 29/11 — nhánh `feat/grammar-prompt-tu-nhien` (chưa ghép `main`)

Tách từ `main` = `origin/main` = `fc864a1`. **Đã push nhánh để tạo Preview; CHƯA ghép `main`, CHƯA push `main`.** Lý do: prompt cũ ép "tránh trùng lặp" quá mạnh nên AI viết câu gượng, dùng từ hiếm.

- **Commit 1 – nội dung prompt:** `buildGrammarPrompt` (`src/utils/grammarPrompt.js`) sinh đúng bản đã duyệt trong `docs/GRAMMAR-PROMPT-MOI.md` (bỏ PHẦN 1 hướng dẫn dán tay). Web tự điền `TOPIC`, `COUNT`, `BATCH ID`, danh sách khóa topic (dòng `TOPIC KEYS`) và dữ liệu: chế độ Excel giữ khối ATTACHED WORKBOOK + số đếm vocab; chế độ dán trực tiếp thay bằng mô tả REFERENCE DATA (vocab + grammar), đổi "Vocabulary/Grammar sheet" thành "vocab/grammar list". Số đếm vocab ghi rõ chỉ là gợi ý. Đã xóa `analyzeRepetition`, `pickScenarioPool`, `buildRepetitionGuard`, `buildBatchInstructions` (`grammarBatch.js`, chỉ test còn dùng) và `test/grammar-repetition.test.js`. Hợp đồng JSON và `validateGrammarJSON` không đổi.
- **Commit 2 – bỏ thanh Mức độ:** gỡ nhóm nút trong `GrammarPractice.jsx`, xóa `GRAMMAR_LEVELS`/`DEFAULT_GRAMMAR_LEVEL`/`normalizeGrammarLevel`, snapshot Excel (`grammarExport.js`) không còn `level`; `Grammar.jsx` chỉ bỏ `level` khỏi state ban đầu. Mức độ chưa từng được lưu LocalStorage/bản ghi câu (chỉ là state màn Grammar), nên không có dữ liệu cũ cần xử lý; `level` cũ truyền vào vẫn bị bỏ qua. Không đụng import/validator, đồng bộ, Apps Script, hook.
- **Test:** `grammar-b1-prompt` viết lại: so từng dòng prompt với bản trong docs (mọi chủ đề × 5/10/15/20 × hai chế độ), cấm REPETITION GUARD/SCENARIO POOL/VARIETY RULES/LEARNING VALUE/B1+/B1–B2, bắt buộc `'Từ mới B1:'`, đủ khóa topic, level cũ bị bỏ qua, key Excel không đổi theo level. Cập nhật dấu hiệu prompt ở `grammar-import`, `grammar-sentence`, `grammar-reading-items`, `grammar-export`, hai test trình duyệt (thêm kiểm tra không còn nhóm "Mức độ").
- **Đã kiểm tra:** `npm.cmd test` **46/46** (có Python trong `PATH`), `npm.cmd run lint` **0 lỗi / 31 cảnh báo** (bằng `main`), `npm.cmd run build` đạt, test trình duyệt Edge **10/10**: `grammar-corpus`, `grammar-export`, `grammar-review`, `grammar-review-notes-persist`, `grammar-review-speak`, `grammar-saved-pagination`, `grammar-topic`, `sentence-notes`, `navbar-sync-chip`, `underline-rendering`.
- **Chưa kiểm tra:** chất lượng câu AI thật sinh ra từ prompt mới; giao diện trên điện thoại; khi ghép với `feat/storybook-light-all` có thể xung đột nhỏ ở khối cấu hình `GrammarPractice.jsx` (lưới vẫn `lg:grid-cols-3`, nay chỉ còn 2 ô — chưa chỉnh để tránh xung đột giao diện).

## 34. Ngày 29/11 — nhánh `feat/grammar-prompt-claude-6d` (chưa ghép `main`)

Tách từ `main` = `origin/main` = `899fa6b` (lúc này `feat/grammar-prompt-tu-nhien` và `feat/storybook-light-all` đều đã nằm trong `main`). **Đã push nhánh; CHƯA ghép `main`, CHƯA push `main`.**

- **Commit 1 – đặc tả:** `docs/GRAMMAR-PROMPT-CLAUDE-6D.md` (bản Nghĩa đã thử với Sonnet 5.5).
- **Commit 2 – hàm prompt:** file mới `src/utils/grammarPromptClaude.js::buildClaudeGrammarPrompt({ count, topic, batchId, data, workbookName })`, nội dung là bản đặc tả (bỏ PHẦN 1). Giống prompt cũ ở phần web tự điền: TOPIC/COUNT/BATCH ID, dòng `TOPIC KEYS` (lấy `GRAMMAR_TOPICS`; dòng `"topic"` trỏ tới TOPIC KEYS thay cho "danh sách ở phần đầu" vì PHẦN 1 không vào prompt), hai chế độ dữ liệu (Excel: ATTACHED WORKBOOK + số đếm vocab; dán trực tiếp: REFERENCE DATA vocab + grammar, "sheet" → "list"). Không có REPETITION GUARD/SCENARIO POOL/VARIETY RULES/levelPolicy. `grammarPrompt.js`, `grammarBatch.js`, bộ kiểm tra JSON không sửa.
- **Commit 3 – giao diện:** `GrammarPractice.jsx` thêm nút "Sao chép prompt cho Claude (~6 điểm)" cạnh Copy Prompt (cùng kiểu, cùng điều kiện khóa) + một dòng chú thích; "Xem prompt" vẫn hiện prompt cũ. `GrammarExportPanel.jsx` thêm nút cùng tên cạnh "Copy Prompt Excel", tạo prompt Claude chế độ Excel từ đúng gói đã chuẩn bị (cùng file/batch); ô xem prompt Excel vẫn là prompt cũ. Không lưu LocalStorage, không đồng bộ.
- **Tiền tố 'Từ mới':** không có mã nào nhận diện tiền tố này (chỉ hiển thị nguyên `usefulness` ở `GrammarReadingNotes.jsx`), nên `Từ mới B2:` hoạt động sẵn, không phải nới gì.
- **Test:** mới `test/grammar-claude-prompt.test.js` (so từng dòng với docs cho mọi chủ đề × 5/10/15/20 × hai chế độ; đủ khóa topic; có câu cấm sửa khóa topic; có `'Từ mới B2:'`; không có REPETITION GUARD/SCENARIO POOL/VARIETY RULES/PHẦN 1/5.0–5.5; prompt cũ khớp hash SHA-256 chụp trên `899fa6b`). Mới `test/grammar-claude-prompt-browser.test.js` (Edge: hai nút cũ vẫn copy prompt cũ, hai nút mới copy prompt Claude cùng TOPIC/COUNT/BATCH ID, chế độ Excel đúng tên file, LocalStorage không đổi, không tràn ngang 1280/375/320 px).
- **Đã kiểm tra:** `npm.cmd test` **47/47** (có Python trong `PATH`), `npm.cmd run lint` **0 lỗi / 31 cảnh báo** (bằng `main`), `npm.cmd run build` đạt, test trình duyệt Edge **11/11**: `grammar-claude-prompt`, `grammar-corpus`, `grammar-export`, `grammar-review`, `grammar-review-notes-persist`, `grammar-review-speak`, `grammar-saved-pagination`, `grammar-topic`, `sentence-notes`, `navbar-sync-chip`, `underline-rendering`.
- **Chưa kiểm tra:** chất lượng câu Claude thật sinh ra từ prompt do web tạo (đặc tả đã được Nghĩa thử tay); giao diện trên điện thoại thật (mới đo tràn ngang trong test).

## 35. Ngày 02/12 — nhánh `feat/dictation-level-star` (chưa ghép `main`, chưa push, chưa deploy)

Tách từ `main` = `299acc7`. Level L1–L5 và dấu sao cho **từ đã lưu của Dictation** (không đụng câu/bài, Vocabulary, ListeningReview, Grammar, Smart Quiz, Flashcard, `api/`). Chi tiết: [DICTATION.md mục 15](DICTATION.md#15-level-l1l5-và-dấu-sao-cho-từ-đã-lưu-02122026--nhánh-featdictation-level-star-chưa-ghép-main-chưa-deploy).

- **Mã:** `dictationModel.js` (`nextWordLevel`, `recordWordLevel`, `toggleWordHard`, `saveWord` reset level/sao khi lưu lại từ đã xoá), `dictationSyncMerge.js` + `dictation-apps-script.js` (validate + gộp hai nhóm `{level,currentStreak,levelAt}` / `{hardMarked,hardAt}` theo `*At`), `dictationPractice.js` (lọc level/sao, số đếm), `useDictationStore.js` (`recordWordListen(id, ok, { level: true })`, `toggleWordHard`), `DictationWordPractice.jsx`, `DictationWords.jsx`. Sheet: không đổi cột/tab/`DICT_SCHEMA`.
- Nguồn "Từ chép chính tả" của tab Listening **không** đổi level (vẫn chỉ cộng bộ đếm nghe).
- **Triển khai (người dùng tự làm):** dán lại `dictation-apps-script.js` vào Apps Script → **Phiên bản mới**, làm **trước** khi ghép `main`; sau deploy web thì **Ctrl+F5 mọi thiết bị** (tab cũ sẽ báo conflict khi đồng bộ cho đến khi tải lại).
- **Đã kiểm tra:** `npm.cmd run build` đạt; `npm.cmd run lint` **0 lỗi / 31 cảnh báo** (bằng `main`); `npm.cmd test` **48/50** — 2 file lỗi `dictation-export`, `grammar-export` vì máy này không có `python` trong PATH (lỗi môi trường, không liên quan). Trình duyệt Edge: `dictation-ai-prompt`, `dictation`, `dictation-level-star` (mới), `dictation-multi-voice`, `dictation-sync`, `dictation-word-practice` (đã sửa chờ "in pool" → dòng nhóm "… từ tất cả"), `voice-settings`, `listening-autofocus`, `vocab-star`, `vocab-sync`, `navbar-sync-chip` đều PASS (`navbar-sync-chip` lỗi 1 lần ở 375px trong lượt chạy hàng loạt đầu, chạy lại 2 lần đều PASS; trên `main` cũng PASS → coi là chập chờn). `dictation-export-browser` lỗi vì thiếu Python.
- **Chưa kiểm tra:** chưa thử đồng bộ thật với Google Sheet (chỉ mô phỏng Apps Script trong VM); chưa thử điện thoại thật (mới đo chiều cao nút ở 375 px trong test); chưa chạy 3 test export cần Python.

## 36. Ngày 02/12 — nhánh `feat/dictation-listen-mask-star-master` (chưa ghép `main`, chưa push, chưa deploy)

Tách từ `main` = `4147d1b` (đã gồm `feat/dictation-level-star`). Bổ sung 3 tiện ích ở **Dictation → "Từ đã lưu" → "Luyện nghe"** (`DictationWordPractice.jsx`, `dictationPractice.js`), không đụng backend/Apps Script/schema/Sheet/ListeningReview/DictationPractice/Grammar/Smart Quiz. Chi tiết: [DICTATION.md mục 6 và 11](DICTATION.md#11-luyện-nghe-từ-đã-lưu-từ-đã-lưu--luyện-nghe-nhánh-featdictation-word-listening).

- **A — Nút Ẩn/Hiện chữ (`#dictation-practice-mask-toggle`):** thêm `maskWord(text)` (giữ chữ đầu/cuối mỗi cụm chữ cái Unicode, thay giữa bằng `•`, cụm ≤ 2 chữ và dấu câu giữ nguyên) và đọc/ghi khóa riêng thiết bị `vocabmaster_dictation_words_masked` (`'on'`/`'off'`, mặc định hiện đủ chữ, bọc try/catch, không đồng bộ/backup). Khi bật, 4 khung và `aria-label` dùng bản che (cỡ chữ vẫn tính theo từ thật), trả lời xong hiện đủ chữ, sang câu mới che lại; Hint và banner phản hồi giữ nguyên từ thật.
- **B — Nút ⭐ trên mỗi khung từ (`#dictation-card-star-N`):** dùng lại `HardStarButton` đặt làm phần tử anh em ở góc trên-trái trong `<div class="relative">` (không lồng `<button>`), gọi `store.toggleWordHard(id)` không chọn đáp án, hoạt động trước/sau trả lời, không bị mờ khi khung `disabled`, lấy trạng thái sống từ `words` nên đồng bộ ngay với sao ở banner. Thêm tùy chọn tương thích ngược `holdRound` (mặc định `false`) vào `useListeningGame.js` để khi bật "Chỉ từ khó ⭐" mà bỏ sao từ cuối cùng, câu hiện tại vẫn giữ tới khi sang câu mới rồi mới hiện thông báo không còn từ khớp (ListeningReview không dùng `holdRound` nên không đổi hành vi).
- **C — Nút "Đã thuộc" (`#dictation-practice-master`):** thêm `picker.master(id)` trong `createWordPicker` (`need = seen`, xóa khỏi `queue`, thắng cả sau `record(false)`), cập nhật ngay bộ đếm `xong a/b từ` và chuyển nhóm mới khi là từ cuối nhóm (kể cả kho 1 từ). Chỉ sống trong bộ nhớ phiên, không đổi level/streak/số lần nghe/sao, không ghi store hay đồng bộ; nút Skip giữ nguyên.
- **Đã kiểm tra:** `npm.cmd test` **50/50** (có Python trong PATH; gồm `dictation-practice.test.js` 18/18 test), `npm.cmd run lint` **0 lỗi / 31 cảnh báo** (bằng `main`), `npm.cmd run build` đạt (`index-*.js` 603,76 kB, `Dictation-*.js` 67,50 kB, `dictationPractice-*.js` 2,64 kB). Trình duyệt Edge **8/8** PASS: `dictation-word-practice-browser` (cập nhật 3 selector `[id^="dictation-card-"]:not([id^="dictation-card-star-"])` do có thêm `#dictation-card-star-N`, và thêm kịch bản đầy đủ cho A/B/C + đo nút ≥ 44 px ở 375/320 px không tràn ngang), `dictation-level-star-browser`, `dictation-browser`, `dictation-multi-voice-browser`, `listening-autofocus-browser`, `voice-settings-browser`, `navbar-sync-chip-browser`, `vocab-star-browser`.
- **Chưa kiểm tra:** điện thoại thật (mới đo 375/320 px trên Edge headless giả lập cảm ứng), Safari/iOS, Firefox, đồng bộ Google Sheet thật (chỉ kiểm tra bằng mô phỏng).

## 37. Ngày 02/12 — nhánh `feat/dictation-word-keys-reminder` (chưa ghép `main`, chưa push, chưa deploy)

Tách từ `main` = `93d1203` (đã gồm `feat/dictation-listen-mask-star-master`). Bổ sung 3 mục cho **Dictation → "Từ đã lưu" → "Luyện nghe"** (`DictationWordPractice.jsx`, `src/utils/dictationWordKeys.js`, thêm 2 prop `title`/`replayTitle` tùy chọn tương thích ngược ở `ListeningParts.jsx`), không đụng `DictationPractice.jsx`, `ListeningReview.jsx`, `useListeningGame.js`, schema/store/sync/Apps Script/Vercel `api/`. Chi tiết: [DICTATION.md mục 6 và 11](DICTATION.md#11-luyện-nghe-từ-đã-lưu-từ-đã-lưu--luyện-nghe-nhánh-featdictation-word-listening).

- **Việc 1 — Thanh nhắc nhở (`#dictation-practice-reminder`, `role="note"`):** nằm ngay trên thanh thống kê, nền `--sb-ochre-soft` viền ink 2 px, nội dung `"Nhớ làm: ① Nghe  ② Gõ từ  ③ Đọc to theo 1–2 lần"`, có nút `"Đã nhớ"` (`#dictation-practice-reminder-dismiss`, cao ≥ 44 px trên cảm ứng). Ẩn chỉ giữ trong state component (không ghi LocalStorage) nên hiện lại mỗi lần màn mount; không hiện khi chưa có từ nào.
- **Việc 2 — Giữ con trỏ ở ô gõ khi bấm nút:** thêm `onMouseDownCapture` ở phần tử bao ngoài `DictationWordPractice` để gọi `preventDefault()` khi `document.activeElement` đang là `#dictation-practice-input` và mục tiêu nằm trong các nút Replay, Skip/Next, Đã thuộc, Ẩn chữ, nút sao trên khung (`#dictation-card-star-N`) hoặc khung đáp án (`#dictation-card-N`). Không ép focus khi ô gõ đang không có focus và không áp dụng cho `VoiceSettings` hay bộ lọc.
- **Việc 3 — Bảng phím tắt tùy chỉnh (`src/utils/dictationWordKeys.js`, `<details id="dictation-word-shortcuts">` mặc định đóng):** mặc định Nghe lại `Ctrl + Enter` (tắt sau khi trả lời), Sao ô 1–4 `Alt + 1`…`Alt + 4`, Ẩn/Hiện chữ `Alt + H`, Đã thuộc `Alt + T`, Bỏ qua / Từ kế tiếp `Ctrl + ↓` (không tổ hợp mặc định nào đụng phím Chrome/Edge/Cốc Cốc trên Windows). Khớp theo `event.code` cho chữ/số và `event.key` cho Enter/mũi tên; bỏ qua `isComposing`, `repeat`, `metaKey` và ô nhập/select khác. Cho phép đổi phím từng chức năng (bắt buộc có `Ctrl` hoặc `Alt`, chặn trùng, chặn phím trình duyệt/F-key, Esc hủy), nút "Khôi phục mặc định", hiển thị phím hiện tại trong `title` từng nút. Lưu riêng thiết bị ở khóa `vocabmaster_dictation_word_keys` (không đồng bộ, không backup).
- **Đã kiểm tra:** `npm.cmd test` **51/51** (có Python trong PATH; thêm `dictation-word-keys.test.js`), `npm.cmd run lint` **0 lỗi / 31 cảnh báo** (bằng `main`), `npm.cmd run build` đạt (`index-*.js` 603,81 kB, `Dictation-*.js` 78,71 kB). Trình duyệt Edge **8/8** PASS: `dictation-word-practice-browser` (cập nhật 1 dòng kiểm tra `title` nút Đã thuộc kèm `(Alt + T)` và bổ sung đủ kịch bản thanh nhắc, giữ focus, phím tắt mặc định/repeat/đổi phím/khôi phục/ô khác, 375/320 px không tràn ngang và nút ≥ 44 px), `dictation-level-star-browser`, `dictation-browser`, `dictation-multi-voice-browser`, `listening-autofocus-browser`, `voice-settings-browser`, `navbar-sync-chip-browser`, `vocab-star-browser`.
- **Chưa kiểm tra:** điện thoại thật (mới kiểm tra 375/320 px trên Edge headless giả lập cảm ứng), máy Mac, Safari, Firefox.

## 38. Ngày 02/12 — nhánh `feat/dictation-word-keys-plain` (chưa ghép `main`, chưa push, chưa deploy)

Tách từ `main` = `540b3e0` (đã gồm `feat/dictation-word-keys-reminder`). Cập nhật bảng phím tắt của **Dictation → "Từ đã lưu" → "Luyện nghe"** (`src/utils/dictationWordKeys.js`, `src/components/dictation/DictationWordPractice.jsx`) để dùng **phím đơn** không cần giữ `Ctrl`/`Alt`, trong khi vẫn bảo vệ ô gõ từ và hành vi bàn phím chuẩn trên các nút. Không đụng `DictationPractice.jsx`, `ListeningReview.jsx`, `useListeningGame.js`, `ListeningParts.jsx`, store/schema/sync/Apps Script/Vercel `api/`. Chi tiết: [DICTATION.md mục 6 và 11](DICTATION.md#11-luyện-nghe-từ-đã-lưu-từ-đã-lưu--luyện-nghe-nhánh-featdictation-word-listening).

- **Phím đơn & tổ hợp:** bỏ ràng buộc bắt buộc `Ctrl`/`Alt`. Phím đơn hợp lệ gồm số hàng trên `0`–`9`, `Enter`, `ArrowUp`/`Down`/`Left`/`Right` và các dấu `/` `\` `;` `[` `]` `=` `` ` ``; từ chối phím chữ `A`–`Z` (báo `"Phím chữ sẽ bị gõ vào ô — hãy chọn số, mũi tên, Enter hoặc / ;"`), `Space`/`Tab`/`Backspace`/`Delete`/`Escape`/`Home`/`End`/`PageUp`/`PageDown`/`'`/`-`/`,`/`.` và `Shift` không kèm `Ctrl`/`Alt`; giữ nguyên hỗ trợ tổ hợp `Ctrl`/`Alt` (vd `Alt + W`), danh sách phím trình duyệt bị cấm (gồm mọi F-key) và kiểm tra trùng. Phím đơn đòi khớp đúng không modifier (`Shift+1` không khớp `1`).
- **Bộ phím mặc định mới (phím đơn):** Nghe lại `Enter` (chỉ chạy khi chưa trả lời), Sao ô 1–4 `1` / `2` / `3` / `4`, Ẩn/Hiện chữ `↑`, Đã thuộc `→`, Bỏ qua / Từ kế tiếp `↓`. Cập nhật `<kbd>`, `title` nút và dòng ghi chú cuối khung Phím tắt.
- **Quy tắc focus & IME:** phím đơn chỉ chạy khi con trỏ ở `#dictation-practice-input` hoặc không focus control nào (`document.body`), không chạy khi focus ở `<button>`/`<a>`/`<summary>`/`<select>`/ô khác (để `Enter`/mũi tên trên nút vẫn hoạt động chuẩn); tổ hợp `Ctrl`/`Alt` giữ quy tắc cũ (chạy cả khi focus ở nút, trừ ô nhập khác). Bỏ qua `isComposing`, `event.key === 'Process'`, `repeat`, `metaKey`; gọi `preventDefault()` khi khớp để không gõ ký tự vào ô.
- **Lưu trữ khóa mới:** chuyển sang `vocabmaster_dictation_word_keys_v2` (không đọc khóa cũ `vocabmaster_dictation_word_keys` để người dùng nhận ngay mặc định phím đơn mới; xóa khóa cũ best-effort khi ghi; vẫn chỉ lưu trên máy, không đồng bộ/backup).
- **Đã kiểm tra:** `npm.cmd test` **51/51** (có Python trong PATH; cập nhật `dictation-word-keys.test.js`), `npm.cmd run lint` **0 lỗi / 31 cảnh báo** (bằng `main`), `npm.cmd run build` đạt (`index-*.js` 603,81 kB, `Dictation-*.js` 79,83 kB). Trình duyệt Edge **8/8** PASS: `dictation-word-practice-browser` (cập nhật sang phím đơn mới + kiểm tra số 1–4 không gõ vào ô, `Shift+1` không khớp, `Enter` trên nút không chạy Replay, đổi sang `/` và `Alt+W`, từ chối chữ cái/Space/trùng/cấm, khóa v2 qua reload, bỏ qua khóa cũ, Khôi phục mặc định, 375/320 px không tràn ngang và nút ≥ 44 px), `dictation-level-star-browser`, `dictation-browser`, `dictation-multi-voice-browser`, `listening-autofocus-browser`, `voice-settings-browser`, `navbar-sync-chip-browser`, `vocab-star-browser`.
- **Chưa kiểm tra:** điện thoại thật, máy Mac, Safari, Firefox, bộ gõ tiếng Việt thật (Unikey/EVKey) ngoài mô phỏng `isComposing`/`Process`.

## 39. Ngày 02/12 — nhánh `fix/dictation-word-keys-capture` (tách từ `main` = `4272cd7`; chưa ghép `main`, chưa push, chưa deploy)

Lỗi báo: bấm "Đổi" phím tắt ở Dictation → Từ đã lưu → Luyện nghe thì như bị bắt nhấn tổ hợp phím. Tái hiện bằng Edge headless trên `main`:
- Phím thật `5`, `←`, `/`, `Alt+9` **đã gán được ngay**; `h`, `Space`, `Shift+1`, `Enter` (trùng Nghe lại) bị từ chối đúng; `Esc` hủy. Space không bấm nhầm nút "Hủy". Không thấy lỗi lệch `capturingId`/listener cũ.
- Nguyên nhân xác minh: (a) chữ hướng dẫn ghi "Nhấn tổ hợp phím mới…"; (b) lỗi hiện ở **cuối khung**, khi đổi dòng đầu nằm cách dòng đó **360 px** nên dễ không thấy; (c) sự kiện bộ gõ `key: 'Process'` (giả lập `code` KeyH/Digit5/Enter) bị **bỏ qua im lặng** cả khi đổi phím lẫn khi dùng phím tắt. Chưa xác định được Nghĩa đã gặp trường hợp nào; không mô phỏng được bộ gõ thật.
- Sửa (`dictationWordKeys.js`, `DictationWordPractice.jsx`): chữ hướng dẫn mới, hàng nút phím để bấm chọn, lỗi hiện trong dòng đang đổi với lời hướng dẫn, đọc phím bộ gõ theo `event.code` (xem [DICTATION.md mục 11](DICTATION.md)). Không đổi khóa LocalStorage v2, mặc định, quy tắc focus, `repeat`, `preventDefault`, nút Khôi phục mặc định.
- **Đã kiểm tra:** `npm.cmd run build` đạt; `npm.cmd run lint` 0 lỗi / 31 cảnh báo (bằng `main`); `npm.cmd test` 49/51 (2 file export lỗi vì máy không có `python`); trình duyệt Edge PASS: `dictation-word-practice` (thêm mục đổi phím: 5/←/hàng nút/phím trùng bị tắt/`Process`/`isComposing`/Esc/tải lại/375 & 320 px), `dictation-level-star`, `dictation`, `dictation-multi-voice`, `listening-autofocus`, `voice-settings`, `navbar-sync-chip`, `vocab-star`.
- **Chưa kiểm tra:** bộ gõ thật Unikey/EVKey/Telex của Windows, điện thoại thật, Mac, Safari, Firefox.

## 36. Ngày 03/12 — nhánh `fix/grammar-sync-error` (chưa ghép `main`, chưa push, chưa deploy)

**Triệu chứng người dùng báo:** Grammar → Ôn tập, bấm "Đã hiểu ✓"/"Cần ôn lại" (và lúc sửa gạch chân/ghi chú) thì đầu trang hiện "Lỗi đồng bộ · Thử lại"; production ~188 câu.

**Đã xác minh (đọc mã + test, không gọi production):**
- Gạch chân và ghi chú theo đoạn **chỉ lưu trên máy**, không gửi cloud (`useGrammarStore.js::updateUnderlines`/`updateSentenceNote` không gọi `queuePush`). Chỉ "Đã hiểu/Cần ôn lại", sao, ghi chú cả câu, lưu/bỏ câu mới đẩy lên; mọi lần đẩy gửi **cả kho** (`savedQuestions` + `reviewProgress`) qua một đường `action: 'save'` → proxy → `doPost`, ghi SavedQuestions + Review + Backup/ReviewBackup. Structures là kho/revision riêng (`Meta!E1`), không đụng revision Grammar (`Meta!A1`).
- **Không phải do nhiều lần đẩy chồng nhau (race) trong một tab:** `executePush` khóa bằng `isSyncingRef`, debounce 2,5 s, sửa trong lúc đẩy được phát lại; gặp `conflict` thì GET → merge → thử lại 1 lần. Test mới "rapid Đã hiểu + underline + tab khác ghi xen giữa" với backend giả có CAS thật **đạt ngay cả trước khi sửa**.
- **Không phải do kích thước:** đo từ 10 câu thật (`Claude outputs/grammar-sva-6d-10cau.json`, ~2,4 nghìn ký tự/câu): 188 câu ≈ **524 KB** (giới hạn Vercel 4,5 MB), ô lớn nhất ~2,5 nghìn ký tự (giới hạn Sheets 50 nghìn). Ngoại suy: chạm 4,5 MB vào khoảng **~1.600 câu**, sớm hơn nhiều so với `MAX_QUESTIONS = 5000`.
- Kiểm tra dữ liệu phía máy (`grammarSyncMerge.js::validateQuestion`) và trong `grammar-apps-script.js` giống nhau từng điều kiện (bản trong repo; bản "Version 7" đang chạy chưa đối chiếu).
- **Lỗi có thật trong mã: giao diện nuốt mất lý do lỗi.** Mọi thất bại (`busy`, `unauthorized`, `validation`, `proxy_failed`, `invalid_response`, lỗi GET…) đều chỉ thành `setSyncStatus('error')`; `fetchGrammarFromCloud` trả `null` cho mọi lỗi. Vì vậy không thể biết server trả gì.

**Chưa xác minh (suy luận):** nguyên nhân phía server. Nghi vấn còn lại: Apps Script chậm quá 25 s (proxy trả `proxy_failed`), `busy` (khóa 10 s bị Structures/GET giữ), `validation`/lỗi Sheet ở bản Apps Script đang chạy, hoặc một tab/thiết bị khác ghi liên tục. Test cho thấy một lần mất phản hồi (server đã ghi nhưng trình duyệt không nhận) thì lần đẩy sau tự khôi phục qua `conflict` → GET → thử lại, không mất dữ liệu; lỗi **mỗi lần** nghĩa là server lỗi/chậm **mỗi lần**.

**Đã sửa (tối thiểu, không đổi Sheet/Apps Script/chấm điểm/L1–L5/thành phần đo DOM):**
- `grammarCloud.js`: `fetchGrammarFromCloud(url, report)` vẫn trả `null` khi lỗi nhưng báo `{ error, message }` qua `report`; `invalid_response` kèm mã HTTP.
- `useGrammarStore.js`: state `syncError` ("mã: thông điệp"), đặt ở mọi nhánh lỗi push/GET/lưu máy, xóa khi thành công.
- `Grammar.jsx`: nút "Lỗi đồng bộ · Thử lại" giữ nguyên; thêm dòng riêng toàn chiều rộng "Chi tiết lỗi đồng bộ: …" (`data-grammar-sync-error`, tự xuống dòng, không tràn 320/375 px).
- Test: 3 test mới trong `test/grammar-auto-sync.test.js` (race không lỗi; mất phản hồi hiện `invalid_response … HTTP 504` rồi tự khôi phục; GET lỗi hiện lý do). Trước sửa: 2 test sau hỏng; sau sửa 28/28.

**Kiểm tra:** build đạt; lint 31 dòng cảnh báo (bằng `main`); `npm.cmd test` 51/51 (cần Python thật trong PATH, mục 7); trình duyệt Edge 6/6: `grammar-review-browser`, `grammar-review-notes-persist-browser`, `sentence-notes-browser`, `underline-rendering`, `grammar-topic-browser`, `vocab-sync-browser`.

**Việc người dùng cần làm để chốt nguyên nhân:** sau khi bản này lên, khi lỗi xuất hiện hãy chép dòng "Chi tiết lỗi đồng bộ: …" (hoặc DevTools → Network → yêu cầu `grammar-sync` loại POST → Status + Response) và Vercel → Logs của `/api/grammar-sync`. Chưa kiểm tra: điện thoại thật, đồng bộ thật với Sheet, bản Apps Script đang chạy.

### 36b. Ngày 03/12 (tiếp) — nguyên nhân gốc từ log Vercel và bản sửa (cùng nhánh)

**Bằng chứng (người dùng đọc log Vercel production, 1 giờ, POST `/api/grammar-sync`):** POST 200 mất ~7 s; POST 502 mất đúng 25,03 s (proxy hết thời gian chờ 25 s → `proxy_failed`); POST 503 mất ~11 s (Apps Script `tryLock` 10 s → `busy`). `doGet`/`doPost` dùng chung ScriptLock. Apps Script vẫn ghi tiếp sau khi proxy bỏ cuộc → revision tăng muộn → lần sau dễ `conflict`.

**Đo (Sheet giả trong `test/grammar-review-sheet.test.js`, chạy mã Apps Script thật, 188 câu × ~2,4 nghìn ký tự):** một lần "Đã hiểu" **trước sửa: 23 lần gọi Sheet, ghi ~957 nghìn ký tự** (SavedQuestions 458k + Backup 458k + Review 20k + ReviewBackup 20k + Meta 4 lần gọi). **Sau sửa: 9 lần gọi, ghi 163 ký tự** (1 hàng Review + Meta). Số giây thật của từng bước **chưa đo được** ngoài Google (suy luận: thời gian ~7 s chủ yếu do ghi hai lần ~0,46 MB). Sau khi triển khai, response POST có `timingsMs` (`read`/`backup`/`questions`/`review`/`total`), `rowsWritten`, `backedUp` để đo thật trong DevTools → Network.

**Sửa Apps Script (`grammar-apps-script.js`, CHỈ trong repo — người dùng phải tự dán và Triển khai → Phiên bản mới; không quay về bản cũ):**
- Backup/ReviewBackup tối đa 30 phút một lần (`BACKUP_MIN_INTERVAL_MS`), nhưng luôn backup trước khi số hàng câu hoặc số mục ôn giảm; lần đầu (chưa có Backup) vẫn backup.
- `writeChangedRows`: chỉ ghi đoạn hàng khác nhau (một `setValues`), xóa hàng thừa; bấm ôn không ghi SavedQuestions. Meta A1:D1 một lần gọi, vẫn sau hàng Review (giữ an toàn chuyển đổi Meta!B1). Không đổi định dạng sheet, CAS, tombstone, validation, `confirmEmpty`, giao thức client.
- Test backend mới: chi phí lần ôn, backup đúng lúc (đầu tiên/sau 30 phút/khi bớt mục ôn/khi bớt hàng), sửa câu giữa danh sách + thêm/đổi thứ tự mục ôn đọc lại đúng.

**Sửa web:**
- `useGrammarStore.js`: lỗi tạm thời (`busy`, `proxy_failed`, `upstream_error`, `invalid_response`, `network`) → chờ 3/8/20 s, **GET lấy revision mới + merge rồi mới gửi lại**; conflict thử tối đa 2 lần; hết lượt → lỗi với thông điệp thân thiện tiếng Việt + mã gốc. Đang chờ thì đầu trang hiện "Đang thử lại sau lỗi: …". Trong lúc đẩy/chờ, store không tự GET (đã có từ trước: `syncFromCloud` bỏ qua khi `isSyncingRef`).
- `grammarCloud.js::queueGrammarRequest`: mọi yêu cầu Grammar **và Structures** của một tab đi qua hàng đợi một-yêu-cầu-một-lúc (GET không bao giờ chạy song song với POST), mỗi yêu cầu giới hạn 40 s (`AbortSignal.timeout`). Không phối hợp được giữa nhiều tab/thiết bị.
- Test: 503/502 xen kẽ + ghi muộn + bấm liên tục (mỗi lần gửi lại đều có GET trước, không conflict, không mất dữ liệu, tự về "Đã đồng bộ"); server bận mãi → lỗi thân thiện, tối đa 4 POST, dữ liệu vẫn pending; hàng đợi. Hai test cũ cập nhật vì lỗi mạng giờ được thử lại trước khi báo.

**Kiểm tra:** build đạt; lint 31 cảnh báo (bằng mốc); `npm.cmd test` 51/51 (Python trong PATH); trình duyệt 6/6 (`grammar-review-browser`, `grammar-review-notes-persist-browser`, `sentence-notes-browser`, `underline-rendering`, `grammar-topic-browser`, `vocab-sync-browser`).

**Chưa kiểm chứng:** thời gian thật trên Apps Script sau sửa; hành vi `getValue` ngày giờ của Sheets thật với `Backup!A1` (nếu đọc lỗi thì chỉ backup nhiều hơn, không mất dữ liệu); nhiều tab/thiết bị cùng lúc; điện thoại thật.
