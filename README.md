# Kỹ thuật SUG – Quản lý nhân sự & vận hành kỹ thuật

Trang web cho **trưởng ca và quản lý kỹ thuật** của SUG (Ecogarden Huế: cao tầng West Sky W1–W4 và khu thấp tầng). Cách làm giống `dangkythe`: trang web GitHub Pages + Google Apps Script + Google Sheet + Telegram, không tốn phí.

Trưởng ca nhập thay cho nhân viên. Nhân viên kỹ thuật không cần tài khoản.

| Mục | Làm được gì |
|---|---|
| 📊 Tổng quan | Phiếu quá hạn, phiếu khẩn, chấm công hôm nay, tuần tra, bảo trì quá hạn, chứng chỉ sắp hết hạn, phiếu mở theo khu và theo hệ thống |
| 🕒 Ca trực | Xếp lịch ca (lặp tối đa 31 ngày), chấm công theo ca, sổ giao ca, nhắc tồn đọng ca trước, bảng công tháng tải về CSV |
| 🛠 Phiếu | Tạo phiếu công việc/sự cố có ảnh, giao người, hạn tự tính theo mức độ, phân loại **Bảo hành / Bảo trì / Vận hành**, đơn vị xử lý, ảnh sau xử lý |
| 🚶 Tuần tra | Checklist theo khu và theo cụm (phòng bơm, MPĐ, MSB, tủ báo cháy, thang máy, tầng hầm…). Số đo ngoài ngưỡng tự thành “Không đạt”, có thể tự tạo phiếu |
| 🔧 Bảo trì | Kế hoạch theo chu kỳ, tự tính ngày đến hạn, ghi thực hiện, nhật ký, có tồn tại thì tự tạo phiếu |
| 👷 Nhân sự | Danh sách nhân viên, chứng chỉ (an toàn điện, PCCC, làm việc trên cao…) và hạn |

Telegram: báo phiếu mới, phiếu hoàn thành/chờ nhà thầu/hủy, tuần tra không đạt, tồn đọng giao ca, và **tin nhắc việc mỗi sáng** (phiếu quá hạn, bảo trì đến hạn, chứng chỉ sắp hết, ca hôm qua chưa chấm công, khu hôm qua chưa tuần tra).

| Tệp | Dùng để |
|---|---|
| `index.html` | Trang web (đăng nhập bằng mã PIN) |
| `apps-script/Code.gs` | Máy chủ Google Apps Script |
| `test/` | Bài kiểm tra máy chủ: `node test/backend.test.js` |

## Triển khai Apps Script (làm một lần, khoảng 15 phút)

1. Dùng tài khoản Google của BQL (ví dụ sugbqltn@gmail.com). Tạo **Google Sheet mới**, đặt tên `Kỹ thuật SUG – Nhân sự & vận hành`.
2. Tạo dự án Apps Script (mở từ Sheet: **Tiện ích mở rộng → Apps Script**, hoặc tạo riêng rồi dán ID Sheet vào biến `SHEET_ID`). Dán toàn bộ `apps-script/Code.gs`, bấm Lưu.
3. Chọn hàm `caiDat` → **Chạy** → cấp quyền (Sheet, Drive để lưu ảnh, gọi Telegram, tạo lịch chạy hằng ngày).
4. Mở **Nhật ký thực thi** để lấy **mã PIN Quản lý đầu tiên**.
5. Trong Sheet:
   - **Tài khoản**: đổi tên “Quản lý KT” thành tên thật; thêm mỗi trưởng ca một dòng (tên, PIN 6–8 số, vai trò `Trưởng ca`, đang dùng `Có`). Nghỉ việc thì đặt `Không`.
   - **Cấu hình**: kiểm tra khu vực, giờ các ca, hạn xử lý theo mức độ, số ngày báo trước, giờ gửi nhắc việc.
   - **Mẫu kiểm tra**: sửa ngưỡng áp lực, mức nước… theo thông số thực tế từng tòa. Cột “Áp dụng cho” ghi `Cao tầng`, `Thấp tầng`, `Tất cả` hoặc tên khu (`W1`) nếu chỉ riêng một tòa.
   - **Kế hoạch bảo trì**: chu kỳ mẫu là **tạm tính**. Chỉnh theo HĐ bảo trì, khuyến cáo nhà sản xuất và quy trình bảo trì đã ban hành. Ghi “Lần gần nhất” nếu đã làm.
   - **Thiết bị**: nhập từ hồ sơ bàn giao/kiểm đếm từng tòa (mã, vị trí, hãng, nhà thầu, hết bảo hành).
6. **Triển khai → Tùy chọn triển khai mới → Ứng dụng web**: thực thi dưới tên **Tôi**, người truy cập **Bất kỳ ai**. Sao chép link `/exec`, dán thay `DAN_LINK_APPS_SCRIPT_VAO_DAY` trong `index.html`.
7. Điền link trang web vào dòng **Link trang** ở trang tính Cấu hình.

Sửa code sau này: **Triển khai → Quản lý triển khai → ✏️ → Phiên bản mới** để giữ nguyên link.
Đổi “Giờ gửi nhắc việc hằng ngày” thì chạy lại hàm `caiNhacHangNgay`.

### Telegram

1. Tạo bot mới với @BotFather (`/newbot`), lấy token.
2. Thêm bot vào nhóm kỹ thuật (nên là nhóm riêng của trưởng ca/quản lý), gõ `/start` trong nhóm.
3. Apps Script → ⚙ Cài đặt dự án → Thuộc tính tập lệnh: thêm `TELEGRAM_TOKEN`.
4. Chạy hàm `ketNoiTelegram`.

### Cập nhật công việc bằng tin nhắn Telegram

Telegram → trạm Cloudflare Worker `kythuat-telegram` (`worker/worker.js`, không lưu gì) → Apps Script hàm `telegram`. Apps Script kiểm khóa `TELEGRAM_WEBHOOK_SECRET`, chỉ nhận tin từ nhóm `TELEGRAM_CHAT_ID` (hoặc nhắn riêng với bot).

- Quyền: trang tính **Telegram**. Ai nhắn bot lần đầu được ghi vào đây với quyền "Chờ duyệt". Người đầu tiên (khi chưa có Quản lý) thành **Quản lý**. Quản lý duyệt bằng `/duyet ID họ tên`, khóa bằng `/khoa ID`.
- Lệnh: gõ `/hd` trong nhóm. Chính: `/viec khu | vị trí | nội dung | mức | hạn | giao`, `/xong mã kết quả`, `/dang`, `/cho`, `/giao`, `/han`, `/muc`, `/loai`, `/huy`, `/ds`, `/xem`, `/toi`. Trả lời vào tin có mã phiếu thì không cần ghi mã. Gửi ảnh kèm lệnh thì ảnh được lưu vào phiếu.
- Cài: dán `worker/worker.js` vào Worker mới trên Cloudflare → đặt thuộc tính `WEBHOOK_URL` = link Worker → chạy `datWebhook`.

### Nhắn tự nhiên (AI Gemini)

- Trong nhóm, bot chỉ đọc tin **bắt đầu bằng "bot"**, tin **gọi @tên bot**, hoặc tin **trả lời vào tin của bot**. Nhắn riêng với bot thì đọc mọi tin. Cần tắt chế độ riêng tư của bot (@BotFather → `/setprivacy` → Disable), rồi xóa bot khỏi nhóm và thêm lại.
- Tin được gửi cho Gemini kèm danh sách việc đang mở, tên nhân viên và danh sách khu (không gửi số điện thoại). Gemini trả JSON ý định: tạo / cập nhật / xem / chưa rõ.
- Hiểu rõ thì ghi luôn, kèm nút **↩️ Hoàn tác** (giữ 6 giờ). Chưa rõ khu, chưa rõ việc nào, hoặc chưa rõ ý thì hiện **nút chọn**.
- Cài: tạo API key tại aistudio.google.com → thêm thuộc tính `GEMINI_API_KEY` → chạy `caiAI` (tự chọn mô hình Flash, lưu `GEMINI_MODEL`) → chạy `datWebhook` (để nhận cả sự kiện bấm nút).
- Gói miễn phí của Gemini API: Google có thể dùng nội dung gửi lên để cải tiến sản phẩm. Không nhắn dữ liệu cá nhân cư dân (số điện thoại, CCCD) qua bot.
- **Một tin nhiều việc**: bot tách từng việc, ghi các việc rõ ràng trong một tin tổng hợp có nút **↩️ Hoàn tác tất cả**; việc chưa rõ thì hỏi riêng bằng nút.
- **Nhớ ngữ cảnh**: bot nhớ 5 lượt gần nhất của từng người trong 2 giờ, nên hiểu "việc đó", "cái vừa rồi".
- **Từ điển nội bộ**: trang tính **Từ điển** (từ / nghĩa), có sẵn mẫu MSB, ATS, MPĐ, tum, nhảy CB… Thêm bằng `/tu MSB = tủ điện tổng hạ thế`, xem `/tu`, xóa `/tu xoa MSB`.
- **Sửa việc**: "sửa 014 thành đèn hắt tranh sảnh", "ghi nhầm, tầng 6", "chuyển sang W2" → sửa nội dung / vị trí / khu (có Hoàn tác).
- **Báo trùng**: khi tạo việc giống việc đang mở (AI nhận ra, hoặc trùng nguyên văn cùng khu) → hỏi "Đúng là việc này" / "Vẫn tạo việc mới".
- **Tin thoại** (≤ 3 phút): nhắn riêng với bot, hoặc trả lời vào tin của bot. Bot chép lời (hiện lại 🎤) rồi xử lý như tin chữ. Tệp thoại không lưu lại. Muốn bot nghe mọi tin thoại trong nhóm: Cấu hình → `Bot nghe tin thoại trong nhóm` = `Có` (tin không phải việc thì bot im).
- **Ảnh**: ảnh kèm chú thích "bot …" hoặc trả lời bot. Chỉ gửi ảnh không chữ → AI mô tả hư hỏng và **hỏi xác nhận** trước khi tạo. Ảnh được lưu vào thư mục Drive của phiếu.
- Thoại và ảnh cũng đi qua Gemini miễn phí: **không chụp/ghi âm** giấy tờ, mặt người, đồ đạc riêng trong căn hộ cư dân.

### Bảng tồn đọng công bố web

Hàm `taoBangCongBo` tạo một Google Sheet riêng (chỉ có nội dung công việc, không có dữ liệu cá nhân) và lưu ID vào `CONG_BO_ID`. Sheet tự ghi lại mỗi khi phiếu thay đổi và mỗi sáng 7h (trang CongViecTonDong + TongHop). Công bố lên web bằng tay: Tệp → Chia sẻ → Công bố lên web. Ghi link công bố vào thuộc tính `CONG_BO_LINK` để lệnh `/ds` kèm link.

### Nhiều bộ phận trong một bot (từ 17/12/2026)

Bot ghi việc tồn đọng cho 5 bộ phận. Chữ đầu tin chọn bộ phận:

| Gõ đầu tin | Bộ phận | Mã phiếu |
|---|---|---|
| `botkt`, `bot`, `kt` | Kỹ thuật (như cũ) | `KT261217-001` (ngắn `1217-001`) |
| `botcskh` | CSKH | `CSKH261217-001` (ngắn `CSKH1217-001`) |
| `botan` (hoặc `bot an ninh`) | An ninh | `AN261217-001` |
| `botvsmt` | Vệ sinh môi trường | `VSMT261217-001` |
| `botcx` (nhận cả `bocx`) | Cây xanh | `CX261217-001` |

- Một nguồn dữ liệu: mọi việc nằm trong trang tính **Phiếu việc**, cột cuối **Bộ phận**. Phiếu cũ để trống cột này được tính là Kỹ thuật.
- Trả lời vào tin có mã phiếu thì không cần ghi bộ phận. AI chỉ thấy việc đang mở của đúng bộ phận được gọi.
- Bộ phận ngoài Kỹ thuật có thêm khu **Toàn dự án** cho việc không gắn tòa nào.
- Lệnh: `/viec cskh | W1 | nội dung…`, `/ds` (mọi bộ phận, chia nhóm), `/ds cskh`, `/ds an W2`, `/xong CSKH1217-001 …`.
- Mỗi bộ phận có **bảng tồn đọng riêng** (thuộc tính `CONG_BO_ID_<mã>`, `CONG_BO_LINK_<mã>`; Kỹ thuật vẫn là `CONG_BO_ID`, `CONG_BO_LINK`). Bảng chỉ ghi lại khi việc của bộ phận đó thay đổi, và mỗi sáng.
- Tin nhắc 7h: phần Kỹ thuật như cũ, sau đó mỗi bộ phận đang có việc mở một mục (số việc mở, việc quá hạn).
- Tên người phụ trách để AI giao việc: Cấu hình → `Nhân sự CSKH`, `Nhân sự An ninh`, `Nhân sự Vệ sinh môi trường`, `Nhân sự Cây xanh` (ghi cách nhau bằng dấu phẩy).
- Bot tự che số điện thoại và số CCCD 12 chữ số trước khi gửi tin cho AI.
- Trang web vẫn chỉ hiện phiếu của Kỹ thuật.

**Nâng cấp từ bản cũ:** dán `Code.gs` mới (điền lại `SHEET_ID`) → chạy `caiDat` (thêm cột Bộ phận và các dòng Cấu hình mới, không xóa dữ liệu) → chạy `taoBangCongBoCacBoPhan` (tạo 4 bảng tồn đọng, đặt "ai có link được xem", link ghi trong Nhật ký thực thi) → Triển khai → Quản lý triển khai → ✏️ → Phiên bản mới.

### Bật GitHub Pages

Settings → Pages → Deploy from a branch → `main`, thư mục `/ (root)`. Link: `https://caobkdn.github.io/kythuat/`. Trên điện thoại, bấm “Thêm vào màn hình chính” để dùng như app.

## Bản đang chạy

- Google Sheet "Kỹ thuật SUG – Nhân sự & vận hành" và dự án Apps Script cùng tên (tạo riêng, nối qua `SHEET_ID`), tài khoản sugbqltn@gmail.com.
- Triển khai web app "Phiên bản 1" ngày 07/12/2026.
- Ca theo lịch phòng Kỹ thuật – Vận hành: Hành chính 07:30–17:30, Ca 1 07:30–17:30, Ca 2 13:30–21:30, Tối 18:00–06:00.

## Quy ước

- **Ca qua đêm** (Ca 3 22:00–06:00) chấm công vào **ngày bắt đầu ca**.
- Phiếu: Mới → Đã giao → Đang xử lý → Chờ nhà thầu / vật tư → Hoàn thành / Hủy. Hoàn thành hoặc Hủy bắt buộc ghi kết quả/lý do.
- Phân loại phiếu dùng để tách việc **bảo hành** (đẩy nhà thầu/CĐT), **bảo trì** (quỹ bảo trì/CĐT ứng trước theo quy trình) và **vận hành** (phí quản lý). Phiếu “Chưa xác định” hiện ở Tổng quan để xử lý.
- Mã phiếu `<bộ phận>yyMMdd-nnn` (KT, CSKH, AN, VSMT, CX). Mã nhân viên tự cấp `KT001…`.

## Bảo mật và dữ liệu cá nhân

- Sheet chứa họ tên, điện thoại, chấm công, chứng chỉ của nhân viên → dữ liệu cá nhân. Chỉ chia sẻ Sheet cho quản lý kỹ thuật và người làm lương.
- Mã PIN nằm trong trang tính “Tài khoản”. Khi trưởng ca nghỉ việc, đặt “Đang dùng” = `Không` ngay.
- Đăng nhập giữ 12 giờ trên máy. Nhập sai PIN 8 lần thì khóa 15 phút.
- Máy chủ ghi mọi ô dạng chữ (chặn chèn công thức) và ghi **Nhật ký** mọi thao tác: ai, lúc nào, đổi gì.
- Repo để công khai được: không có dữ liệu và không có mật khẩu.
- Bảng công từ app là **dữ liệu ghi nhận của trưởng ca**; bảng công chính thức để tính lương vẫn cần người quản lý duyệt theo quy chế của công ty.
