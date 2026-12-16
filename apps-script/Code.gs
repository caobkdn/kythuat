/**
 * QUẢN LÝ NHÂN SỰ KỸ THUẬT – SUG (Ecogarden: cao tầng West Sky W1–W4 + thấp tầng)
 * Máy chủ Google Apps Script, gắn với một Google Sheet riêng.
 *
 * Gồm: lịch ca & chấm công, sổ giao ca, phiếu công việc/sự cố, tuần tra vận hành,
 * kế hoạch & nhật ký bảo trì, hồ sơ nhân viên & chứng chỉ, báo Telegram, nhắc việc hằng ngày.
 *
 * Cách cài: xem README.md (mục "Triển khai Apps Script").
 * Khóa bí mật đặt trong Project Settings → Script properties:
 *   TELEGRAM_TOKEN     token bot Telegram (không bắt buộc)
 *   TELEGRAM_CHAT_ID   mã nhóm Telegram nhận tin (không bắt buộc)
 *   FOLDER_ID          thư mục Drive lưu ảnh (tự tạo nếu để trống)
 * Mã PIN đăng nhập nằm ở trang tính "Tài khoản" (chỉ chia sẻ Sheet cho người quản lý).
 */

const SHEET_ID = '';

function bangTinh() {
  if (SHEET_ID) return SpreadsheetApp.openById(SHEET_ID);
  const ss = SpreadsheetApp.getActive();
  if (!ss) throw new Error('Dự án Apps Script chưa gắn với Google Sheet: hãy dán ID Sheet vào biến SHEET_ID.');
  return ss;
}

const TZ = 'Asia/Ho_Chi_Minh';
const PHIEN_GIO = 12;           // thời gian giữ đăng nhập
const MAX_ANH = 3;

/* ======================= CẤU TRÚC DỮ LIỆU ======================= */

/** Mỗi trang tính: danh sách [khóa, tiêu đề cột]. */
const COT = {
  'Tài khoản':   [['ten', 'Tên người dùng'], ['pin', 'Mã PIN (6–8 số)'], ['vaiTro', 'Vai trò'], ['dangDung', 'Đang dùng'], ['ghiChu', 'Ghi chú']],
  'Nhân viên':   [['ma', 'Mã NV'], ['ten', 'Họ tên'], ['chucDanh', 'Chức danh'], ['khu', 'Khu vực chính'], ['sdt', 'Điện thoại'],
                  ['ngayVao', 'Ngày vào làm'], ['trangThai', 'Trạng thái'], ['ghiChu', 'Ghi chú']],
  'Lịch ca':     [['ngay', 'Ngày'], ['ca', 'Ca'], ['khu', 'Khu vực'], ['maNV', 'Mã NV'], ['ten', 'Họ tên'], ['ghiChu', 'Ghi chú'],
                  ['nguoiNhap', 'Người nhập'], ['luc', 'Lúc nhập']],
  'Chấm công':   [['ngay', 'Ngày'], ['ca', 'Ca'], ['maNV', 'Mã NV'], ['ten', 'Họ tên'], ['khu', 'Khu vực'], ['trangThai', 'Trạng thái'],
                  ['gioVao', 'Giờ vào'], ['gioRa', 'Giờ ra'], ['tangCa', 'Tăng ca (giờ)'], ['ghiChu', 'Ghi chú'],
                  ['nguoiNhap', 'Người nhập'], ['luc', 'Lúc nhập']],
  'Sổ giao ca':  [['ngay', 'Ngày'], ['ca', 'Ca'], ['khu', 'Khu vực'], ['truongCa', 'Trưởng ca'], ['noiDung', 'Công việc đã làm'],
                  ['tonDong', 'Tồn đọng bàn giao'], ['nguoiNhan', 'Người nhận ca'], ['luc', 'Lúc nhập']],
  'Phiếu việc':  [['ma', 'Mã phiếu'], ['taoLuc', 'Thời gian tạo'], ['nguon', 'Nguồn'], ['khu', 'Khu vực'], ['viTri', 'Vị trí / Căn'],
                  ['heThong', 'Hệ thống'], ['noiDung', 'Nội dung'], ['muc', 'Mức độ'], ['phanLoai', 'Phân loại'],
                  ['donVi', 'Đơn vị xử lý'], ['giaoCho', 'Người được giao'], ['han', 'Hạn xử lý'], ['trangThai', 'Trạng thái'],
                  ['ketQua', 'Kết quả xử lý'], ['anhTruoc', 'Ảnh trước'], ['anhSau', 'Ảnh sau'], ['nguoiTao', 'Người tạo'],
                  ['capNhat', 'Cập nhật lúc'], ['xongLuc', 'Hoàn thành lúc'], ['lienKet', 'Liên kết'], ['boPhan', 'Bộ phận']],
  'Mẫu kiểm tra':[['ma', 'Mã'], ['apDung', 'Áp dụng cho'], ['cum', 'Cụm / Phòng'], ['noiDung', 'Nội dung kiểm tra'], ['kieu', 'Kiểu'],
                  ['donViDo', 'Đơn vị'], ['min', 'Ngưỡng dưới'], ['max', 'Ngưỡng trên'], ['tanSuat', 'Tần suất'], ['dangDung', 'Đang dùng']],
  'Tuần tra':    [['luot', 'Mã lượt'], ['luc', 'Thời gian'], ['ngay', 'Ngày'], ['ca', 'Ca'], ['khu', 'Khu vực'], ['cum', 'Cụm / Phòng'],
                  ['maMuc', 'Mã hạng mục'], ['noiDung', 'Nội dung'], ['giaTri', 'Giá trị'], ['dat', 'Kết luận'], ['ghiChu', 'Ghi chú'],
                  ['nguoiKT', 'Người kiểm tra'], ['nguoiNhap', 'Người nhập'], ['phieu', 'Phiếu phát sinh']],
  'Thiết bị':    [['ma', 'Mã TB'], ['ten', 'Tên thiết bị'], ['heThong', 'Hệ thống'], ['khu', 'Khu vực'], ['viTri', 'Vị trí'],
                  ['hang', 'Hãng / Model'], ['soLuong', 'Số lượng'], ['nhaThau', 'Nhà thầu / Bảo hành'], ['hetBH', 'Hết bảo hành'], ['ghiChu', 'Ghi chú']],
  'Kế hoạch bảo trì': [['ma', 'Mã KH'], ['khu', 'Khu vực'], ['heThong', 'Hệ thống'], ['maTB', 'Mã TB'], ['congViec', 'Công việc'],
                  ['chuKy', 'Chu kỳ (ngày)'], ['lanCuoi', 'Lần gần nhất'], ['denHan', 'Đến hạn'], ['donVi', 'Đơn vị thực hiện'],
                  ['dangDung', 'Đang dùng'], ['ghiChu', 'Ghi chú']],
  'Nhật ký bảo trì': [['luc', 'Thời gian nhập'], ['ngay', 'Ngày thực hiện'], ['maKH', 'Mã KH'], ['khu', 'Khu vực'], ['congViec', 'Công việc'],
                  ['ketQua', 'Kết quả'], ['nguoiTH', 'Người / đơn vị thực hiện'], ['ghiChu', 'Ghi chú'], ['nguoiNhap', 'Người nhập'], ['phieu', 'Phiếu phát sinh']],
  'Chứng chỉ':   [['maNV', 'Mã NV'], ['ten', 'Họ tên'], ['loai', 'Loại chứng chỉ'], ['so', 'Số hiệu'], ['ngayCap', 'Ngày cấp'],
                  ['hetHan', 'Hết hạn'], ['ghiChu', 'Ghi chú']],
  'Cấu hình':    [['khoa', 'Khóa'], ['giaTri', 'Giá trị']],
  'Telegram':    [['id', 'Telegram ID'], ['tenTG', 'Tên Telegram'], ['hoTen', 'Họ tên (ghi vào phiếu)'], ['vaiTro', 'Vai trò'],
                  ['trangThai', 'Quyền'], ['luc', 'Lần đầu nhắn']],
  'Từ điển':     [['tu', 'Từ / viết tắt'], ['nghia', 'Nghĩa'], ['ghiChu', 'Ghi chú']],
  'Nhật ký':     [['luc', 'Thời gian'], ['nguoi', 'Người thao tác'], ['viec', 'Việc'], ['noiDung', 'Nội dung']]
};

const MAC_DINH = {
  'Tên đơn vị': 'Bộ phận Kỹ thuật – SUG',
  'Khu vực': 'W1,W2,W3,W4,Thấp tầng',
  'Ca': 'Ca 1 (06:00–14:00),Ca 2 (14:00–22:00),Ca 3 (22:00–06:00),Hành chính (08:00–17:00)',
  'Hạn xử lý Khẩn (giờ)': 4,
  'Hạn xử lý Cao (giờ)': 24,
  'Hạn xử lý Thường (giờ)': 72,
  'Báo bảo trì trước (ngày)': 7,
  'Báo chứng chỉ trước (ngày)': 30,
  'Giờ gửi nhắc việc hằng ngày': 7,
  'Link trang': '',
  'Báo phiếu sắp đến hạn (ngày)': 2,
  'Bot nghe tin thoại trong nhóm': 'Không',
  'Nhân sự CSKH': '',
  'Nhân sự An ninh': '',
  'Nhân sự Vệ sinh môi trường': '',
  'Nhân sự Cây xanh': ''
};

/** Từ điển nội bộ mẫu – BQL sửa/bổ sung trong trang tính "Từ điển" hoặc bằng lệnh /tu. */
const TU_DIEN_MAU = [
  ['MSB', 'Tủ điện tổng hạ thế (Main Switch Board)'],
  ['DB', 'Tủ điện phân phối tầng / khu (Distribution Board)'],
  ['ATS', 'Bộ chuyển nguồn tự động lưới – máy phát'],
  ['MPĐ', 'Máy phát điện'],
  ['TM', 'Thang máy (TM1, TM2… là số thang)'],
  ['tum, tầng tum', 'Tầng mái kỹ thuật trên cùng của tòa'],
  ['nhảy CB, nhảy át', 'Aptomat (CB) bị ngắt, mất điện nhánh'],
  ['ELV', 'Hệ điện nhẹ: camera, mạng, truyền hình, kiểm soát ra vào'],
  ['BH / BT / VH', 'Bảo hành / Bảo trì / Vận hành'],
  ['NT', 'Nhà thầu'],
  ['CĐT', 'Chủ đầu tư'],
  ['BQL', 'Ban quản lý'],
  ['KTV', 'Kỹ thuật viên'],
  ['TT', 'Khu thấp tầng'],
  ['CT', 'Cao tầng chung (việc chung nhiều tòa W1–W4)']
];

const VAI_TRO = ['Quản lý', 'Trưởng ca'];
const TT_NV = ['Đang làm', 'Tạm nghỉ', 'Nghỉ việc'];
const CHAM = ['Có mặt', 'Đi muộn', 'Về sớm', 'Nghỉ phép', 'Vắng có phép', 'Vắng không phép', 'Nghỉ bù'];
const NGUON = ['CSKH / Cư dân', 'Bảo vệ', 'Tuần tra', 'Bảo trì', 'Ban quản lý', 'Chủ đầu tư', 'Nội bộ KT'];
const HE_THONG = ['Điện', 'Cấp thoát nước / Bơm', 'PCCC', 'Thang máy', 'Máy phát', 'Camera / ELV', 'Chiếu sáng',
  'Thông gió / Điều hòa', 'Kiến trúc / Hoàn thiện', 'Cửa / Khóa', 'Khác'];
const MUC = ['Khẩn', 'Cao', 'Thường'];
const PHAN_LOAI = ['Chưa xác định', 'Bảo hành', 'Bảo trì', 'Vận hành'];
const DON_VI = ['Nội bộ KT', 'Nhà thầu bảo hành', 'Đơn vị bảo trì thuê ngoài', 'Chủ đầu tư', 'Cư dân tự xử lý', 'Nội bộ bộ phận'];
const TT_PHIEU = ['Mới', 'Đã giao', 'Đang xử lý', 'Chờ nhà thầu / vật tư', 'Hoàn thành', 'Hủy'];
const TT_MO = ['Mới', 'Đã giao', 'Đang xử lý', 'Chờ nhà thầu / vật tư'];

/** Các bộ phận dùng chung bot. Mã phiếu = ma + yyMMdd + '-nnn' (KT261217-001, CSKH261217-001…).
 *  Mỗi bộ phận có bảng tồn đọng công bố riêng: thuộc tính CONG_BO_ID / CONG_BO_LINK (Kỹ thuật),
 *  CONG_BO_ID_<ma> / CONG_BO_LINK_<ma> (bộ phận khác) – tạo bằng hàm taoBangCongBoCacBoPhan. */
const BO_PHAN = [
  { ma: 'KT', ten: 'Kỹ thuật', tenDai: 'Phòng Kỹ thuật', goi: 'botkt',
    moTa: 'điện, nước, bơm, PCCC, thang máy, máy phát, chiếu sáng, camera/ELV, cửa, hoàn thiện…' },
  { ma: 'CSKH', ten: 'CSKH', tenDai: 'Bộ phận Chăm sóc khách hàng (CSKH)', goi: 'botcskh',
    moTa: 'phản ánh, yêu cầu, khiếu nại của cư dân; thông báo; hồ sơ, thủ tục, đăng ký thẻ, thi công nội thất, phí dịch vụ…' },
  { ma: 'AN', ten: 'An ninh', tenDai: 'Bộ phận An ninh', goi: 'botan',
    moTa: 'trực gác, tuần tra, ra vào, xe và bãi đỗ, thẻ, sự cố an ninh, trật tự, hỗ trợ PCCC và cứu hộ…' },
  { ma: 'VSMT', ten: 'Vệ sinh môi trường', tenDai: 'Bộ phận Vệ sinh môi trường (VSMT)', goi: 'botvsmt',
    moTa: 'vệ sinh khu vực chung, rác và thu gom, phòng rác, côn trùng, khử khuẩn, nhà vệ sinh công cộng…' },
  { ma: 'CX', ten: 'Cây xanh', tenDai: 'Bộ phận Cây xanh', goi: 'botcx',
    moTa: 'tưới, cắt tỉa, trồng thay cây, bón phân, sâu bệnh, thảm cỏ, cảnh quan, hệ thống tưới…' }
];
const KHU_CHUNG = 'Toàn dự án';   // khu cho việc không gắn tòa/khu cụ thể (chỉ bộ phận ngoài Kỹ thuật)

function boPhan(ma) { return BO_PHAN.find(b => b.ma === ma) || BO_PHAN[0]; }
/** Bộ phận của một phiếu: cột Bộ phận, không có thì đoán theo đầu mã (phiếu cũ trống cột = Kỹ thuật). */
function bpCua(r) {
  const t = String(r && r.boPhan || '');
  const b = t && BO_PHAN.find(x => x.ten === t || x.ma === t);
  return b || bpTuMa(r && r.ma);
}
function bpTuMa(ma) {
  const m = /^([A-Z]+)\d{6}-\d{3}$/.exec(String(ma || '').toUpperCase());
  return (m && BO_PHAN.find(b => b.ma === m[1])) || BO_PHAN[0];
}
/** Tên bộ phận gõ trong lệnh (kt, cskh, an, an ninh, vsmt, cx, cây xanh…) → bộ phận hoặc null. */
function docBoPhan(x) {
  if (/\d/.test(String(x || ''))) return null;   // CX33, AN2… là mã căn/vị trí, không phải bộ phận
  const k = khongDau(x).toLowerCase().replace(/[^a-z]/g, '');
  const map = { kt: 'KT', kythuat: 'KT', botkt: 'KT', cskh: 'CSKH', botcskh: 'CSKH', an: 'AN', anninh: 'AN', baove: 'AN', botan: 'AN',
    vsmt: 'VSMT', vesinh: 'VSMT', vesinhmoitruong: 'VSMT', moitruong: 'VSMT', botvsmt: 'VSMT', cx: 'CX', cayxanh: 'CX', botcx: 'CX', bocx: 'CX' };
  return map[k] ? boPhan(map[k]) : null;
}
/** Tiền tố gọi bot ở đầu tin → { bp, con: phần còn lại } hoặc null.
 *  botkt / bot / kt → Kỹ thuật; botcskh, botan, botvsmt, botcx (cả "bocx"); cũng nhận "bot cskh", "bot an ninh"… */
function docTienTo(text) {
  const s = String(text || '');
  const m = /^\s*(botcskh|botvsmt|botkt|botcx|bocx|botan|bot\s+(?:cskh|vsmt|cx|kt|an\s+ninh)|bot|kt)\b[\s,:.\-]*/i.exec(khongDau(s));
  if (!m) return null;
  const tag = m[1].toLowerCase().replace(/\s+/g, '');
  const bp = tag === 'bot' || tag === 'kt' ? BO_PHAN[0] : docBoPhan(tag.replace(/ninh$/, '')) || BO_PHAN[0];
  return { bp: bp, con: s.slice(m[0].length).trim() };
}
/** Mã ngắn để hiển thị: KT261208-003 → 1208-003 (như cũ); CSKH261217-001 → CSKH1217-001. */
function maNgan(ma) {
  const m = /^([A-Z]+)\d{2}(\d{4}-\d{3})$/.exec(String(ma || ''));
  return m ? (m[1] === 'KT' ? m[2] : m[1] + m[2]) : String(ma || '');
}
const RE_MA = new RegExp('\\b(?:' + BO_PHAN.map(b => b.ma).join('|') + ')\\d{6}-\\d{3}\\b');
/** Khu hợp lệ cho bộ phận: Kỹ thuật giữ nguyên danh sách khu; bộ phận khác có thêm "Toàn dự án". */
function khuHopLe(bp) {
  const ds = dsKhu();
  return (!bp || bp.ma === 'KT' || ds.indexOf(KHU_CHUNG) >= 0) ? ds : ds.concat([KHU_CHUNG]);
}
/** Che số điện thoại, số CCCD trước khi gửi ra AI (gói Gemini miễn phí có thể dùng nội dung để cải tiến). */
function cheSo(s) {
  return String(s || '').replace(/(?:\+?84|0)(?:[\s.]?\d){9}\b/g, '[SĐT]').replace(/\b\d{12}\b/g, '[CCCD]');
}
function nhanSuBoPhan(bp) {
  if (bp.ma === 'KT') return docBang('Nhân viên').filter(r => r.ma && r.trangThai !== 'Nghỉ việc').map(r => r.ten);
  return dsTach(cauHinh()['Nhân sự ' + bp.ten]);
}
const LOAI_CC = ['An toàn điện', 'PCCC & CNCH', 'Làm việc trên cao', 'An toàn vệ sinh lao động', 'Vận hành thang máy',
  'Vận hành thiết bị áp lực', 'Vận hành máy phát', 'Sơ cấp cứu', 'Khác'];

/* ---------- Dữ liệu mẫu ban đầu (BQL sửa trực tiếp trong Sheet) ---------- */

const MAU_KT = [
  // [áp dụng, cụm, nội dung, kiểu, đơn vị, min, max, tần suất]
  ['Cao tầng', 'Phòng bơm sinh hoạt', 'Áp lực đường ống đẩy', 'Số', 'bar', 3, 8, 'Mỗi ca'],
  ['Cao tầng', 'Phòng bơm sinh hoạt', 'Mức nước bể ngầm', 'Số', '%', 40, 100, 'Mỗi ca'],
  ['Cao tầng', 'Phòng bơm sinh hoạt', 'Tủ điều khiển ở chế độ AUTO, không báo lỗi biến tần', 'Đạt/Không', '', '', '', 'Mỗi ca'],
  ['Cao tầng', 'Phòng bơm sinh hoạt', 'Không rò rỉ, không đọng nước sàn, không tiếng lạ', 'Đạt/Không', '', '', '', 'Mỗi ca'],
  ['Cao tầng', 'Phòng bơm PCCC', 'Áp lực hệ thống chữa cháy', 'Số', 'bar', 6, 12, 'Mỗi ca'],
  ['Cao tầng', 'Phòng bơm PCCC', 'Tủ bơm điện, bơm diesel, bơm bù ở chế độ AUTO', 'Đạt/Không', '', '', '', 'Mỗi ca'],
  ['Cao tầng', 'Phòng bơm PCCC', 'Mức nhiên liệu bơm diesel', 'Số', '%', 70, 100, 'Hằng ngày'],
  ['Cao tầng', 'Máy phát điện', 'Mức dầu DO trong bồn', 'Số', '%', 60, 100, 'Hằng ngày'],
  ['Cao tầng', 'Máy phát điện', 'Điện áp ắc quy khởi động', 'Số', 'V', 24, 28.8, 'Hằng ngày'],
  ['Cao tầng', 'Máy phát điện', 'Tủ ATS ở chế độ AUTO, không rò rỉ dầu/nước làm mát', 'Đạt/Không', '', '', '', 'Hằng ngày'],
  ['Cao tầng', 'Tủ điện tổng / MSB', 'Điện áp pha (thấp nhất trong 3 pha)', 'Số', 'V', 210, 240, 'Mỗi ca'],
  ['Cao tầng', 'Tủ điện tổng / MSB', 'Không mùi khét, không phát nhiệt bất thường, đèn báo bình thường', 'Đạt/Không', '', '', '', 'Mỗi ca'],
  ['Cao tầng', 'Tủ trung tâm báo cháy', 'Không có tín hiệu lỗi / báo cháy chưa xử lý', 'Đạt/Không', '', '', '', 'Mỗi ca'],
  ['Cao tầng', 'Tủ trung tâm báo cháy', 'Nguồn chính và ắc quy dự phòng bình thường', 'Đạt/Không', '', '', '', 'Hằng ngày'],
  ['Cao tầng', 'Thang máy', 'Các thang hoạt động bình thường, không tiếng động lạ', 'Đạt/Không', '', '', '', 'Mỗi ca'],
  ['Cao tầng', 'Thang máy', 'Đèn, quạt cabin, điện thoại/intercom cứu hộ hoạt động', 'Đạt/Không', '', '', '', 'Hằng ngày'],
  ['Cao tầng', 'Phòng máy thang / Tum mái', 'Không thấm dột, cửa khóa chốt chắc chắn', 'Đạt/Không', '', '', '', 'Hằng ngày'],
  ['Cao tầng', 'Tầng hầm', 'Hố thu, bơm nước thải tầng hầm hoạt động, không ngập', 'Đạt/Không', '', '', '', 'Mỗi ca'],
  ['Cao tầng', 'Tầng hầm', 'Cửa chống ngập sẵn sàng, quạt thông gió hoạt động', 'Đạt/Không', '', '', '', 'Hằng ngày'],
  ['Cao tầng', 'Hành lang / Thang bộ', 'Đèn chiếu sáng, đèn EXIT, đèn sự cố đủ sáng', 'Đạt/Không', '', '', '', 'Hằng ngày'],
  ['Cao tầng', 'Hành lang / Thang bộ', 'Cửa chống cháy đóng kín, có tay co, không bị chèn', 'Đạt/Không', '', '', '', 'Hằng ngày'],
  ['Thấp tầng', 'Chiếu sáng công cộng', 'Đèn đường, đèn cảnh quan các tuyến sáng đủ, đúng chế độ AUTO', 'Đạt/Không', '', '', '', 'Hằng ngày'],
  ['Thấp tầng', 'Chiếu sáng công cộng', 'Tủ điện chiếu sáng không nhảy CB, không chạm chập', 'Đạt/Không', '', '', '', 'Hằng ngày'],
  ['Thấp tầng', 'Cấp nước', 'Hố đồng hồ nước tổng khô, bơm hố hoạt động', 'Đạt/Không', '', '', '', 'Hằng ngày'],
  ['Thấp tầng', 'Thoát nước', 'Hố ga, cửa thu nước mưa không tắc', 'Đạt/Không', '', '', '', 'Hằng tuần']
];

const KH_BT_CAO = [
  // [hệ thống, công việc, chu kỳ ngày, đơn vị]
  ['Thang máy', 'Bảo trì định kỳ thang máy (theo HĐ bảo trì)', 30, 'Đơn vị bảo trì thuê ngoài'],
  ['Máy phát', 'Chạy thử máy phát không tải', 7, 'Nội bộ KT'],
  ['PCCC', 'Chạy thử bơm chữa cháy (điện + diesel)', 7, 'Nội bộ KT'],
  ['PCCC', 'Kiểm tra bình chữa cháy, tủ họng nước vách tường', 30, 'Nội bộ KT'],
  ['PCCC', 'Thử đầu báo, nút ấn, chuông đèn báo cháy theo tầng', 90, 'Nội bộ KT'],
  ['Điện', 'Vệ sinh, siết đầu cốt tủ điện tổng và tủ tầng', 180, 'Nội bộ KT'],
  ['Cấp thoát nước / Bơm', 'Bảo dưỡng bơm sinh hoạt, kiểm tra bình tích áp', 90, 'Nội bộ KT'],
  ['Cấp thoát nước / Bơm', 'Súc rửa bể nước sinh hoạt', 180, 'Đơn vị bảo trì thuê ngoài'],
  ['Cấp thoát nước / Bơm', 'Lấy mẫu xét nghiệm nước sinh hoạt', 90, 'Đơn vị bảo trì thuê ngoài'],
  ['Chiếu sáng', 'Thử đèn sự cố, đèn EXIT (ngắt nguồn)', 30, 'Nội bộ KT']
];
const KH_BT_THAP = [
  ['Chiếu sáng', 'Kiểm tra tủ điện chiếu sáng công cộng, đồng hồ hẹn giờ', 30, 'Nội bộ KT'],
  ['Cấp thoát nước / Bơm', 'Nạo vét hố ga, mương thoát nước', 90, 'Đơn vị bảo trì thuê ngoài']
];

/* ======================= CỔNG VÀO ======================= */

const CONG_KHAI = {
  dangNhap: dangNhap, boot: boot, tongQuan: tongQuan,
  caLay: caLay, caLuuLich: caLuuLich, chamCongLuu: chamCongLuu, giaoCaLuu: giaoCaLuu, chamCongThang: chamCongThang,
  phieuDs: phieuDs, phieuTao: phieuTao, phieuCapNhat: phieuCapNhat,
  tuanTraLuu: tuanTraLuu, tuanTraDs: tuanTraDs,
  baoTriDs: baoTriDs, baoTriGhi: baoTriGhi,
  nhanSuDs: nhanSuDs, nhanVienLuu: nhanVienLuu, chungChiLuu: chungChiLuu,
  telegram: telegram
};

function doPost(e) {
  let out;
  try {
    const req = JSON.parse(e && e.postData && e.postData.contents || '{}');
    const fn = CONG_KHAI[req.fn];
    if (!fn) throw new Error('Yêu cầu không hợp lệ.');
    out = { ok: true, data: fn.apply(null, Array.isArray(req.args) ? req.args : []) };
  } catch (err) {
    out = { ok: false, error: String(err && err.message || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return ContentService.createTextOutput('Máy chủ quản lý nhân sự kỹ thuật SUG đang chạy.');
}

/* ======================= CÀI ĐẶT ======================= */

/** Chạy một lần sau khi dán code: tạo trang tính, dữ liệu mẫu, tài khoản quản lý đầu tiên, lịch nhắc hằng ngày. */
function caiDat() {
  Object.keys(COT).forEach(ten => { taoSheet(ten); boSungCot(ten); });
  const ch = sheet('Cấu hình');
  const daCo = docBang('Cấu hình').map(r => r.khoa);
  Object.keys(MAC_DINH).forEach(k => { if (daCo.indexOf(k) < 0) ch.appendRow([k, MAC_DINH[k]]); });

  if (!docBang('Mẫu kiểm tra').length) {
    let n = 0;
    MAU_KT.forEach(m => {
      n++;
      themDong('Mẫu kiểm tra', { ma: (m[0] === 'Cao tầng' ? 'CT' : 'TT') + ('0' + n).slice(-2), apDung: m[0], cum: m[1], noiDung: m[2],
        kieu: m[3], donViDo: m[4], min: m[5], max: m[6], tanSuat: m[7], dangDung: 'Có' });
    });
  }
  if (!docBang('Kế hoạch bảo trì').length) {
    const khu = dsKhu();
    khu.forEach(k => {
      const ds = /^W\d/i.test(k) ? KH_BT_CAO : KH_BT_THAP;
      ds.forEach((m, i) => themDong('Kế hoạch bảo trì', { ma: k.replace(/\s/g, '').slice(0, 4).toUpperCase() + '-BT' + ('0' + (i + 1)).slice(-2),
        khu: k, heThong: m[0], maTB: '', congViec: m[1], chuKy: m[2], lanCuoi: '', denHan: '', donVi: m[3], dangDung: 'Có',
        ghiChu: 'Chu kỳ tạm – chỉnh theo HĐ bảo trì, khuyến cáo NSX và quy định hiện hành' }));
    });
  }
  if (!docBang('Tài khoản').length) {
    const pin = String(100000 + Math.floor(Math.random() * 900000));
    themDong('Tài khoản', { ten: 'Quản lý KT', pin: pin, vaiTro: 'Quản lý', dangDung: 'Có', ghiChu: 'Tài khoản đầu tiên – đổi tên, đổi PIN' });
    Logger.log('Mã PIN tài khoản Quản lý đầu tiên: ' + pin);
  }
  if (!docBang('Từ điển').length) TU_DIEN_MAU.forEach(m => themDong('Từ điển', { tu: m[0], nghia: m[1], ghiChu: 'Mẫu ban đầu' }));
  datValidation();
  thuMucAnh();
  caiNhacHangNgay();
  Logger.log('Đã cài đặt xong.');
}

function datValidation() {
  const ds = (ten, key, list) => {
    const s = sheet(ten), c = COT[ten].findIndex(x => x[0] === key) + 1;
    s.getRange(2, c, s.getMaxRows() - 1, 1).setDataValidation(
      SpreadsheetApp.newDataValidation().requireValueInList(list, true).setAllowInvalid(false).build());
  };
  ds('Tài khoản', 'vaiTro', VAI_TRO);
  ds('Tài khoản', 'dangDung', ['Có', 'Không']);
  ds('Nhân viên', 'trangThai', TT_NV);
  ds('Phiếu việc', 'trangThai', TT_PHIEU);
  ds('Phiếu việc', 'muc', MUC);
  ds('Phiếu việc', 'phanLoai', PHAN_LOAI);
  ds('Phiếu việc', 'boPhan', BO_PHAN.map(b => b.ten));
  ds('Mẫu kiểm tra', 'kieu', ['Đạt/Không', 'Số']);
  ds('Mẫu kiểm tra', 'dangDung', ['Có', 'Không']);
  ds('Kế hoạch bảo trì', 'dangDung', ['Có', 'Không']);
  ds('Chứng chỉ', 'loai', LOAI_CC);
  ds('Telegram', 'vaiTro', ['Quản lý', 'Nhân viên']);
  ds('Telegram', 'trangThai', ['Được phép', 'Chờ duyệt', 'Khóa']);
}

/** Trang tính đã có từ bản cũ: thêm tiêu đề các cột mới vào cuối dòng 1 (không xê dịch cột cũ). */
function boSungCot(ten) {
  const s = sheet(ten), h = COT[ten].map(c => c[1]);
  const cu = s.getRange(1, 1, 1, h.length).getDisplayValues()[0];
  h.forEach((t, i) => { if (!String(cu[i] || '').trim()) s.getRange(1, i + 1).setValue(t).setFontWeight('bold').setBackground('#e6f0ea'); });
}

function taoSheet(ten) {
  const ss = bangTinh();
  let s = ss.getSheetByName(ten);
  if (!s) s = ss.insertSheet(ten);
  if (s.getLastRow() === 0) {
    const h = COT[ten].map(c => c[1]);
    s.appendRow(h);
    s.getRange(1, 1, 1, h.length).setFontWeight('bold').setBackground('#e6f0ea');
    s.setFrozenRows(1);
  }
  return s;
}

function sheet(ten) {
  const s = bangTinh().getSheetByName(ten);
  if (!s) throw new Error('Chưa cài đặt máy chủ (thiếu trang tính "' + ten + '"). Hãy chạy hàm caiDat.');
  return s;
}

/** Đọc toàn bộ trang tính thành danh sách đối tượng (giá trị hiển thị, dạng chữ). */
function docBang(ten) {
  const s = sheet(ten), n = s.getLastRow(), cot = COT[ten];
  if (n < 2) return [];
  return s.getRange(2, 1, n - 1, cot.length).getDisplayValues().map((r, i) => {
    const o = { _r: i + 2 };
    cot.forEach((c, j) => { o[c[0]] = String(r[j] == null ? '' : r[j]).trim(); });
    return o;
  });
}

function hang(ten, obj) { return COT[ten].map(c => txt(obj[c[0]])); }
function themDong(ten, obj) { sheet(ten).appendRow(hang(ten, obj)); }
function ghiDong(ten, r, obj) { sheet(ten).getRange(r, 1, 1, COT[ten].length).setValues([hang(ten, obj)]); }

function cauHinh() {
  const cache = CacheService.getScriptCache(), c = cache.get('cauhinh');
  if (c) return JSON.parse(c);
  const out = Object.assign({}, MAC_DINH);
  const s = bangTinh().getSheetByName('Cấu hình');
  if (s) docBang('Cấu hình').forEach(r => { if (r.khoa) out[r.khoa] = r.giaTri; });
  cache.put('cauhinh', JSON.stringify(out), 300);
  return out;
}
function dsTach(v) { return String(v || '').split(',').map(x => x.trim()).filter(Boolean); }
function dsKhu() { return dsTach(cauHinh()['Khu vực']); }
function dsCa() { return dsTach(cauHinh()['Ca']); }

function thuMucAnh() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { /* tạo lại */ } }
  const f = DriveApp.createFolder('Kỹ thuật SUG – ảnh phiếu việc');
  props.setProperty('FOLDER_ID', f.getId());
  return f;
}

/* ======================= ĐĂNG NHẬP ======================= */

function dangNhap(pin) {
  const cache = CacheService.getScriptCache();
  const sai = Number(cache.get('sai_pin') || 0);
  if (sai >= 8) throw new Error('Nhập sai quá nhiều lần. Thử lại sau 15 phút.');
  pin = String(pin || '').replace(/\D/g, '');
  const tk = pin.length >= 6 ? docBang('Tài khoản').find(r => r.pin.replace(/\D/g, '') === pin && r.dangDung !== 'Không') : null;
  if (!tk) {
    cache.put('sai_pin', String(sai + 1), 900);
    throw new Error('Mã PIN không đúng.');
  }
  const token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 8);
  const u = { ten: tk.ten, vaiTro: VAI_TRO.indexOf(tk.vaiTro) >= 0 ? tk.vaiTro : 'Trưởng ca' };
  cache.put('tk_' + token, JSON.stringify(u), PHIEN_GIO * 3600);
  ghiNhatKy(u.ten, 'Đăng nhập', '');
  return { token: token, ten: u.ten, vaiTro: u.vaiTro, boot: dulieuBoot() };
}

function nguoiDung(token, canQuanLy) {
  const c = token && CacheService.getScriptCache().get('tk_' + String(token));
  if (!c) throw new Error('PHIEN_HET: Phiên đăng nhập đã hết, vui lòng nhập lại mã PIN.');
  const u = JSON.parse(c);
  if (canQuanLy && u.vaiTro !== 'Quản lý') throw new Error('Chỉ tài khoản Quản lý được làm việc này.');
  return u;
}

function boot(token) { nguoiDung(token); return dulieuBoot(); }

function dulieuBoot() {
  const c = cauHinh();
  return {
    tenDonVi: c['Tên đơn vị'], khu: dsKhu(), ca: dsCa(), homNay: homNay(),
    nhanVien: docBang('Nhân viên').filter(r => r.ma && r.trangThai !== 'Nghỉ việc')
      .map(r => ({ ma: r.ma, ten: r.ten, chucDanh: r.chucDanh, khu: r.khu, sdt: r.sdt, trangThai: r.trangThai })),
    mau: docBang('Mẫu kiểm tra').filter(r => r.ma && r.dangDung !== 'Không')
      .map(r => ({ ma: r.ma, apDung: r.apDung, cum: r.cum, noiDung: r.noiDung, kieu: r.kieu, dv: r.donViDo, min: r.min, max: r.max, tanSuat: r.tanSuat })),
    ds: { cham: CHAM, nguon: NGUON, heThong: HE_THONG, muc: MUC, phanLoai: PHAN_LOAI, donVi: DON_VI, ttPhieu: TT_PHIEU,
      ttNV: TT_NV, loaiCC: LOAI_CC },
    han: { 'Khẩn': Number(c['Hạn xử lý Khẩn (giờ)']) || 4, 'Cao': Number(c['Hạn xử lý Cao (giờ)']) || 24, 'Thường': Number(c['Hạn xử lý Thường (giờ)']) || 72 }
  };
}

/* ======================= TỔNG QUAN ======================= */

function tongQuan(token) {
  nguoiDung(token);
  const c = cauHinh(), nay = homNay(), bayGio = ngayGio(new Date());
  const phieu = docBang('Phiếu việc').filter(r => r.ma && bpCua(r).ma === 'KT');   // trang web là của Phòng Kỹ thuật
  const mo = phieu.filter(r => TT_MO.indexOf(r.trangThai) >= 0);
  const quaHan = mo.filter(r => r.han && r.han < bayGio);
  const theoKhu = {};
  mo.forEach(r => { theoKhu[r.khu || '?'] = (theoKhu[r.khu || '?'] || 0) + 1; });
  const theoHT = {};
  mo.forEach(r => { theoHT[r.heThong || 'Khác'] = (theoHT[r.heThong || 'Khác'] || 0) + 1; });
  const xong7 = phieu.filter(r => r.trangThai === 'Hoàn thành' && r.xongLuc >= congNgay(nay, -6));
  const dungHan7 = xong7.filter(r => !r.han || r.xongLuc <= r.han).length;

  const cc = docBang('Chấm công').filter(r => r.ngay === nay);
  const tt = docBang('Tuần tra').filter(r => r.ngay === nay);
  const luot = {}; tt.forEach(r => { luot[r.luot] = 1; });

  const bt = trangThaiBaoTri();
  const ccHet = chungChiSapHet();

  return {
    homNay: nay,
    phieu: { mo: mo.length, quaHan: quaHan.length, khan: mo.filter(r => r.muc === 'Khẩn').length,
      choNhaThau: mo.filter(r => r.trangThai === 'Chờ nhà thầu / vật tư').length,
      baoHanh: mo.filter(r => r.phanLoai === 'Bảo hành').length, chuaPhanLoai: mo.filter(r => !r.phanLoai || r.phanLoai === 'Chưa xác định').length,
      xong7: xong7.length, dungHan7: dungHan7, theoKhu: theoKhu, theoHT: theoHT,
      dsQuaHan: quaHan.sort((a, b) => a.han < b.han ? -1 : 1).slice(0, 8).map(rutGonPhieu) },
    cong: { coMat: cc.filter(r => ['Có mặt', 'Đi muộn', 'Về sớm'].indexOf(r.trangThai) >= 0).length,
      vang: cc.filter(r => /Vắng|Nghỉ/.test(r.trangThai)).length, daCham: cc.length,
      caDaCham: Array.from(new Set(cc.map(r => r.ca))) },
    tuanTra: { luot: Object.keys(luot).length, batThuong: tt.filter(r => r.dat === 'Không đạt').length },
    baoTri: { quaHan: bt.filter(r => r.tinhTrang === 'Quá hạn').length, sapDen: bt.filter(r => r.tinhTrang === 'Sắp đến hạn').length,
      chuaCo: bt.filter(r => r.tinhTrang === 'Chưa có lần đầu').length,
      ds: bt.filter(r => r.tinhTrang === 'Quá hạn' || r.tinhTrang === 'Sắp đến hạn').slice(0, 8) },
    chungChi: ccHet,
    baoTruocCC: Number(c['Báo chứng chỉ trước (ngày)']) || 30
  };
}

/* ======================= CA TRỰC & CHẤM CÔNG ======================= */

function caLay(token, ngay, ca) {
  nguoiDung(token);
  ngay = chuanNgay(ngay) || homNay();
  const lich = docBang('Lịch ca').filter(r => r.ngay === ngay && (!ca || r.ca === ca));
  const cham = docBang('Chấm công').filter(r => r.ngay === ngay && (!ca || r.ca === ca));
  const giao = docBang('Sổ giao ca').filter(r => r.ngay === ngay && (!ca || r.ca === ca));
  // tồn đọng của ca liền trước để nhắc trưởng ca
  const truoc = docBang('Sổ giao ca').filter(r => r.ngay < ngay || (r.ngay === ngay && ca && dsCa().indexOf(r.ca) < dsCa().indexOf(ca)))
    .sort((a, b) => (a.ngay + a.luc) < (b.ngay + b.luc) ? 1 : -1).slice(0, 3);
  return { ngay: ngay, ca: ca, lich: lich.map(sach), cham: cham.map(sach), giao: giao.map(sach), giaoTruoc: truoc.map(sach) };
}

/** Thay lịch ca của một ngày + ca bằng danh sách mới. ds = [{maNV, khu, ghiChu}] */
function caLuuLich(token, ngay, ca, ds, denNgay) {
  const u = nguoiDung(token);
  ngay = chuanNgay(ngay) || loi('Ngày không hợp lệ.');
  if (dsCa().indexOf(ca) < 0) loi('Ca không hợp lệ.');
  const nv = mapNV();
  ds = (Array.isArray(ds) ? ds : []).filter(x => nv[x.maNV]);
  const cuoi = chuanNgay(denNgay) || ngay;
  if (cuoi < ngay || ngayCach(ngay, cuoi) > 31) loi('Khoảng ngày lặp lịch tối đa 31 ngày.');
  return voiKhoa(() => {
    const s = sheet('Lịch ca');
    const ngays = [];
    for (let d = ngay; d <= cuoi; d = congNgay(d, 1)) ngays.push(d);
    // xóa dòng cũ (từ dưới lên)
    docBang('Lịch ca').filter(r => ngays.indexOf(r.ngay) >= 0 && r.ca === ca).map(r => r._r).sort((a, b) => b - a)
      .forEach(r => s.deleteRow(r));
    const luc = ngayGio(new Date());
    ngays.forEach(d => ds.forEach(x => themDong('Lịch ca', { ngay: d, ca: ca, khu: chu(x.khu, 30) || nv[x.maNV].khu, maNV: x.maNV,
      ten: nv[x.maNV].ten, ghiChu: chu(x.ghiChu, 200), nguoiNhap: u.ten, luc: luc })));
    ghiNhatKy(u.ten, 'Xếp lịch ca', ca + ' ' + ngay + (cuoi !== ngay ? '→' + cuoi : '') + ': ' + ds.length + ' người');
    return { soNgay: ngays.length, soNguoi: ds.length };
  });
}

/** Chấm công cho một ngày + ca. ds = [{maNV, trangThai, gioVao, gioRa, tangCa, ghiChu, khu}] (ghi đè theo Ngày+Ca+Mã NV) */
function chamCongLuu(token, ngay, ca, ds) {
  const u = nguoiDung(token);
  ngay = chuanNgay(ngay) || loi('Ngày không hợp lệ.');
  if (ngay > homNay()) loi('Không chấm công cho ngày chưa tới.');
  if (dsCa().indexOf(ca) < 0) loi('Ca không hợp lệ.');
  const nv = mapNV();
  ds = Array.isArray(ds) ? ds : [];
  ds.forEach(x => {
    if (!nv[x.maNV]) loi('Không có nhân viên mã ' + x.maNV + '.');
    if (CHAM.indexOf(x.trangThai) < 0) loi('Trạng thái chấm công của ' + nv[x.maNV].ten + ' chưa chọn.');
    if (x.gioVao && !/^\d{1,2}:\d{2}$/.test(x.gioVao)) loi('Giờ vào của ' + nv[x.maNV].ten + ' chưa đúng dạng 07:30.');
    if (x.gioRa && !/^\d{1,2}:\d{2}$/.test(x.gioRa)) loi('Giờ ra của ' + nv[x.maNV].ten + ' chưa đúng dạng 17:00.');
    const tc = Number(x.tangCa || 0);
    if (!(tc >= 0 && tc <= 16)) loi('Số giờ tăng ca của ' + nv[x.maNV].ten + ' không hợp lệ.');
  });
  return voiKhoa(() => {
    const cu = {};
    docBang('Chấm công').filter(r => r.ngay === ngay && r.ca === ca).forEach(r => { cu[r.maNV] = r._r; });
    const luc = ngayGio(new Date());
    ds.forEach(x => {
      const o = { ngay: ngay, ca: ca, maNV: x.maNV, ten: nv[x.maNV].ten, khu: chu(x.khu, 30) || nv[x.maNV].khu, trangThai: x.trangThai,
        gioVao: x.gioVao || '', gioRa: x.gioRa || '', tangCa: Number(x.tangCa || 0) || '', ghiChu: chu(x.ghiChu, 200), nguoiNhap: u.ten, luc: luc };
      if (cu[x.maNV]) ghiDong('Chấm công', cu[x.maNV], o); else themDong('Chấm công', o);
    });
    ghiNhatKy(u.ten, 'Chấm công', ca + ' ' + ngay + ': ' + ds.length + ' người');
    return { soNguoi: ds.length };
  });
}

function giaoCaLuu(token, d) {
  const u = nguoiDung(token);
  d = d || {};
  const ngay = chuanNgay(d.ngay) || loi('Ngày không hợp lệ.');
  if (dsCa().indexOf(d.ca) < 0) loi('Ca không hợp lệ.');
  const noiDung = chu(d.noiDung, 3000);
  if (noiDung.length < 5) loi('Vui lòng ghi công việc đã làm trong ca.');
  const o = { ngay: ngay, ca: d.ca, khu: chu(d.khu, 60) || 'Tất cả', truongCa: u.ten, noiDung: noiDung,
    tonDong: chu(d.tonDong, 3000), nguoiNhan: chu(d.nguoiNhan, 60), luc: ngayGio(new Date()) };
  voiKhoa(() => {
    const cu = docBang('Sổ giao ca').find(r => r.ngay === ngay && r.ca === d.ca && r.khu === o.khu);
    if (cu) ghiDong('Sổ giao ca', cu._r, o); else themDong('Sổ giao ca', o);
  });
  if (o.tonDong) baoTelegram('📒 <b>Giao ca ' + e(d.ca) + ' – ' + e(hienNgay(ngay)) + '</b> (' + e(o.khu) + ')\nTrưởng ca: ' + e(u.ten) +
    (o.nguoiNhan ? ' → ' + e(o.nguoiNhan) : '') + '\n<b>Tồn đọng:</b>\n' + e(o.tonDong));
  ghiNhatKy(u.ten, 'Sổ giao ca', d.ca + ' ' + ngay);
  return o;
}

/** Tổng hợp chấm công một tháng (yyyy-MM) theo nhân viên. */
function chamCongThang(token, thang) {
  nguoiDung(token);
  thang = /^\d{4}-\d{2}$/.test(String(thang)) ? thang : homNay().slice(0, 7);
  const nv = mapNV(true), out = {};
  docBang('Chấm công').filter(r => r.ngay.slice(0, 7) === thang).forEach(r => {
    const o = out[r.maNV] = out[r.maNV] || { maNV: r.maNV, ten: (nv[r.maNV] || {}).ten || r.ten, ca: 0, coMat: 0, diMuon: 0, veSom: 0,
      phep: 0, vangCP: 0, vangKP: 0, nghiBu: 0, tangCa: 0, ngay: {} };
    o.ca++;
    const t = r.trangThai;
    if (t === 'Có mặt') o.coMat++; else if (t === 'Đi muộn') o.diMuon++; else if (t === 'Về sớm') o.veSom++;
    else if (t === 'Nghỉ phép') o.phep++; else if (t === 'Vắng có phép') o.vangCP++; else if (t === 'Vắng không phép') o.vangKP++;
    else if (t === 'Nghỉ bù') o.nghiBu++;
    o.tangCa += Number(String(r.tangCa).replace(',', '.')) || 0;
    const d = Number(r.ngay.slice(8, 10));
    o.ngay[d] = (o.ngay[d] ? o.ngay[d] + ' ' : '') + kyHieu(t);
  });
  return { thang: thang, soNgay: soNgayThang(thang), ds: Object.keys(out).map(k => out[k]).sort((a, b) => a.ten < b.ten ? -1 : 1) };
}
function kyHieu(t) {
  return { 'Có mặt': 'X', 'Đi muộn': 'M', 'Về sớm': 'S', 'Nghỉ phép': 'P', 'Vắng có phép': 'V', 'Vắng không phép': 'K', 'Nghỉ bù': 'B' }[t] || '?';
}

/* ======================= PHIẾU CÔNG VIỆC ======================= */

function phieuDs(token, loc) {
  nguoiDung(token);
  loc = loc || {};
  const tu = congNgay(homNay(), -(Number(loc.soNgay) || 60));
  const bayGio = ngayGio(new Date());
  return docBang('Phiếu việc').filter(r => r.ma && bpCua(r).ma === 'KT' && (TT_MO.indexOf(r.trangThai) >= 0 || r.taoLuc.slice(0, 10) >= tu))
    .map(r => { const o = sach(r); o.quaHan = TT_MO.indexOf(r.trangThai) >= 0 && r.han && r.han < bayGio; return o; })
    .sort((a, b) => a.taoLuc < b.taoLuc ? 1 : -1);
}

function phieuTao(token, d) {
  const u = nguoiDung(token);
  return taoPhieuNoiBo(u.ten, d || {});
}

function taoPhieuNoiBo(nguoi, d, opt) {
  opt = opt || {};
  const bp = boPhan(d.boPhan || 'KT');
  const laKT = bp.ma === 'KT';
  const khu = chu(d.khu, 30);
  if (khuHopLe(bp).indexOf(khu) < 0) loi('Vui lòng chọn khu vực.');
  const noiDung = chu(d.noiDung, 2000);
  if (noiDung.length < 5) loi('Vui lòng ghi nội dung công việc / sự cố.');
  const heThong = HE_THONG.indexOf(d.heThong) >= 0 ? d.heThong : 'Khác';
  const muc = MUC.indexOf(d.muc) >= 0 ? d.muc : 'Thường';
  const nguon = NGUON.indexOf(d.nguon) >= 0 ? d.nguon : laKT ? 'Nội bộ KT' : 'Ban quản lý';
  const phanLoai = PHAN_LOAI.indexOf(d.phanLoai) >= 0 ? d.phanLoai : 'Chưa xác định';
  const donVi = DON_VI.indexOf(d.donVi) >= 0 ? d.donVi : laKT ? 'Nội bộ KT' : 'Nội bộ bộ phận';
  const giaoCho = chu(d.giaoCho, 120);
  const now = new Date();
  const gio = Number(cauHinh()['Hạn xử lý ' + muc + ' (giờ)']) || { 'Khẩn': 4, 'Cao': 24, 'Thường': 72 }[muc];
  const han = chuanNgayGio(d.han) || ngayGio(new Date(now.getTime() + gio * 3600e3));
  const anh = luuAnh(d.anh, 'truoc').concat(Array.isArray(d.anhUrl) ? d.anhUrl : []);
  const kq = voiKhoa(() => {
    const ma = taoMaPhieu(bp);
    const o = { ma: ma, taoLuc: ngayGio(now), nguon: nguon, khu: khu, viTri: chu(d.viTri, 120), heThong: heThong, noiDung: noiDung,
      muc: muc, phanLoai: phanLoai, donVi: donVi, giaoCho: giaoCho, han: han, trangThai: giaoCho ? 'Đã giao' : 'Mới',
      ketQua: '', anhTruoc: anh.join('\n'), anhSau: '', nguoiTao: nguoi, capNhat: ngayGio(now), xongLuc: '', lienKet: chu(d.lienKet, 120),
      boPhan: bp.ten };
    themDong('Phiếu việc', o);
    ghiNhatKy(nguoi, 'Tạo phiếu', ma + ' – ' + khu + ' – ' + noiDung.slice(0, 80));
    if (!opt.imLang) baoTelegram((muc === 'Khẩn' ? '🚨' : muc === 'Cao' ? '🟠' : '🛠') + ' <b>Phiếu mới ' + e(ma) + '</b> · ' + e(muc) + (laKT ? '' : ' · ' + e(bp.ten)) + '\n' +
      e(khu) + (o.viTri ? ' – ' + e(o.viTri) : '') + ' · ' + e(heThong) + '\n' + e(noiDung) +
      '\nGiao: ' + e(giaoCho || 'chưa giao') + ' · Hạn: ' + e(hienNgayGio(han)) + '\nNgười tạo: ' + e(nguoi) + linkTrang('phieu=' + ma));
    return sach(o);
  });
  if (!opt.khongCongBo) capNhatCongBo(bp.ma);
  return kq;
}

function taoMaPhieu(bp) {
  const pre = (bp || BO_PHAN[0]).ma + Utilities.formatDate(new Date(), TZ, 'yyyyMMdd').slice(2) + '-';
  const s = sheet('Phiếu việc');
  let n = 0;
  if (s.getLastRow() > 1) s.getRange(2, 1, s.getLastRow() - 1, 1).getDisplayValues().forEach(r => {
    const m = String(r[0]); if (m.indexOf(pre) === 0) n = Math.max(n, Number(m.slice(pre.length)) || 0);
  });
  return pre + ('00' + (n + 1)).slice(-3);
}

function phieuCapNhat(token, ma, u) {
  const nd = nguoiDung(token);
  return capNhatPhieuNoiBo(nd.ten, ma, u || {}, {});
}

function capNhatPhieuNoiBo(nguoi, ma, u, opt) {
  opt = opt || {};
  const nd = { ten: nguoi };
  const r = docBang('Phiếu việc').find(x => x.ma === String(ma));
  if (!r) loi('Không tìm thấy phiếu ' + ma + '.');
  const cu = Object.assign({}, r);
  const tt = u.trangThai !== undefined ? u.trangThai : r.trangThai;
  if (TT_PHIEU.indexOf(tt) < 0) loi('Trạng thái không hợp lệ.');
  if (tt === 'Hoàn thành' && !chu(u.ketQua !== undefined ? u.ketQua : r.ketQua, 2000)) loi('Vui lòng ghi kết quả xử lý trước khi đóng phiếu.');
  if (tt === 'Hủy' && !chu(u.ketQua !== undefined ? u.ketQua : r.ketQua, 2000)) loi('Vui lòng ghi lý do hủy phiếu ở ô kết quả.');
  ['giaoCho', 'ketQua', 'viTri'].forEach(k => { if (u[k] !== undefined) r[k] = chu(u[k], k === 'ketQua' ? 2000 : 120); });
  if (u.noiDung !== undefined && chu(u.noiDung, 2000).length >= 3) r.noiDung = chu(u.noiDung, 2000);
  if (u.khu !== undefined && khuHopLe(bpCua(r)).indexOf(u.khu) >= 0) r.khu = u.khu;
  if (u.muc !== undefined && MUC.indexOf(u.muc) >= 0) r.muc = u.muc;
  if (u.phanLoai !== undefined && PHAN_LOAI.indexOf(u.phanLoai) >= 0) r.phanLoai = u.phanLoai;
  if (u.donVi !== undefined && DON_VI.indexOf(u.donVi) >= 0) r.donVi = u.donVi;
  if (u.heThong !== undefined && HE_THONG.indexOf(u.heThong) >= 0) r.heThong = u.heThong;
  if (u.han) r.han = chuanNgayGio(u.han) || r.han;
  const anh = luuAnh(u.anhSau, 'sau').concat(Array.isArray(u.anhSauUrl) ? u.anhSauUrl : []);
  if (anh.length) r.anhSau = (r.anhSau ? r.anhSau + '\n' : '') + anh.join('\n');
  r.trangThai = (tt === 'Mới' && r.giaoCho) ? 'Đã giao' : tt;
  r.capNhat = ngayGio(new Date());
  if (!r.boPhan) r.boPhan = bpCua(r).ten;
  if (r.trangThai === 'Hoàn thành' && !r.xongLuc) r.xongLuc = r.capNhat;
  if (r.trangThai !== 'Hoàn thành') r.xongLuc = '';
  voiKhoa(() => ghiDong('Phiếu việc', r._r, r));
  const doi = [];
  ['trangThai', 'giaoCho', 'muc', 'phanLoai', 'donVi', 'han', 'khu', 'viTri', 'noiDung'].forEach(k => { if (cu[k] !== r[k]) doi.push(k + ': ' + chu(cu[k] || '–', 80) + ' → ' + chu(r[k], 80)); });
  if (u.ketQua && u.ketQua !== cu.ketQua) doi.push('kết quả: ' + chu(u.ketQua, 80));
  ghiNhatKy(nd.ten, 'Cập nhật phiếu', ma + ' | ' + doi.join('; '));
  if (!opt.imLang && cu.trangThai !== r.trangThai && (r.trangThai === 'Hoàn thành' || r.trangThai === 'Chờ nhà thầu / vật tư' || r.trangThai === 'Hủy')) {
    baoTelegram((r.trangThai === 'Hoàn thành' ? '✅' : r.trangThai === 'Hủy' ? '⛔' : '⏳') + ' <b>' + e(ma) + '</b> → ' + e(r.trangThai) +
      (bpCua(r).ma === 'KT' ? '' : ' · ' + e(bpCua(r).ten)) + '\n' +
      e(r.khu) + (r.viTri ? ' – ' + e(r.viTri) : '') + ': ' + e(r.noiDung.slice(0, 160)) + (r.ketQua ? '\nKết quả: ' + e(r.ketQua) : '') +
      '\nCập nhật: ' + e(nd.ten));
  }
  if (!opt.khongCongBo) capNhatCongBo(bpCua(r).ma);
  return sach(r);
}

function rutGonPhieu(r) {
  return { ma: r.ma, khu: r.khu, viTri: r.viTri, noiDung: r.noiDung.slice(0, 120), muc: r.muc, han: r.han, giaoCho: r.giaoCho, trangThai: r.trangThai };
}

/* ======================= TUẦN TRA VẬN HÀNH ======================= */

/** d = {khu, cum, ca, nguoiKT, ketQua:[{ma, giaTri, dat, ghiChu}], taoPhieu} */
function tuanTraLuu(token, d) {
  const u = nguoiDung(token);
  d = d || {};
  const khu = chu(d.khu, 30);
  if (dsKhu().indexOf(khu) < 0) loi('Vui lòng chọn khu vực.');
  if (dsCa().indexOf(d.ca) < 0) loi('Vui lòng chọn ca.');
  const mau = {};
  docBang('Mẫu kiểm tra').forEach(m => { mau[m.ma] = m; });
  const kq = (Array.isArray(d.ketQua) ? d.ketQua : []).filter(x => mau[x.ma]);
  if (!kq.length) loi('Chưa có hạng mục nào được kiểm tra.');
  const nguoiKT = chu(d.nguoiKT, 120) || u.ten;
  const now = new Date(), luc = ngayGio(now), ngay = homNay();
  const luot = 'TT' + Utilities.formatDate(now, TZ, 'yyyyMMddHHmm').slice(2) + '-' + khu.replace(/\s/g, '').slice(0, 4).toUpperCase() +
    '-' + Utilities.getUuid().replace(/-/g, '').slice(-3).toUpperCase();
  const hong = [];
  const dong = kq.map(x => {
    const m = mau[x.ma];
    let gt = chu(x.giaTri, 40), dat;
    if (m.kieu === 'Số') {
      const v = Number(String(gt).replace(',', '.'));
      if (gt === '' || isNaN(v)) loi('Hạng mục "' + m.noiDung + '" cần nhập số đo.');
      const mi = m.min === '' ? null : Number(String(m.min).replace(',', '.'));
      const ma = m.max === '' ? null : Number(String(m.max).replace(',', '.'));
      dat = ((mi === null || v >= mi) && (ma === null || v <= ma)) ? 'Đạt' : 'Không đạt';
    } else {
      dat = x.dat === 'Không đạt' ? 'Không đạt' : x.dat === 'Đạt' ? 'Đạt' : loi('Hạng mục "' + m.noiDung + '" chưa chọn Đạt / Không đạt.');
    }
    if (dat === 'Không đạt' && !chu(x.ghiChu, 300)) loi('Hạng mục không đạt "' + m.noiDung + '" cần ghi mô tả.');
    const o = { luot: luot, luc: luc, ngay: ngay, ca: d.ca, khu: khu, cum: m.cum, maMuc: m.ma, noiDung: m.noiDung,
      giaTri: m.kieu === 'Số' ? gt + (m.donViDo ? ' ' + m.donViDo : '') : '', dat: dat, ghiChu: chu(x.ghiChu, 300),
      nguoiKT: nguoiKT, nguoiNhap: u.ten, phieu: '' };
    if (dat === 'Không đạt') hong.push(o);
    return o;
  });
  // tạo phiếu cho hạng mục không đạt (mỗi hạng mục một phiếu)
  if (d.taoPhieu && hong.length) {
    hong.forEach(o => {
      const p = taoPhieuNoiBo(u.ten, { khu: khu, viTri: o.cum, heThong: doanHeThong(o.cum), muc: 'Cao', nguon: 'Tuần tra',
        noiDung: '[Tuần tra] ' + o.noiDung + (o.giaTri ? ' = ' + o.giaTri : '') + ' – ' + o.ghiChu, lienKet: luot });
      o.phieu = p.ma;
    });
  }
  voiKhoa(() => dong.forEach(o => themDong('Tuần tra', o)));
  if (hong.length && !d.taoPhieu) {
    baoTelegram('⚠️ <b>Tuần tra ' + e(khu) + ' – ' + e(d.ca) + '</b>: ' + hong.length + ' hạng mục không đạt\n' +
      hong.map(o => '• ' + e(o.cum) + ': ' + e(o.noiDung) + (o.giaTri ? ' = ' + e(o.giaTri) : '') + ' – ' + e(o.ghiChu)).join('\n') +
      '\nNgười KT: ' + e(nguoiKT));
  }
  ghiNhatKy(u.ten, 'Tuần tra', luot + ': ' + dong.length + ' mục, ' + hong.length + ' không đạt');
  return { luot: luot, soMuc: dong.length, khongDat: hong.length, phieu: hong.map(o => o.phieu).filter(Boolean) };
}

function doanHeThong(cum) {
  const c = String(cum).toLowerCase();
  if (/pccc|báo cháy|chữa cháy|cửa chống cháy/.test(c)) return 'PCCC';
  if (/bơm|nước|thoát|hố/.test(c)) return 'Cấp thoát nước / Bơm';
  if (/máy phát/.test(c)) return 'Máy phát';
  if (/thang máy|phòng máy thang/.test(c)) return 'Thang máy';
  if (/chiếu sáng|đèn/.test(c)) return 'Chiếu sáng';
  if (/điện|msb/.test(c)) return 'Điện';
  return 'Khác';
}

function tuanTraDs(token, ngay) {
  nguoiDung(token);
  ngay = chuanNgay(ngay) || homNay();
  const nhom = {};
  docBang('Tuần tra').filter(r => r.ngay === ngay).forEach(r => {
    const g = nhom[r.luot] = nhom[r.luot] || { luot: r.luot, luc: r.luc, ca: r.ca, khu: r.khu, nguoiKT: r.nguoiKT, nguoiNhap: r.nguoiNhap, muc: [] };
    g.muc.push({ cum: r.cum, noiDung: r.noiDung, giaTri: r.giaTri, dat: r.dat, ghiChu: r.ghiChu, phieu: r.phieu });
  });
  return Object.keys(nhom).map(k => nhom[k]).sort((a, b) => a.luc < b.luc ? 1 : -1);
}

/* ======================= BẢO TRÌ ======================= */

function trangThaiBaoTri() {
  const nay = homNay(), truoc = Number(cauHinh()['Báo bảo trì trước (ngày)']) || 7;
  return docBang('Kế hoạch bảo trì').filter(r => r.ma && r.dangDung !== 'Không').map(r => {
    const ck = Number(r.chuKy) || 0, cuoi = chuanNgay(r.lanCuoi);
    const den = cuoi && ck ? congNgay(cuoi, ck) : '';
    let tinhTrang = 'Trong hạn';
    if (!cuoi) tinhTrang = 'Chưa có lần đầu';
    else if (den < nay) tinhTrang = 'Quá hạn';
    else if (ngayCach(nay, den) <= truoc) tinhTrang = 'Sắp đến hạn';
    return { ma: r.ma, khu: r.khu, heThong: r.heThong, maTB: r.maTB, congViec: r.congViec, chuKy: ck, lanCuoi: cuoi, denHan: den,
      donVi: r.donVi, ghiChu: r.ghiChu, tinhTrang: tinhTrang, conNgay: den ? ngayCach(nay, den) : null, _r: r._r };
  }).sort((a, b) => {
    const o = { 'Quá hạn': 0, 'Sắp đến hạn': 1, 'Chưa có lần đầu': 2, 'Trong hạn': 3 };
    return o[a.tinhTrang] - o[b.tinhTrang] || (a.denHan < b.denHan ? -1 : 1);
  });
}

function baoTriDs(token) {
  nguoiDung(token);
  const nk = docBang('Nhật ký bảo trì').sort((a, b) => a.luc < b.luc ? 1 : -1).slice(0, 60).map(sach);
  const tb = docBang('Thiết bị').filter(r => r.ma).map(sach);
  return { keHoach: trangThaiBaoTri().map(r => { delete r._r; return r; }), nhatKy: nk, thietBi: tb };
}

/** d = {maKH, ngay, ketQua ('Đạt'|'Có tồn tại'), nguoiTH, ghiChu, taoPhieu} */
function baoTriGhi(token, d) {
  const u = nguoiDung(token);
  d = d || {};
  const kh = trangThaiBaoTri().find(r => r.ma === String(d.maKH));
  if (!kh) loi('Không tìm thấy hạng mục kế hoạch ' + d.maKH + '.');
  const ngay = chuanNgay(d.ngay) || homNay();
  if (ngay > homNay()) loi('Ngày thực hiện không được sau hôm nay.');
  const ketQua = d.ketQua === 'Có tồn tại' ? 'Có tồn tại' : 'Đạt';
  const ghiChu = chu(d.ghiChu, 1000);
  if (ketQua === 'Có tồn tại' && ghiChu.length < 5) loi('Vui lòng mô tả tồn tại phát hiện khi bảo trì.');
  let phieu = '';
  if (ketQua === 'Có tồn tại' && d.taoPhieu) {
    phieu = taoPhieuNoiBo(u.ten, { khu: kh.khu, viTri: kh.maTB, heThong: kh.heThong, muc: 'Cao', nguon: 'Bảo trì',
      noiDung: '[Bảo trì] ' + kh.congViec + ' – ' + ghiChu, lienKet: kh.ma }).ma;
  }
  voiKhoa(() => {
    themDong('Nhật ký bảo trì', { luc: ngayGio(new Date()), ngay: ngay, maKH: kh.ma, khu: kh.khu, congViec: kh.congViec, ketQua: ketQua,
      nguoiTH: chu(d.nguoiTH, 120) || u.ten, ghiChu: ghiChu, nguoiNhap: u.ten, phieu: phieu });
    if (!kh.lanCuoi || ngay > kh.lanCuoi) {
      const s = sheet('Kế hoạch bảo trì'), cot = COT['Kế hoạch bảo trì'];
      s.getRange(kh._r, cot.findIndex(c => c[0] === 'lanCuoi') + 1).setValue(txt(ngay));
      s.getRange(kh._r, cot.findIndex(c => c[0] === 'denHan') + 1).setValue(kh.chuKy ? txt(congNgay(ngay, kh.chuKy)) : '');
    }
  });
  ghiNhatKy(u.ten, 'Bảo trì', kh.ma + ' ' + ngay + ' – ' + ketQua);
  return { ok: true, phieu: phieu };
}

/* ======================= NHÂN SỰ ======================= */

function nhanSuDs(token) {
  const u = nguoiDung(token);
  const cc = docBang('Chứng chỉ').filter(r => r.maNV || r.ten).map(r => {
    const o = sach(r); o.hetHan = chuanNgay(r.hetHan) || r.hetHan; o.conNgay = chuanNgay(r.hetHan) ? ngayCach(homNay(), chuanNgay(r.hetHan)) : null; return o;
  });
  const nv = docBang('Nhân viên').filter(r => r.ma).map(r => {
    const o = sach(r);
    if (u.vaiTro !== 'Quản lý') delete o.ghiChu;
    return o;
  });
  return { nhanVien: nv, chungChi: cc, baoTruoc: Number(cauHinh()['Báo chứng chỉ trước (ngày)']) || 30 };
}

function nhanVienLuu(token, d) {
  const u = nguoiDung(token, true);
  d = d || {};
  const ten = chu(d.ten, 60);
  if (ten.length < 3) loi('Vui lòng nhập họ tên.');
  const ds = docBang('Nhân viên');
  let ma = chu(d.ma, 12).toUpperCase().replace(/\s/g, '');
  const cu = ma ? ds.find(r => r.ma.toUpperCase() === ma) : null;
  if (!ma) {
    let n = 0; ds.forEach(r => { const m = /^KT(\d+)$/.exec(r.ma); if (m) n = Math.max(n, Number(m[1])); });
    ma = 'KT' + ('00' + (n + 1)).slice(-3);
  }
  const o = { ma: ma, ten: ten, chucDanh: chu(d.chucDanh, 60), khu: chu(d.khu, 30), sdt: chuanSdt(d.sdt) || chu(d.sdt, 20),
    ngayVao: chuanNgay(d.ngayVao) || '', trangThai: TT_NV.indexOf(d.trangThai) >= 0 ? d.trangThai : 'Đang làm', ghiChu: chu(d.ghiChu, 300) };
  voiKhoa(() => { if (cu) ghiDong('Nhân viên', cu._r, o); else themDong('Nhân viên', o); });
  ghiNhatKy(u.ten, cu ? 'Sửa nhân viên' : 'Thêm nhân viên', ma + ' – ' + ten);
  return o;
}

function chungChiLuu(token, d) {
  const u = nguoiDung(token, true);
  d = d || {};
  const nv = mapNV(true)[d.maNV];
  if (!nv) loi('Vui lòng chọn nhân viên.');
  if (LOAI_CC.indexOf(d.loai) < 0) loi('Vui lòng chọn loại chứng chỉ.');
  const o = { maNV: d.maNV, ten: nv.ten, loai: d.loai, so: chu(d.so, 40), ngayCap: chuanNgay(d.ngayCap) || '',
    hetHan: chuanNgay(d.hetHan) || '', ghiChu: chu(d.ghiChu, 200) };
  voiKhoa(() => {
    const cu = docBang('Chứng chỉ').find(r => r.maNV === o.maNV && r.loai === o.loai && (r.so === o.so || !r.so));
    if (cu) ghiDong('Chứng chỉ', cu._r, o); else themDong('Chứng chỉ', o);
  });
  ghiNhatKy(u.ten, 'Chứng chỉ', o.ten + ' – ' + o.loai + ' – hết hạn ' + (o.hetHan || 'không ghi'));
  return o;
}

function chungChiSapHet() {
  const nay = homNay(), truoc = Number(cauHinh()['Báo chứng chỉ trước (ngày)']) || 30;
  const dangLam = mapNV();
  return docBang('Chứng chỉ').filter(r => dangLam[r.maNV] && chuanNgay(r.hetHan) && ngayCach(nay, chuanNgay(r.hetHan)) <= truoc)
    .map(r => ({ ten: r.ten, loai: r.loai, hetHan: chuanNgay(r.hetHan), conNgay: ngayCach(nay, chuanNgay(r.hetHan)) }))
    .sort((a, b) => a.conNgay - b.conNgay);
}

/** mã NV → {ten, khu}. tatCa = true thì gồm cả người đã nghỉ. */
function mapNV(tatCa) {
  const m = {};
  docBang('Nhân viên').forEach(r => { if (r.ma && (tatCa || r.trangThai !== 'Nghỉ việc')) m[r.ma] = { ten: r.ten, khu: r.khu }; });
  return m;
}

/* ======================= NHẮC VIỆC HẰNG NGÀY ======================= */

function caiNhacHangNgay() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'nhacHangNgay').forEach(t => ScriptApp.deleteTrigger(t));
  const gio = Math.min(23, Math.max(0, Number(cauHinh()['Giờ gửi nhắc việc hằng ngày']) || 7));
  ScriptApp.newTrigger('nhacHangNgay').timeBased().everyDays(1).atHour(gio).inTimezone(TZ).create();
}

/** Chạy tự động mỗi sáng: gửi Telegram tổng hợp việc quá hạn / đến hạn (Kỹ thuật như cũ, rồi từng bộ phận khác). */
function nhacHangNgay() {
  const nay = homNay(), bayGio = ngayGio(new Date());
  const moTat = docBang('Phiếu việc').filter(r => r.ma && TT_MO.indexOf(r.trangThai) >= 0);
  const mo = moTat.filter(r => bpCua(r).ma === 'KT');
  const quaHan = mo.filter(r => r.han && r.han < bayGio).sort((a, b) => a.han < b.han ? -1 : 1);
  const bt = trangThaiBaoTri().filter(r => r.tinhTrang === 'Quá hạn' || r.tinhTrang === 'Sắp đến hạn');
  const cc = chungChiSapHet();
  const dongViec = (r, i) => (i + 1) + '. ' + r.khu + (r.viTri ? ' – ' + r.viTri : '') + ': ' + r.noiDung.slice(0, 90) +
    ' (trễ ' + Math.max(ngayCach(r.han.slice(0, 10), nay), 1) + ' ngày)';

  // Gọn, không mã phiếu, không tên người làm; cả khối nằm trong <pre> để chạm là chép được
  const p = ['NHẮC VIỆC KỸ THUẬT ' + hienNgay(nay),
    'Đang mở: ' + mo.length + ' · Quá hạn: ' + quaHan.length];
  if (quaHan.length) {
    p.push('', 'VIỆC QUÁ HẠN');
    quaHan.slice(0, 20).forEach((r, i) => p.push(dongViec(r, i)));
    if (quaHan.length > 20) p.push('… và ' + (quaHan.length - 20) + ' việc khác');
  }
  if (bt.length) {
    p.push('', 'BẢO TRÌ ĐẾN HẠN');
    bt.slice(0, 10).forEach((r, i) => p.push((i + 1) + '. ' + r.khu + ': ' + r.congViec + ' (' +
      (r.tinhTrang === 'Quá hạn' ? 'quá ' + (-r.conNgay) + ' ngày' : 'còn ' + r.conNgay + ' ngày') + ')'));
  }
  if (cc.length) {
    p.push('', 'CHỨNG CHỈ CẦN GIA HẠN');
    cc.slice(0, 10).forEach((r, i) => p.push((i + 1) + '. ' + r.ten + ' – ' + r.loai + ' (' +
      (r.conNgay < 0 ? 'đã hết ' + (-r.conNgay) + ' ngày' : 'còn ' + r.conNgay + ' ngày') + ')'));
  }
  // Các bộ phận khác: chỉ hiện bộ phận đang có việc mở
  BO_PHAN.slice(1).forEach(bp => {
    const m = moTat.filter(r => bpCua(r).ma === bp.ma);
    if (!m.length) return;
    const qh = m.filter(r => r.han && r.han < bayGio).sort((a, b) => a.han < b.han ? -1 : 1);
    p.push('', '— ' + bp.ten.toUpperCase() + ' — Đang mở: ' + m.length + ' · Quá hạn: ' + qh.length);
    qh.slice(0, 10).forEach((r, i) => p.push(dongViec(r, i)));
    if (qh.length > 10) p.push('… và ' + (qh.length - 10) + ' việc khác');
  });
  // Telegram tối đa 4096 ký tự: cắt theo dòng để không vỡ thẻ <pre>
  let than = e(p.join('\n'));
  if (than.length > 3000) than = than.slice(0, than.lastIndexOf('\n', 3000)) + '\n…(xem đủ trong bảng tồn đọng)';
  baoTelegram('☀️ <pre>' + than + '</pre>' + linkCongBo());
  capNhatCongBo();
}

/* ======================= TELEGRAM ======================= */

function baoTelegram(text) {
  const props = PropertiesService.getScriptProperties();
  const tk = props.getProperty('TELEGRAM_TOKEN'), chat = props.getProperty('TELEGRAM_CHAT_ID');
  if (!tk || !chat) return;
  try {
    UrlFetchApp.fetch('https://api.telegram.org/bot' + tk + '/sendMessage', {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      payload: JSON.stringify({ chat_id: chat, text: String(text).slice(0, 4000), parse_mode: 'HTML', disable_web_page_preview: true })
    });
  } catch (err) { Logger.log('Telegram lỗi: ' + err); }
}

function linkTrang(q) {
  const l = String(cauHinh()['Link trang'] || '');
  return l ? '\n<a href="' + e(l + (q ? (l.indexOf('?') >= 0 ? '&' : '?') + q : '')) + '">Mở trang kỹ thuật</a>' : '';
}

/** Thêm bot vào nhóm, gõ /start trong nhóm, rồi chạy hàm này một lần để lưu mã nhóm. */
function ketNoiTelegram() {
  const props = PropertiesService.getScriptProperties();
  const tk = props.getProperty('TELEGRAM_TOKEN');
  if (!tk) throw new Error('Chưa có TELEGRAM_TOKEN trong Thuộc tính tập lệnh.');
  const r = JSON.parse(UrlFetchApp.fetch('https://api.telegram.org/bot' + tk + '/getUpdates', { muteHttpExceptions: true }).getContentText());
  if (!r.ok) throw new Error('Telegram: ' + r.description + ' (nếu đang bật webhook: gõ /toi trong nhóm mới rồi đặt TELEGRAM_CHAT_ID bằng tay).');
  const nhom = (r.result || []).map(x => (x.message || x.my_chat_member || {}).chat).filter(c => c && c.type !== 'private');
  if (!nhom.length) throw new Error('Không thấy nhóm nào. Thêm bot vào nhóm rồi gõ /start trong nhóm, sau đó chạy lại.');
  const c = nhom[nhom.length - 1];
  props.setProperty('TELEGRAM_CHAT_ID', String(c.id));
  baoTelegram('✅ Đã kết nối máy chủ Kỹ thuật SUG với nhóm này.');
  Logger.log('Đã lưu nhóm: ' + c.title + ' (' + c.id + ')');
}

/* ======================= BẢNG TỒN ĐỌNG CÔNG BỐ WEB ======================= */

const COT_CB = ['STT', 'Mã phiếu', 'Phân khu', 'Vị trí / Hạng mục', 'Nội dung công việc', 'Mức độ ưu tiên', 'Thời gian hoàn thành',
  'Trạng thái', 'Cảnh báo tiến độ', 'Người phụ trách', 'Kết quả / Ghi chú', 'Cập nhật lúc'];

function khoaCongBo(bp, loai) { return 'CONG_BO_' + loai + (bp.ma === 'KT' ? '' : '_' + bp.ma); }

/** Ghi lại bảng tồn đọng công bố của từng bộ phận: phiếu đang mở + phiếu xong/hủy trong 7 ngày.
 *  chon: mã bộ phận ('CSKH') hoặc danh sách mã; bỏ trống = mọi bộ phận đã có bảng. */
function capNhatCongBo(chon) {
  const props = PropertiesService.getScriptProperties();
  const ds0 = chon ? (Array.isArray(chon) ? chon : [chon]) : BO_PHAN.map(b => b.ma);
  const bps = BO_PHAN.filter(b => ds0.indexOf(b.ma) >= 0 && props.getProperty(khoaCongBo(b, 'ID')));
  if (!bps.length) return;
  let tat;
  try {
    const tu = congNgay(homNay(), -7);
    tat = docBang('Phiếu việc').filter(r => r.ma && (TT_MO.indexOf(r.trangThai) >= 0 || (r.capNhat || '').slice(0, 10) >= tu));
  } catch (err) { Logger.log('Công bố lỗi: ' + err); return; }
  bps.forEach(bp => veCongBo(props.getProperty(khoaCongBo(bp, 'ID')), bp, tat.filter(r => bpCua(r).ma === bp.ma)));
}

function veCongBo(id, bp, ds) {
  try {
    const ss = SpreadsheetApp.openById(id), nay = homNay(), bayGio = ngayGio(new Date());
    const sap = Number(cauHinh()['Báo phiếu sắp đến hạn (ngày)']) || 2;
    const canhBao = r => {
      if (r.trangThai === 'Hoàn thành') return 'Đã xong';
      if (r.trangThai === 'Hủy') return 'Đã hủy';
      if (!r.han) return 'Chưa đặt hạn';
      if (r.han < bayGio) return 'Quá hạn';
      return ngayCach(nay, r.han.slice(0, 10)) <= sap ? 'Sắp đến hạn' : 'Trong hạn';
    };
    const ttHien = t => ({ 'Mới': 'Chưa làm', 'Đã giao': 'Chưa làm', 'Đang xử lý': 'Đang làm', 'Chờ nhà thầu / vật tư': 'Chờ NT / vật tư' })[t] || t;
    const thuTu = { 'Quá hạn': 0, 'Sắp đến hạn': 1, 'Trong hạn': 2, 'Chưa đặt hạn': 3, 'Đã xong': 4, 'Đã hủy': 5 };
    const NHOM = {
      'Quá hạn': { ten: '🔴  QUÁ HẠN', nen: '#c62828', chu: '#ffffff', dong: '#fdecea' },
      'Sắp đến hạn': { ten: '🟡  SẮP ĐẾN HẠN (≤ ' + sap + ' ngày)', nen: '#f9a825', chu: '#1f1f1f', dong: '#fff8e1' },
      'Trong hạn': { ten: '🔵  TRONG HẠN', nen: '#1565c0', chu: '#ffffff', dong: '#ffffff' },
      'Chưa đặt hạn': { ten: '⚪  CHƯA ĐẶT HẠN', nen: '#757575', chu: '#ffffff', dong: '#ffffff' },
      'Đã xong': { ten: '✅  ĐÃ XONG (7 ngày gần nhất)', nen: '#2e7d32', chu: '#ffffff', dong: '#f1f8f1' },
      'Đã hủy': { ten: '⛔  ĐÃ HỦY (7 ngày gần nhất)', nen: '#9e9e9e', chu: '#ffffff', dong: '#f5f5f5' }
    };
    const tienDo = r => {
      if (r.cb === 'Đã xong') return 'Xong ' + hienNgay(String(r.xongLuc || r.capNhat).slice(0, 10)).slice(0, 5);
      if (r.cb === 'Đã hủy' || !r.han) return '';
      const n = ngayCach(nay, r.han.slice(0, 10));
      return n < 0 ? 'Trễ ' + (-n) + ' ngày' : n === 0 ? 'Hạn hôm nay' : 'Còn ' + n + ' ngày';
    };
    const ds2 = ds.map(r => Object.assign({ cb: canhBao(r) }, r))
      .sort((a, b) => thuTu[a.cb] - thuTu[b.cb] || (a.han < b.han ? -1 : 1) || (a.ma < b.ma ? -1 : 1));
    const COTCB = ['#', 'Mã', 'Khu', 'Vị trí', 'Nội dung công việc', 'Mức', 'Hạn', 'Tiến độ', 'Trạng thái', 'Người làm', 'Kết quả / Ghi chú', 'Cập nhật'];
    const nC = COTCB.length;
    const bangCB = [], kieu = [];   // kieu: {loai:'nhom'|'dong', nhom, r}
    let stt = 0;
    Object.keys(NHOM).forEach(k => {
      const nh = ds2.filter(r => r.cb === k);
      if (!nh.length) return;
      bangCB.push([NHOM[k].ten + '  (' + nh.length + ')'].concat(Array(nC - 1).fill('')));
      kieu.push({ loai: 'nhom', nhom: k });
      nh.forEach(r => {
        stt++;
        bangCB.push([stt, maNgan(r.ma), r.khu, r.viTri, r.noiDung, r.muc, r.han ? hienNgay(r.han.slice(0, 10)).slice(0, 5) : '',
          tienDo(r), ttHien(r.trangThai), r.giaoCho || 'chưa giao', r.ketQua,
          String(r.capNhat).slice(0, 10) === nay ? String(r.capNhat).slice(11, 16) : hienNgay(String(r.capNhat).slice(0, 10)).slice(0, 5)]
          .map(v => typeof v === 'number' ? v : txt(v)));
        kieu.push({ loai: 'dong', nhom: k, r: r });
      });
    });

    let s = ss.getSheetByName('CongViecTonDong') || ss.insertSheet('CongViecTonDong');
    s.getRange(1, 1, s.getMaxRows(), s.getMaxColumns()).breakApart();
    s.clear();
    const mo = ds.filter(r => TT_MO.indexOf(r.trangThai) >= 0);
    const quaHan = ds2.filter(r => r.cb === 'Quá hạn').length;
    const demNhom = k => ds2.filter(r => r.cb === k).length;
    const D0 = 5;   // dòng tiêu đề cột
    s.getRange(1, 1, 3, 1).setValues([['CÔNG VIỆC TỒN ĐỌNG – ' + bp.tenDai.toUpperCase().replace(/ \(.*\)$/, '') + ' SUG'],
      [txt('🔴 Quá hạn: ' + demNhom('Quá hạn') + '     🟡 Sắp đến hạn: ' + demNhom('Sắp đến hạn') + '     🔵 Trong hạn: ' + (demNhom('Trong hạn') + demNhom('Chưa đặt hạn')) +
        '     ✅ Xong 7 ngày: ' + demNhom('Đã xong') + '     ·  Tổng đang mở: ' + mo.length)],
      [txt('Cập nhật tự động ' + hienNgayGio(bayGio) + '  ·  Nguồn: ' + (bp.ma === 'KT' ? 'app Kỹ thuật SUG / ' : '') + 'nhóm Telegram "Eco Phòng Kỹ Thuật"')]]);
    s.getRange(1, 1).setFontWeight('bold').setFontSize(15).setFontColor('#1d6b4f');
    s.getRange(2, 1).setFontWeight('bold').setFontSize(11);
    s.getRange(3, 1).setFontColor('#757575').setFontSize(9);
    s.getRange(D0, 1, 1, nC).setValues([COTCB]).setFontWeight('bold').setBackground('#263238').setFontColor('#ffffff')
      .setVerticalAlignment('middle').setHorizontalAlignment('center');
    s.setFrozenRows(D0);
    [32, 72, 108, 150, 330, 62, 58, 96, 100, 120, 240, 66].forEach((w, i) => s.setColumnWidth(i + 1, w));
    if (bangCB.length) {
      const rg = s.getRange(D0 + 1, 1, bangCB.length, nC);
      rg.setValues(bangCB).setFontSize(10).setWrap(true).setVerticalAlignment('middle');
      const nen = [], mau = [], dam = [];
      kieu.forEach(k => {
        const nh = NHOM[k.nhom];
        if (k.loai === 'nhom') { nen.push(Array(nC).fill(nh.nen)); mau.push(Array(nC).fill(nh.chu)); dam.push(Array(nC).fill('bold')); return; }
        const r = k.r;
        nen.push(Array(nC).fill(nh.dong));
        const m = Array(nC).fill('#212121'), d = Array(nC).fill('normal');
        m[0] = '#9e9e9e'; m[1] = '#616161'; m[11] = '#9e9e9e';
        if (r.muc === 'Khẩn') { m[5] = '#c62828'; d[5] = 'bold'; } else if (r.muc === 'Cao') { m[5] = '#e65100'; d[5] = 'bold'; } else m[5] = '#757575';
        if (k.nhom === 'Quá hạn') { m[7] = '#c62828'; d[7] = 'bold'; } else if (k.nhom === 'Sắp đến hạn') { m[7] = '#e65100'; d[7] = 'bold'; }
        else if (k.nhom === 'Đã xong') m[7] = '#2e7d32';
        if (!r.giaoCho && TT_MO.indexOf(r.trangThai) >= 0) { m[9] = '#c62828'; } else d[9] = 'bold';
        if (r.trangThai === 'Đang xử lý') m[8] = '#1565c0'; else if (r.trangThai === 'Chờ nhà thầu / vật tư') m[8] = '#6a1b9a';
        if (k.nhom === 'Đã xong' || k.nhom === 'Đã hủy') { m[4] = '#616161'; }
        d[4] = k.nhom === 'Đã xong' || k.nhom === 'Đã hủy' ? 'normal' : 'bold';
        mau.push(m); dam.push(d);
      });
      rg.setBackgrounds(nen).setFontColors(mau).setFontWeights(dam);
      rg.setBorder(true, true, true, true, false, true, '#e0e0e0', SpreadsheetApp.BorderStyle.SOLID);
      s.getRange(D0 + 1, 1, bangCB.length, 1).setHorizontalAlignment('center');
      s.getRange(D0 + 1, 6, bangCB.length, 3).setHorizontalAlignment('center');
      s.getRange(D0 + 1, 12, bangCB.length, 1).setHorizontalAlignment('center');
      kieu.forEach((k, i) => {
        if (k.loai === 'nhom') s.getRange(D0 + 1 + i, 1, 1, nC).merge().setFontSize(11).setHorizontalAlignment('left');
      });
    }
    s.setHiddenGridlines(true);

    let t = ss.getSheetByName('TongHop') || ss.insertSheet('TongHop');
    t.clear();
    const dem = (f) => ds.filter(f).length;
    const cbAll = ds.map(canhBao);
    const bang = [['THỐNG KÊ TỔNG HỢP CÔNG VIỆC TỒN ĐỌNG', '', '', ''], [txt('Cập nhật: ' + hienNgayGio(bayGio)), '', '', ''], ['', '', '', ''],
      ['Phân khu', 'Đang mở', 'Quá hạn', 'Xong trong 7 ngày']];
    const phanKhu = r => /^W\d|^Cao tầng/i.test(r.khu) ? 'Cao tầng' : r.khu === KHU_CHUNG ? KHU_CHUNG : 'Thấp tầng';
    ['Cao tầng', 'Thấp tầng', KHU_CHUNG].filter(pk => pk !== KHU_CHUNG || ds.some(r => phanKhu(r) === pk)).forEach(pk => {
      const thuoc = r => phanKhu(r) === pk;
      bang.push([pk, dem(r => thuoc(r) && TT_MO.indexOf(r.trangThai) >= 0), dem(r => thuoc(r) && canhBao(r) === 'Quá hạn'),
        dem(r => thuoc(r) && r.trangThai === 'Hoàn thành')]);
    });
    bang.push(['Tổng cộng', mo.length, quaHan, dem(r => r.trangThai === 'Hoàn thành')], ['', '', '', ''], ['Mức độ (việc đang mở)', 'Số lượng', '', '']);
    const tieuDe = [4, bang.length];
    MUC.forEach(m => bang.push([m, dem(r => TT_MO.indexOf(r.trangThai) >= 0 && r.muc === m), '', '']));
    bang.push(['', '', '', ''], ['Cảnh báo tiến độ', 'Số lượng', '', '']);
    tieuDe.push(bang.length);
    ['Quá hạn', 'Sắp đến hạn', 'Trong hạn', 'Chưa đặt hạn', 'Đã xong'].forEach(c => bang.push([c, cbAll.filter(x => x === c).length, '', '']));
    t.getRange(1, 1, bang.length, 4).setValues(bang);
    t.getRange(1, 1).setFontWeight('bold').setFontSize(14);
    t.setColumnWidth(1, 200);
    tieuDe.forEach(r => t.getRange(r, 1, 1, 4).setFontWeight('bold').setBackground('#e6f0ea'));
  } catch (err) { Logger.log('Công bố ' + bp.ma + ' lỗi: ' + err); }
}

/** Chạy một lần: tạo Google Sheet công bố riêng (không chứa dữ liệu cá nhân), rồi công bố lên web bằng tay.
 *  maBP bỏ trống = Kỹ thuật (như cũ). */
function taoBangCongBo(maBP) {
  const bp = boPhan(maBP || 'KT');
  const props = PropertiesService.getScriptProperties();
  let id = props.getProperty(khoaCongBo(bp, 'ID'));
  let moi = false;
  if (!id) {
    const ss = SpreadsheetApp.create('Công việc tồn đọng – ' + bp.ten + ' SUG (công bố)');
    id = ss.getId();
    props.setProperty(khoaCongBo(bp, 'ID'), id);
    moi = true;
  }
  capNhatCongBo(bp.ma);
  const ss = SpreadsheetApp.openById(id);
  const s1 = ss.getSheetByName('Trang tính1') || ss.getSheetByName('Sheet1');
  if (s1 && ss.getSheets().length > 1) ss.deleteSheet(s1);
  const link = 'https://docs.google.com/spreadsheets/d/' + id + '/edit';
  // Bộ phận mới: ai có link được XEM (giống bảng Kỹ thuật đang công bố web), lưu link để bot gửi kèm
  if (moi && bp.ma !== 'KT') {
    try { DriveApp.getFileById(id).setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (err) { Logger.log('Chia sẻ lỗi: ' + err); }
  }
  if (!props.getProperty(khoaCongBo(bp, 'LINK')) && bp.ma !== 'KT') props.setProperty(khoaCongBo(bp, 'LINK'), link);
  Logger.log('Bảng tồn đọng ' + bp.ten + ': ' + link);
  return link;
}

/** Chạy một lần sau khi cập nhật code: tạo bảng tồn đọng cho CSKH, An ninh, VSMT, Cây xanh (bộ phận đã có thì chỉ ghi lại). */
function taoBangCongBoCacBoPhan() {
  BO_PHAN.slice(1).forEach(bp => taoBangCongBo(bp.ma));
}

/* ======================= LỆNH TELEGRAM ======================= */

const TRO_GIUP = [
  '🛠 <b>Lệnh cập nhật công việc kỹ thuật</b>',
  '',
  '<b>Tạo việc:</b> <code>/viec khu | vị trí | nội dung | mức | hạn | giao</code>',
  'Việc của bộ phận khác: thêm tên bộ phận lên đầu, VD <code>/viec cskh | W1 | Gửi thông báo cắt nước</code> (kt, cskh, an, vsmt, cx).',
  'VD: <code>/viec W3 | Tầng tum | Tháo cửa tầng tum | cao | 10/12 | Thắng</code>',
  'Chỉ bắt buộc khu và nội dung: <code>/viec TT | Thay 3 bộ nguồn căn NP06</code>',
  'Khu: W1 W2 W3 W4, TT (thấp tầng), CT (cao tầng chung). Mức: khẩn / cao / thường.',
  '',
  '<b>Đổi trạng thái</b> (ghi mã hoặc trả lời vào tin có mã phiếu):',
  '<code>/xong mã kết quả</code> – hoàn thành (gửi kèm ảnh được)',
  '<code>/dang mã ghi chú</code> – đang xử lý',
  '<code>/cho mã lý do</code> – chờ nhà thầu / vật tư',
  '<code>/giao mã tên</code> · <code>/han mã 15/12</code> · <code>/muc mã cao</code>',
  '<code>/loai mã bảo hành</code> (bảo hành / bảo trì / vận hành)',
  '<code>/huy mã lý do</code>',
  '',
  '<b>Xem:</b> <code>/ds</code> (mọi bộ phận) · <code>/ds kt</code> · <code>/ds cskh W1</code> · <code>/xem mã</code> · <code>/toi</code>',
  'Mã viết tắt được: <code>1208-003</code>, <code>CSKH1217-001</code>, hoặc <code>003</code> nếu không trùng.',
  '',
  '<b>Từ điển nội bộ:</b> <code>/tu</code> (xem) · <code>/tu MSB = tủ điện tổng hạ thế</code> (thêm/sửa) · <code>/tu xoa MSB</code>'
];

/** Nhận update từ trạm chuyển tiếp Cloudflare. */
function telegram(secret, upd) {
  const props = PropertiesService.getScriptProperties();
  const dung = props.getProperty('TELEGRAM_WEBHOOK_SECRET');
  if (!dung || String(secret) !== dung) throw new Error('Sai khóa webhook.');
  upd = upd || {};
  const cache = CacheService.getScriptCache();
  if (upd.update_id && cache.get('upd_' + upd.update_id)) return 'trùng';
  if (upd.update_id) cache.put('upd_' + upd.update_id, '1', 21600);
  if (upd.callback_query) return xuLyNut(upd.callback_query);
  if (upd.edited_message) return 'bỏ qua tin sửa';
  const msg = upd.message;
  if (!msg || !msg.chat || !msg.from || msg.from.is_bot) return 'bỏ qua';
  const nhom = props.getProperty('TELEGRAM_CHAT_ID');
  const laNhom = String(msg.chat.id) === String(nhom);
  if (!laNhom && msg.chat.type !== 'private') return 'nhóm khác';
  let text = String(msg.text || msg.caption || '').trim();
  if (!/^\//.test(text)) return tinTuNhien(msg, text);
  const m = /^\/([a-zA-Zà-ỹđ]+)(@\w+)?\s*([\s\S]*)$/.exec(text);
  if (!m) return 'không phải lệnh';
  if (m[2] && m[2].toLowerCase() !== '@' + String(props.getProperty('TELEGRAM_BOT_USERNAME') || '').toLowerCase()
      && props.getProperty('TELEGRAM_BOT_USERNAME')) return 'lệnh cho bot khác';
  const lenh = khongDau(m[1]).toLowerCase(), thamSo = m[3].trim();
  const tl = t => guiTelegram(msg.chat.id, t, msg.message_id);
  try {
    const nd = nguoiTelegram(msg.from, lenh);
    if (lenh === 'toi' || lenh === 'start') {
      return tl(nd.moi ? nd.thongBao : '👤 ' + e(nd.ten) + ' · ID <code>' + msg.from.id + '</code> · ' + e(nd.vaiTro) + ' · ' + e(nd.trangThai) +
        (nd.trangThai === 'Được phép' ? '\nGõ /hd để xem cách nhắn.' : ''));
    }
    if (lenh === 'hd' || lenh === 'help' || lenh === 'huongdan') return tl(TRO_GIUP_TN.join('\n'));
    if (lenh === 'lenh') return tl(TRO_GIUP.join('\n'));
    if (nd.trangThai !== 'Được phép') {
      return tl('⛔ ' + e(nd.ten) + ' chưa được cấp quyền cập nhật công việc (ID <code>' + msg.from.id + '</code>).\nNhờ Quản lý gõ <code>/duyet ' + msg.from.id + '</code>.');
    }
    if (lenh === 'duyet' || lenh === 'khoa') return tl(lenhDuyet(nd, lenh, thamSo));
    if (lenh === 'ds' || lenh === 'tondong') return tl(lenhDs(thamSo));
    if (lenh === 'tu' || lenh === 'tudien') return tl(lenhTuDien(nd, thamSo));
    if (lenh === 'viec' || lenh === 'tao') return tl(lenhViec(nd, thamSo, msg));
    const map = { xong: 'Hoàn thành', dang: 'Đang xử lý', cho: 'Chờ nhà thầu / vật tư', huy: 'Hủy' };
    if (map[lenh] || ['giao', 'han', 'muc', 'loai', 'xem'].indexOf(lenh) >= 0) return tl(lenhCapNhat(nd, lenh, map[lenh], thamSo, msg));
    return tl('Không hiểu lệnh /' + e(m[1]) + '. Gõ /hd để xem hướng dẫn.');
  } catch (err) {
    return tl('⚠️ ' + e(String(err && err.message || err)));
  }
}

/** Tra / tự ghi người nhắn vào trang tính Telegram. Người đầu tiên (khi chưa có Quản lý) thành Quản lý. */
function nguoiTelegram(from, lenh) {
  const id = String(from.id);
  const tenTG = chu([from.first_name, from.last_name].filter(Boolean).join(' ') + (from.username ? ' (@' + from.username + ')' : ''), 80);
  const ds = docBang('Telegram');
  const r = ds.find(x => x.id === id);
  if (r) return { id: id, ten: r.hoTen || tenTG, vaiTro: r.vaiTro || 'Nhân viên', trangThai: r.trangThai || 'Chờ duyệt' };
  const coQL = ds.some(x => x.vaiTro === 'Quản lý' && x.trangThai === 'Được phép');
  const o = { id: id, tenTG: tenTG, hoTen: '', vaiTro: coQL ? 'Nhân viên' : 'Quản lý', trangThai: coQL ? 'Chờ duyệt' : 'Được phép', luc: ngayGio(new Date()) };
  voiKhoa(() => themDong('Telegram', o));
  ghiNhatKy(tenTG, 'Telegram', 'Người mới nhắn bot – ' + o.vaiTro + ' – ' + o.trangThai);
  return { id: id, ten: tenTG, vaiTro: o.vaiTro, trangThai: o.trangThai, moi: true,
    thongBao: coQL ? '👋 Đã ghi nhận ' + e(tenTG) + ' (ID <code>' + id + '</code>). Chờ Quản lý duyệt bằng lệnh <code>/duyet ' + id + '</code>.'
      : '🔑 ' + e(tenTG) + ' là người đầu tiên dùng bot nên được đặt làm <b>Quản lý</b>.\nDuyệt người khác: <code>/duyet ID [họ tên]</code>. Gõ /hd để xem lệnh.' };
}

function lenhDuyet(nd, lenh, ts) {
  if (nd.vaiTro !== 'Quản lý') loi('Chỉ Quản lý được duyệt hoặc khóa người dùng.');
  const m = /^(\d+)\s*(.*)$/.exec(ts);
  if (!m) loi('Cú pháp: /' + lenh + ' ID [họ tên]. Người cần duyệt gõ /toi để biết ID.');
  const r = docBang('Telegram').find(x => x.id === m[1]);
  if (!r) loi('Chưa thấy ID ' + m[1] + '. Người đó cần nhắn /toi trong nhóm trước.');
  r.trangThai = lenh === 'duyet' ? 'Được phép' : 'Khóa';
  if (m[2]) r.hoTen = chu(m[2], 60);
  voiKhoa(() => ghiDong('Telegram', r._r, r));
  ghiNhatKy(nd.ten, 'Telegram', (lenh === 'duyet' ? 'Duyệt ' : 'Khóa ') + r.id + ' ' + (r.hoTen || r.tenTG));
  return (lenh === 'duyet' ? '✅ Đã cấp quyền cho ' : '🔒 Đã khóa ') + e(r.hoTen || r.tenTG) + '.';
}

/** /ds [bộ phận] [khu]. bpMacDinh: bộ phận khi tham số không ghi (nhắn tự nhiên "botcskh còn việc gì"). */
function lenhDs(ts, bpMacDinh) {
  const p = String(ts || '').trim().split(/\s+/).filter(Boolean);
  let bp = bpMacDinh || null;
  if (p.length && docBoPhan(p[0])) bp = docBoPhan(p.shift());
  else if (p.length >= 2 && docBoPhan(p[0] + p[1])) { bp = docBoPhan(p[0] + p[1]); p.splice(0, 2); }
  const khu = p.length ? (docKhu(p.join(' ')) || (khongDau(p.join('')).toUpperCase() === 'TOANDUAN' ? KHU_CHUNG : '')) : '';
  const bayGio = ngayGio(new Date()), nay = homNay();
  const ds = docBang('Phiếu việc').filter(r => r.ma && TT_MO.indexOf(r.trangThai) >= 0 && (!khu || r.khu === khu) && (!bp || bpCua(r).ma === bp.ma))
    .sort((a, b) => (BO_PHAN.indexOf(bpCua(a)) - BO_PHAN.indexOf(bpCua(b))) || ((a.han || '9') < (b.han || '9') ? -1 : 1));
  const nhan = (bp ? ' – ' + e(bp.ten) : '') + (khu ? ' – ' + e(khu) : '');
  if (!ds.length) return '🎉 Không có việc đang mở' + (bp ? ' của ' + e(bp.ten) : '') + (khu ? ' ở ' + e(khu) : '') + '.';
  const qh = ds.filter(r => r.han && r.han < bayGio).length;
  const dong = [];
  let bpTruoc = null;
  ds.slice(0, 40).forEach(r => {
    const b = bpCua(r);
    if (!bp && b !== bpTruoc) {
      const n = ds.filter(x => bpCua(x) === b).length;
      dong.push('<b>' + e(b.ten) + ' (' + n + ')</b>');
      bpTruoc = b;
    }
    const conNgay = r.han ? ngayCach(nay, r.han.slice(0, 10)) : null;
    const icon = r.han && r.han < bayGio ? '🔴' : conNgay !== null && conNgay <= 2 ? '🟡' : '⚪️';
    dong.push(icon + ' <code>' + e(maNgan(r.ma)) + '</code> ' + e(r.khu) + (r.viTri ? '·' + e(r.viTri.slice(0, 25)) : '') + ': ' + e(r.noiDung.slice(0, 60)) +
      ' – ' + (r.han ? (conNgay < 0 ? 'quá ' + (-conNgay) + 'n' : 'hạn ' + hienNgay(r.han.slice(0, 10)).slice(0, 5)) : 'chưa hạn') +
      (r.giaoCho ? ' · ' + e(r.giaoCho) : '') + (r.trangThai === 'Chờ nhà thầu / vật tư' ? ' · ⏳NT' : r.trangThai === 'Đang xử lý' ? ' · 🔧' : ''));
  });
  return '📋 <b>Việc đang mở' + nhan + ': ' + ds.length + '</b> (🔴 quá hạn ' + qh + ')\n' + dong.join('\n') +
    (ds.length > 40 ? '\n… còn ' + (ds.length - 40) + ' việc' : '') + linkCongBo(bp || undefined);
}

function lenhViec(nd, ts, msg) {
  const p = ts.split(/\s*[|\n]\s*/).map(x => x.trim()).filter(Boolean);
  const bp = p.length && docBoPhan(p[0]) && !docKhu(p[0]) ? docBoPhan(p.shift()) : BO_PHAN[0];
  if (p.length < 2) loi('Cú pháp: /viec khu | vị trí | nội dung | mức | hạn | giao\nVD: /viec W3 | Tầng tum | Tháo cửa tầng tum | cao | 10/12');
  const khu = docKhu(p[0]) || (bp.ma !== 'KT' && /^(TDA|TOANDUAN|CHUNG|TATCA)$/i.test(khongDau(p[0]).replace(/\s/g, '')) ? KHU_CHUNG : '') ||
    loi('Không hiểu khu "' + p[0] + '". Dùng W1, W2, W3, W4, TT (thấp tầng) hoặc CT (cao tầng chung)' + (bp.ma !== 'KT' ? ', TDA (toàn dự án)' : '') + '.');
  const d = { khu: khu, boPhan: bp.ma };
  // Các ô sau khu: mức / hạn nhận ra theo mẫu; còn lại theo thứ tự vị trí → nội dung → giao.
  const conLai = [];
  p.slice(1).forEach(x => {
    const muc = docMuc(x), han = docHan(x);
    if (muc && !d.muc) d.muc = muc; else if (han && !d.han) d.han = han; else conLai.push(x);
  });
  if (conLai.length === 1) d.noiDung = conLai[0];
  else if (conLai.length >= 2) { d.viTri = conLai[0]; d.noiDung = conLai[1]; if (conLai[2]) d.giaoCho = conLai[2]; }
  if (!d.noiDung) loi('Thiếu nội dung công việc.');
  d.heThong = doanHeThong(d.noiDung + ' ' + (d.viTri || ''));
  d.anhUrl = anhTuTelegram(msg, 'truoc');
  const ph = taoPhieuNoiBo(nd.ten, d, { imLang: true });
  return '🆕 <b>' + e(ph.ma) + '</b> · ' + e(ph.muc) + (bp.ma === 'KT' ? '' : ' · ' + e(bp.ten)) + '\n' + e(ph.khu) + (ph.viTri ? ' – ' + e(ph.viTri) : '') + ': ' + e(ph.noiDung) +
    '\nHạn: ' + e(hienNgayGio(ph.han)) + ' · Giao: ' + e(ph.giaoCho || 'chưa giao') + ' · Người tạo: ' + e(nd.ten) +
    (d.anhUrl.length ? '\n📷 Đã lưu ' + d.anhUrl.length + ' ảnh' : '') + '\n<i>Trả lời tin này bằng /xong, /dang, /cho… để cập nhật.</i>';
}

function lenhCapNhat(nd, lenh, trangThai, ts, msg) {
  // mã phiếu: mã đầy đủ ở đầu tham số > tin được trả lời > mã viết tắt ở đầu tham số
  const ds = docBang('Phiếu việc').filter(r => r.ma);
  let r = null, ma = '', ghi = ts;
  const tienTo = '(?:' + BO_PHAN.map(b => b.ma).join('|') + ')';
  const day = new RegExp('^(' + tienTo + '?(?:\\d{6}|\\d{4})-\\d{3}|' + tienTo + '\\d{1,3})(?:\\s+|$)([\\s\\S]*)$', 'i').exec(ts);
  const mmTl = msg.reply_to_message && RE_MA.exec(String(msg.reply_to_message.text || msg.reply_to_message.caption || ''));
  if (day) { ma = day[1]; ghi = day[2].trim(); r = timMaPhieu(ds, ma); }
  else if (mmTl) { ma = mmTl[0]; r = ds.find(x => x.ma === ma); }
  else {
    const ngan = /^(\d{1,3})(?:\s+|$)([\s\S]*)$/.exec(ts);
    if (ngan) { ma = ngan[1]; ghi = ngan[2].trim(); r = timMaPhieu(ds, ma); }
  }
  if (!r) loi(ma ? 'Không tìm thấy phiếu "' + ma + '" (hoặc có nhiều phiếu trùng đuôi – ghi đủ mã).' : 'Thiếu mã phiếu. Ghi mã (VD: /' + lenh + ' 1208-003 …) hoặc trả lời vào tin có mã phiếu.');
  if (lenh === 'xem') return chiTietPhieu(r);
  const u = {};
  if (trangThai) {
    u.trangThai = trangThai;
    if (trangThai === 'Hoàn thành') u.ketQua = ghi || r.ketQua || 'Đã hoàn thành (báo qua Telegram)';
    else if (trangThai === 'Hủy') { if (!ghi) loi('Ghi lý do hủy: /huy mã lý do'); u.ketQua = ghi; }
    else if (ghi) u.ketQua = (r.ketQua ? r.ketQua + '\n' : '') + hienNgayGio(ngayGio(new Date())) + ' ' + ghi;
  } else if (lenh === 'giao') { if (!ghi) loi('Cú pháp: /giao mã tên người'); u.giaoCho = ghi; }
  else if (lenh === 'han') { u.han = docHan(ghi) || loi('Hạn chưa đúng dạng, VD: /han mã 15/12'); }
  else if (lenh === 'muc') { u.muc = docMuc(ghi) || loi('Mức là khẩn, cao hoặc thường.'); }
  else if (lenh === 'loai') { u.phanLoai = docLoai(ghi) || loi('Phân loại là bảo hành, bảo trì hoặc vận hành.'); }
  u.anhSauUrl = anhTuTelegram(msg, 'sau');
  const kq = capNhatPhieuNoiBo(nd.ten, r.ma, u, { imLang: true });
  const icon = { 'Hoàn thành': '✅', 'Đang xử lý': '🔧', 'Chờ nhà thầu / vật tư': '⏳', 'Hủy': '⛔' }[kq.trangThai] || '✏️';
  return icon + ' <b>' + e(kq.ma) + '</b> → ' + e(kq.trangThai) + '\n' + e(kq.khu) + (kq.viTri ? ' – ' + e(kq.viTri) : '') + ': ' + e(kq.noiDung.slice(0, 160)) +
    (lenh === 'giao' ? '\nGiao: ' + e(kq.giaoCho) : '') + (lenh === 'han' ? '\nHạn mới: ' + e(hienNgayGio(kq.han)) : '') +
    (lenh === 'muc' ? '\nMức: ' + e(kq.muc) : '') + (lenh === 'loai' ? '\nPhân loại: ' + e(kq.phanLoai) : '') +
    (trangThai && ghi ? '\nGhi chú: ' + e(ghi) : '') + (u.anhSauUrl.length ? '\n📷 Đã lưu ' + u.anhSauUrl.length + ' ảnh' : '') + '\nCập nhật: ' + e(nd.ten);
}

/** /tu: xem, thêm/sửa, xóa từ trong từ điển nội bộ (bot dùng để hiểu tin nhắn). */
function lenhTuDien(nd, ts) {
  const ds = docBang('Từ điển').filter(r => r.tu);
  if (!ts) {
    if (!ds.length) return 'Từ điển đang trống. Thêm: <code>/tu MSB = tủ điện tổng hạ thế</code>';
    return '📖 <b>Từ điển nội bộ (' + ds.length + ')</b>\n' + ds.slice(0, 80).map(r => '• <b>' + e(r.tu) + '</b>: ' + e(r.nghia)).join('\n') +
      (ds.length > 80 ? '\n… còn ' + (ds.length - 80) + ' từ trong Sheet' : '') + '\n<i>Thêm/sửa: /tu từ = nghĩa · Xóa: /tu xoa từ</i>';
  }
  const kk = x => khongDau(x).toLowerCase().replace(/\s+/g, ' ').trim();
  const xoa = /^(xoa|xóa)\s+(.+)$/i.exec(ts);
  if (xoa) {
    const r = ds.find(x => kk(x.tu) === kk(xoa[2]));
    if (!r) loi('Không có từ "' + xoa[2] + '" trong từ điển.');
    voiKhoa(() => sheet('Từ điển').deleteRow(r._r));
    ghiNhatKy(nd.ten, 'Từ điển', 'Xóa ' + r.tu);
    return '🗑 Đã xóa <b>' + e(r.tu) + '</b> khỏi từ điển.';
  }
  const m = /^(.{1,40}?)\s*[=:]\s*(.{2,200})$/.exec(ts);
  if (!m) loi('Cú pháp: /tu MSB = tủ điện tổng hạ thế');
  const tu = chu(m[1], 40), nghia = chu(m[2], 200);
  const r = ds.find(x => kk(x.tu) === kk(tu));
  if (r) voiKhoa(() => ghiDong('Từ điển', r._r, { tu: r.tu, nghia: nghia, ghiChu: 'Sửa bởi ' + nd.ten }));
  else voiKhoa(() => themDong('Từ điển', { tu: tu, nghia: nghia, ghiChu: 'Thêm bởi ' + nd.ten }));
  ghiNhatKy(nd.ten, 'Từ điển', tu + ' = ' + nghia);
  return '📖 ' + (r ? 'Đã sửa' : 'Đã thêm') + ': <b>' + e(r ? r.tu : tu) + '</b> = ' + e(nghia) + '\nTừ giờ bot sẽ hiểu từ này.';
}

/** Tìm phiếu theo mã đầy đủ hoặc viết tắt (1208-003, 003, CSKH1217-001, CSKH003). bp: bộ phận ưu tiên khi mã ngắn trùng. */
function timMaPhieu(ds, ma, bp) {
  ma = String(ma).toUpperCase().replace(/\s/g, '');
  const exact = ds.find(r => r.ma.toUpperCase() === ma || r.ma.toUpperCase() === 'KT' + ma);
  if (exact) return exact;
  const m = /^([A-Z]*)(\d[\d-]*)$/.exec(ma);
  if (!m) return null;
  const pre = m[1], duoi = m[2];
  const hau = duoi.indexOf('-') >= 0 ? duoi : '-' + ('00' + duoi).slice(-3);
  let khop = ds.filter(r => r.ma.toUpperCase().endsWith(hau) && (!pre || bpTuMa(r.ma).ma === pre));
  if (!pre && bp && khop.length > 1) { const k2 = khop.filter(r => bpCua(r).ma === bp.ma); if (k2.length) khop = k2; }
  const mo = khop.filter(r => TT_MO.indexOf(r.trangThai) >= 0);
  if (mo.length === 1) return mo[0];
  return khop.length === 1 ? khop[0] : null;
}

function chiTietPhieu(r) {
  return '📄 <b>' + e(r.ma) + '</b> · ' + e(r.trangThai) + ' · ' + e(r.muc) + (bpCua(r).ma === 'KT' ? '' : ' · ' + e(bpCua(r).ten)) + '\n' + e(r.khu) + (r.viTri ? ' – ' + e(r.viTri) : '') + ' · ' + e(r.heThong) +
    '\n' + e(r.noiDung) + '\nHạn: ' + e(hienNgayGio(r.han)) + ' · Giao: ' + e(r.giaoCho || 'chưa giao') + ' · Phân loại: ' + e(r.phanLoai) +
    '\nTạo: ' + e(hienNgayGio(r.taoLuc)) + ' · ' + e(r.nguoiTao) + (r.ketQua ? '\nKết quả/ghi chú: ' + e(r.ketQua) : '') +
    ((r.anhTruoc + r.anhSau) ? '\n📷 ' + (r.anhTruoc + '\n' + r.anhSau).split('\n').filter(Boolean).length + ' ảnh' : '') + linkTrang('phieu=' + r.ma);
}

function docKhu(x) {
  const k = khongDau(x).toUpperCase().replace(/\s/g, '');
  const ds = dsKhu();
  const w = /^W?([1-4])$/.exec(k) || /^W([1-4])\b/.exec(k);
  if (w && ds.indexOf('W' + w[1]) >= 0) return 'W' + w[1];
  if (/^(TT|THAPTANG|THAP)$/.test(k) && ds.indexOf('Thấp tầng') >= 0) return 'Thấp tầng';
  if (/^(CT|CAOTANG|CHUNG|CAOTANGCHUNG)$/.test(k)) return ds.find(d => /^Cao tầng/i.test(d)) || '';
  return ds.find(d => khongDau(d).toUpperCase().replace(/\s/g, '') === k) || '';
}
function docMuc(x) {
  const k = khongDau(x).toLowerCase().trim();
  if (/^(khan|gap|khan cap)$/.test(k)) return 'Khẩn';
  if (/^cao$/.test(k)) return 'Cao';
  if (/^(thuong|trung binh|thap|tb)$/.test(k)) return 'Thường';
  return '';
}
function docLoai(x) {
  const k = khongDau(x).toLowerCase().trim();
  return { 'bao hanh': 'Bảo hành', 'bh': 'Bảo hành', 'bao tri': 'Bảo trì', 'bt': 'Bảo trì', 'van hanh': 'Vận hành', 'vh': 'Vận hành' }[k] || '';
}
/** dd/mm hoặc dd/mm/yyyy, có thể kèm giờ 'hh:mm' → 'yyyy-MM-dd HH:mm' */
function docHan(x) {
  const m = /^(\d{1,2})[\/.-](\d{1,2})(?:[\/.-](\d{2,4}))?(?:\s+(\d{1,2})[:h](\d{2})?)?$/.exec(String(x).trim());
  if (!m) return '';
  const nay = homNay();
  let y = m[3] ? Number(m[3].length === 2 ? '20' + m[3] : m[3]) : Number(nay.slice(0, 4));
  let d = chuanNgay(y + '-' + m[2] + '-' + m[1]);
  if (!d) return '';
  if (!m[3] && ngayCach(d, nay) > 180) d = chuanNgay((y + 1) + '-' + m[2] + '-' + m[1]);
  return d + ' ' + (m[4] ? ('0' + m[4]).slice(-2) + ':' + (m[5] || '00') : '17:00');
}
function khongDau(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
}

/** Tải một tệp từ Telegram (ảnh, thoại) → blob; lỗi hoặc quá 15MB → null. */
function taiTepTG(fileId) {
  try {
    const tk = PropertiesService.getScriptProperties().getProperty('TELEGRAM_TOKEN');
    const f = JSON.parse(UrlFetchApp.fetch('https://api.telegram.org/bot' + tk + '/getFile?file_id=' + encodeURIComponent(fileId),
      { muteHttpExceptions: true }).getContentText());
    if (!f.ok || (f.result.file_size && f.result.file_size > 15e6)) return null;
    return UrlFetchApp.fetch('https://api.telegram.org/file/bot' + tk + '/' + f.result.file_path).getBlob();
  } catch (err) { Logger.log('Tải tệp Telegram lỗi: ' + err); return null; }
}
/** Chọn cỡ ảnh lớn nhất nhưng ≤ 1,5MB (đủ rõ cho AI, không quá nặng). */
function chonAnhTG(photo) {
  const ds = (photo || []).slice().sort((a, b) => (a.file_size || 0) - (b.file_size || 0));
  const vua = ds.filter(p => !p.file_size || p.file_size <= 1.5e6);
  return (vua.length ? vua[vua.length - 1] : ds[0]) || null;
}
function luuAnhBlob(blob, loai) {
  try {
    blob.setName(Utilities.formatDate(new Date(), TZ, 'yyyyMMdd-HHmm') + '-tg-' + loai + '.jpg');
    return [thuMucAnh().createFile(blob).getUrl()];
  } catch (err) { Logger.log('Lưu ảnh lỗi: ' + err); return []; }
}
/** Lưu ảnh gửi kèm lệnh vào thư mục Drive, trả về danh sách link. */
function anhTuTelegram(msg, loai) {
  if (!msg || !Array.isArray(msg.photo) || !msg.photo.length) return [];
  const blob = taiTepTG(chonAnhTG(msg.photo).file_id);
  return blob ? luuAnhBlob(blob, loai) : [];
}

function guiTelegram(chatId, text, replyTo, nut) {
  const tk = PropertiesService.getScriptProperties().getProperty('TELEGRAM_TOKEN');
  if (!tk) return 'chưa có token';
  UrlFetchApp.fetch('https://api.telegram.org/bot' + tk + '/sendMessage', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    payload: JSON.stringify({ chat_id: chatId, text: String(text).slice(0, 4000), parse_mode: 'HTML', disable_web_page_preview: true,
      reply_parameters: replyTo ? { message_id: replyTo, allow_sending_without_reply: true } : undefined,
      reply_markup: nut ? { inline_keyboard: nut } : undefined })
  });
  return 'đã trả lời';
}

/** Link bảng tồn đọng: của một bộ phận, hoặc (bỏ trống) mọi bộ phận đã có link. */
function linkCongBo(bp) {
  const props = PropertiesService.getScriptProperties();
  const ds = (bp ? [bp] : BO_PHAN).map(b => ({ b: b, l: props.getProperty(khoaCongBo(b, 'LINK')) })).filter(x => x.l);
  if (!ds.length) return '';
  if (bp) return '\n<a href="' + e(ds[0].l) + '">Bảng tồn đọng' + (bp.ma === 'KT' ? '' : ' ' + e(bp.ten)) + '</a>';
  if (ds.length === 1 && ds[0].b.ma === 'KT') return '\n<a href="' + e(ds[0].l) + '">Bảng tồn đọng</a>';
  return '\nBảng tồn đọng: ' + ds.map(x => '<a href="' + e(x.l) + '">' + e(x.b.ma) + '</a>').join(' · ');
}

/** Chạy một lần sau khi có link trạm Cloudflare: đăng ký webhook có khóa bí mật. */
function datWebhook(url) {
  const props = PropertiesService.getScriptProperties();
  const tk = props.getProperty('TELEGRAM_TOKEN');
  url = url || props.getProperty('WEBHOOK_URL');
  if (!tk || !url) throw new Error('Thiếu TELEGRAM_TOKEN hoặc WEBHOOK_URL.');
  let sec = props.getProperty('TELEGRAM_WEBHOOK_SECRET');
  if (!sec) { sec = Utilities.getUuid().replace(/-/g, ''); props.setProperty('TELEGRAM_WEBHOOK_SECRET', sec); }
  const me = JSON.parse(UrlFetchApp.fetch('https://api.telegram.org/bot' + tk + '/getMe').getContentText());
  if (me.ok) props.setProperty('TELEGRAM_BOT_USERNAME', me.result.username);
  const r = UrlFetchApp.fetch('https://api.telegram.org/bot' + tk + '/setWebhook', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    payload: JSON.stringify({ url: url, secret_token: sec, allowed_updates: ['message', 'callback_query'], drop_pending_updates: true })
  }).getContentText();
  Logger.log('setWebhook: ' + r);
  Logger.log('Webhook: ' + UrlFetchApp.fetch('https://api.telegram.org/bot' + tk + '/getWebhookInfo').getContentText());
}

/* ======================= NHẮN TỰ NHIÊN (AI GEMINI) ======================= */

/** Một thao tác AI hiểu được từ tin nhắn. */
const VIEC_SCHEMA = {
  type: 'OBJECT',
  properties: {
    hanh_dong: { type: 'STRING', enum: ['tao', 'cap_nhat', 'xem_ds', 'xem_phieu', 'khong_ro', 'khong_phai_viec'] },
    ma_phieu: { type: 'ARRAY', items: { type: 'STRING' } },
    chac_chan_phieu: { type: 'BOOLEAN' },
    khu: { type: 'STRING' }, vi_tri: { type: 'STRING' }, noi_dung: { type: 'STRING' }, muc: { type: 'STRING' },
    han: { type: 'STRING' }, giao_cho: { type: 'STRING' }, trang_thai: { type: 'STRING' }, ket_qua: { type: 'STRING' },
    phan_loai: { type: 'STRING' },
    sua_noi_dung: { type: 'STRING' }, sua_vi_tri: { type: 'STRING' }, sua_khu: { type: 'STRING' },
    trung_voi: { type: 'STRING' }
  },
  required: ['hanh_dong', 'ma_phieu', 'chac_chan_phieu', 'khu', 'vi_tri', 'noi_dung', 'muc', 'han', 'giao_cho', 'trang_thai', 'ket_qua',
    'sua_noi_dung', 'sua_vi_tri', 'sua_khu', 'trung_voi']
};
/** Cả tin nhắn: một hoặc nhiều thao tác + câu tóm tắt; với tin thoại có thêm lời đã chép. */
const NL_SCHEMA = {
  type: 'OBJECT',
  properties: {
    chep_loi: { type: 'STRING' },
    viec: { type: 'ARRAY', items: VIEC_SCHEMA },
    tra_loi: { type: 'STRING' }, cau_hoi: { type: 'STRING' }, lua_chon: { type: 'ARRAY', items: { type: 'STRING' } }
  },
  required: ['chep_loi', 'viec', 'tra_loi']
};

/** Chạy một lần sau khi dán GEMINI_API_KEY: chọn mô hình Flash ổn định mới nhất và thử một câu. */
function caiAI() {
  const props = PropertiesService.getScriptProperties();
  const key = props.getProperty('GEMINI_API_KEY');
  if (!key) throw new Error('Thiếu GEMINI_API_KEY trong Thuộc tính tập lệnh.');
  const r = JSON.parse(UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200',
    { headers: { 'x-goog-api-key': key }, muteHttpExceptions: true }).getContentText());
  if (r.error) throw new Error('Gemini: ' + r.error.message);
  const ten = (r.models || []).filter(m => (m.supportedGenerationMethods || []).indexOf('generateContent') >= 0)
    .map(m => m.name.replace(/^models\//, ''))
    .filter(n => /^gemini-[\d.]+-flash$/.test(n));
  ten.sort((a, b) => parseFloat(b.split('-')[1]) - parseFloat(a.split('-')[1]));
  // Ưu tiên bản lite (nhanh, ít quá tải), rồi đến bản flash
  const lite = (r.models || []).map(m => m.name.replace(/^models\//, '')).filter(n => /^gemini-[\d.]+-flash-lite$/.test(n))
    .sort((a, b) => parseFloat(b.split('-')[1]) - parseFloat(a.split('-')[1]));
  const chon = lite.slice(0, 2).concat(['gemini-flash-lite-latest'], ten.slice(0, 3)).join(',');
  props.setProperty('GEMINI_MODEL', chon);
  Logger.log('Các mô hình Flash ổn định: ' + ten.join(', ') + ' → dùng lần lượt ' + chon);
  const y = hieuTin('đèn hành lang tầng 5 W3 không sáng, giao Thắng, mai xong', '');
  Logger.log('Thử hiểu tin: ' + JSON.stringify(y));
}

/** Tin không phải lệnh: chỉ xử lý khi nhắn riêng, gọi tên bot, bắt đầu bằng "bot"/"kt", hoặc trả lời tin của bot.
 *  Tin thoại / ảnh trong nhóm: khi trả lời tin của bot, hoặc chú thích bắt đầu bằng "bot";
 *  tin thoại không gọi bot chỉ được nghe khi Cấu hình "Bot nghe tin thoại trong nhóm" = Có. */
function tinTuNhien(msg, text) {
  const props = PropertiesService.getScriptProperties();
  const botUser = String(props.getProperty('TELEGRAM_BOT_USERNAME') || '').toLowerCase();
  const re = botUser ? new RegExp('@' + botUser.replace(/[^\w]/g, ''), 'ig') : null;
  const traLoiBot = msg.reply_to_message && msg.reply_to_message.from && msg.reply_to_message.from.is_bot &&
    (!botUser || String(msg.reply_to_message.from.username || '').toLowerCase() === botUser);
  const goiTen = re && re.test(text);
  const tienTo = docTienTo(text);
  const moDau = !!tienTo;
  const thoai = msg.voice || msg.audio || null;
  const coAnh = Array.isArray(msg.photo) && msg.photo.length > 0;
  const rieng = msg.chat.type === 'private';
  const ngheNgam = !rieng && !traLoiBot && !goiTen && !moDau && thoai && /^c[oó]$/i.test(String(cauHinh()['Bot nghe tin thoại trong nhóm'] || '').trim());
  if (!rieng && !traLoiBot && !goiTen && !moDau && !ngheNgam) return 'không gọi bot';
  let t = (tienTo ? tienTo.con : text).replace(re || /$^/, ' ').trim();
  { const t2 = docTienTo(t); if (!tienTo && t2) t = t2.con; }   // "@bot botcskh …"
  // Bộ phận: theo tiền tố; không có thì theo mã phiếu của tin đang trả lời; còn lại là Kỹ thuật
  const maTl = msg.reply_to_message ? RE_MA.exec(String(msg.reply_to_message.text || msg.reply_to_message.caption || '')) : null;
  const tt2 = !tienTo && goiTen ? docTienTo(text.replace(re, ' ').trim()) : null;
  const bp = tienTo ? tienTo.bp : tt2 ? tt2.bp : maTl ? bpTuMa(maTl[0]) : BO_PHAN[0];
  t = cheSo(t);
  const tl = (x, nut) => guiTelegram(msg.chat.id, x, msg.message_id, nut);
  try {
    const nd = nguoiTelegram(msg.from, 'tn');
    if (ngheNgam && nd.trangThai !== 'Được phép') return 'không gọi bot';
    if (nd.moi && nd.trangThai !== 'Được phép') return tl(nd.thongBao);
    if (nd.trangThai !== 'Được phép') return tl('⛔ ' + e(nd.ten) + ' chưa được cấp quyền (ID <code>' + msg.from.id + '</code>). Nhờ Quản lý gõ <code>/duyet ' + msg.from.id + '</code>.');
    if (!t && !coAnh && !thoai) return tl('Anh/chị cần ghi việc gì cho ' + e(bp.ten) + '? Ví dụ: <i>' + e(bp.goi) + ' ' +
      (bp.ma === 'KT' ? 'đèn hành lang tầng 5 W3 hỏng, giao Thắng' : bp.ma === 'CSKH' ? 'cư dân W1 phản ánh tiếng ồn tầng 12, hạn mai' :
        bp.ma === 'AN' ? 'kiểm tra xe đỗ sai chỗ hầm W2' : bp.ma === 'VSMT' ? 'phòng rác tầng 8 W3 có mùi, xử lý trong ngày' : 'cắt tỉa cây đường D1, thứ 6 xong') +
      '</i>. Có thể gửi tin thoại hoặc ảnh.');
    // Tệp đính kèm cho AI: ảnh (cũng lưu lên Drive) và tin thoại (không lưu)
    const media = [];
    let anh = [];
    if (coAnh) {
      const b = taiTepTG(chonAnhTG(msg.photo).file_id);
      if (b) { media.push({ mime: 'image/jpeg', data: Utilities.base64Encode(b.getBytes()) }); anh = luuAnhBlob(b, 'tg'); }
    }
    if (thoai) {
      if (Number(thoai.duration || 0) > 180) return tl('🎤 Tin thoại dài quá 3 phút. Anh/chị nói ngắn lại hoặc tách thành vài tin giúp tôi.');
      const b = taiTepTG(thoai.file_id);
      if (!b) return tl('⚠️ Không tải được tin thoại. Anh/chị gửi lại hoặc nhắn chữ giúp.');
      media.push({ mime: chuanMimeAmThanh(thoai.mime_type), data: Utilities.base64Encode(b.getBytes()) });
    }
    const tlTin = msg.reply_to_message ? cheSo(String(msg.reply_to_message.text || msg.reply_to_message.caption || '').slice(0, 600)) : '';
    const nc = layNguCanh(msg.chat.id, msg.from.id);
    const h = hieuTin(t, tlTin, { media: media, thoai: !!thoai, anh: coAnh, nguCanh: nc, bp: bp });
    const loiNghe = thoai ? chu(h.chep_loi, 1000) : '';
    if (ngheNgam && !(h.viec || []).some(v => ['tao', 'cap_nhat', 'xem_ds', 'xem_phieu'].indexOf(v.hanh_dong) >= 0)) return 'thoại không phải việc';
    const ctx = { ten: nd.ten, anh: anh, goc: t || loiNghe, chiAnh: coAnh && !t && !thoai, bp: bp.ma };
    const kq = thucHienNhieu(nd, h, ctx);
    const dau = thoai ? '🎤 <i>' + e(loiNghe || '(không nghe rõ)') + '</i>\n' : '';
    tl(dau + kq.text, kq.nut);
    (kq.them || []).forEach(x => tl(x.text, x.nut));
    ghiNguCanh(msg.chat.id, msg.from.id, ctx.goc || (coAnh ? '(gửi ảnh)' : ''), kq.text, kq.ma);
    return 'đã trả lời';
  } catch (err) {
    return tl('⚠️ ' + e(String(err && err.message || err)));
  }
}

function chuanMimeAmThanh(m) {
  m = String(m || 'audio/ogg').toLowerCase();
  if (/mpeg|mp3/.test(m)) return 'audio/mp3';
  if (/wav/.test(m)) return 'audio/wav';
  if (/aac|mp4|m4a/.test(m)) return 'audio/aac';
  if (/flac/.test(m)) return 'audio/flac';
  return 'audio/ogg';
}

/* ---------- Ngữ cảnh hội thoại (nhớ 5 lượt gần nhất của mỗi người, 2 giờ) ---------- */
function layNguCanh(chatId, uid) {
  const c = CacheService.getScriptCache().get('nc_' + chatId + '_' + uid);
  return c ? JSON.parse(c) : [];
}
function ghiNguCanh(chatId, uid, tin, traLoi, ma) {
  try {
    const ds = layNguCanh(chatId, uid);
    const tron = String(traLoi || '').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
    ds.push({ luc: Utilities.formatDate(new Date(), TZ, 'HH:mm'), tin: chu(tin, 300), bot: chu(tron.replace(/\s+/g, ' '), 300), ma: (ma || []).slice(0, 8) });
    CacheService.getScriptCache().put('nc_' + chatId + '_' + uid, JSON.stringify(ds.slice(-5)), 7200);
  } catch (err) { /* bỏ qua */ }
}

/** Gọi Gemini để hiểu tin nhắn → { chep_loi, viec: [ý định…], tra_loi, cau_hoi, lua_chon }.
 *  opt: { media: [{mime, data}], thoai, anh, nguCanh } */
function hieuTin(text, tinTraLoi, opt) {
  opt = opt || {};
  const bp = opt.bp && opt.bp.ma ? opt.bp : boPhan(opt.bp || 'KT');
  const laKT = bp.ma === 'KT';
  const props = PropertiesService.getScriptProperties();
  const key = props.getProperty('GEMINI_API_KEY');
  if (!key) loi('Chưa cài AI (thiếu GEMINI_API_KEY). Tạm thời dùng lệnh – gõ /hd.');
  const models = String(props.getProperty('GEMINI_MODEL') || 'gemini-flash-latest').split(',').map(x => x.trim()).filter(Boolean);
  const bayGio = ngayGio(new Date());
  const thu = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'][new Date(homNay() + 'T00:00:00Z').getUTCDay()];
  const mo = docBang('Phiếu việc').filter(r => r.ma && TT_MO.indexOf(r.trangThai) >= 0 && bpCua(r).ma === bp.ma)
    .sort((a, b) => a.taoLuc < b.taoLuc ? 1 : -1).slice(0, 80)
    .map(r => r.ma + ' | ' + r.khu + ' | ' + (r.viTri || '-') + ' | ' + r.noiDung.slice(0, 90) + ' | giao: ' + (r.giaoCho || '-') +
      ' | hạn: ' + (r.han ? hienNgayGio(r.han) : '-') + ' | ' + r.trangThai);
  const nv = nhanSuBoPhan(bp);
  let td = [];
  try { td = docBang('Từ điển').filter(r => r.tu && r.nghia).slice(0, 150).map(r => r.tu + ' = ' + r.nghia); } catch (err) { /* chưa có trang */ }
  // chỉ giữ các lượt hội thoại không có mã, hoặc có mã cùng bộ phận ("việc đó" trong tin botcskh là việc CSKH)
  const nc = (opt.nguCanh || []).filter(x => !(x.ma && x.ma.length) || x.ma.some(m => bpTuMa(m).ma === bp.ma)).map(x => '[' + x.luc + '] Người: ' + (x.tin || '-') + '\n        Bot: ' + (x.bot || '-') + (x.ma && x.ma.length ? ' (mã: ' + x.ma.join(', ') + ')' : ''));
  const prompt = [
    laKT ? 'Bạn là trợ lý ghi sổ công việc của Phòng Kỹ thuật SUG (khu đô thị Ecogarden Huế: cao tầng West Sky W1–W4 và khu thấp tầng).'
      : 'Bạn là trợ lý ghi sổ công việc tồn đọng của ' + bp.tenDai + ' – Ban quản lý SUG (khu đô thị Ecogarden Huế: cao tầng West Sky W1–W4 và khu thấp tầng). Việc của bộ phận này: ' + bp.moTa,
    'Đọc tin nhắn của nhân viên và trả về JSON đúng schema. Không bịa thông tin không có trong tin (hoặc trong ảnh/ghi âm kèm theo).',
    'Bây giờ: ' + bayGio + ' (' + thu + ').',
    'Khu hợp lệ: ' + khuHopLe(bp).join(', ') + '. Tòa W1–W4 là cao tầng; cổng, đường, đèn đường, cảnh quan, căn biệt thự/liền kề (VD: NP06, CX33, BT1, IR2-39, CM1-65), đảo, quảng trường, tháp biểu tượng → "Thấp tầng"; việc chung nhiều tòa cao tầng → "Cao tầng chung".' +
      (laKT ? '' : ' Việc không gắn tòa/khu nào (thông báo chung, hồ sơ, họp, việc cả khu đô thị) → "' + KHU_CHUNG + '".') + ' Không rõ khu thì để trống.',
    'Trạng thái: ' + TT_PHIEU.join(' / ') + '. Mức: Khẩn / Cao / Thường.' + (laKT ? ' Phân loại: Bảo hành / Bảo trì / Vận hành.' : ' Bộ phận này không dùng phân loại: phan_loai để "".'),
    'Nhân viên: ' + (nv.join(', ') || '(chưa có)') + '.',
    td.length ? 'Từ điển nội bộ của đội (viết tắt / cách gọi riêng = nghĩa):\n' + td.join('\n') : '',
    '',
    'Quy tắc:',
    '- "viec" là danh sách thao tác. Thường chỉ 1. Nếu tin nói NHIỀU việc khác nhau (VD: báo vài hỏng hóc, hoặc báo tiến độ vài việc) thì tách mỗi việc một phần tử (tối đa 8). Không tách một việc thành nhiều phần tử.',
    '- Báo hỏng hóc, sự cố, việc mới cần làm → hanh_dong "tao": điền khu, vi_tri (căn/tầng/thiết bị), noi_dung (viết lại gọn, rõ, tiếng Việt có dấu, giữ cách gọi quen của đội), muc, han, giao_cho nếu có.',
    '- Khi "tao": nếu trong danh sách việc đang mở đã có việc CÙNG vị trí và CÙNG hư hỏng thì trung_voi = mã việc đó, ngược lại "".',
    '- Báo tiến độ/kết quả của việc đã có (xong, đã thay, đã sửa, đang làm, chờ vật tư, chờ nhà thầu, dời hạn, giao người khác, hủy) → "cap_nhat". ma_phieu: các mã trong danh sách việc đang mở khớp với tin (khớp nhất trước, tối đa 5). chac_chan_phieu = true chỉ khi tin ghi mã, hoặc tin đang trả lời một tin có mã, hoặc ngữ cảnh hội thoại chỉ rõ một việc, hoặc chỉ đúng 1 việc khớp rõ ràng.',
    '- Tin nói "việc đó, cái đó, nó, cái vừa rồi, việc kia" mà không ghi mã → là việc có mã gần nhất trong hội thoại gần đây (nếu có).',
    '- Sửa thông tin việc đã có ("sửa 014 thành đèn hắt tranh", "ghi nhầm, là tầng 6 chứ không phải tầng 5", "chuyển sang W2") → "cap_nhat" và điền sua_noi_dung (nội dung mới đầy đủ) / sua_vi_tri / sua_khu. Chỉ điền các trường sua_* khi người nhắn YÊU CẦU sửa; còn lại để "".',
    '- Mã viết tắt: "014", "1208-003" → tìm mã đầy đủ kết thúc như vậy trong danh sách việc đang mở.',
    '- Từ ngữ: "xong, đã thay, đã sửa, ok rồi, hoàn thành" → Hoàn thành; "đang làm, đang xử lý, đang kiểm tra" → Đang xử lý; "chờ vật tư/hàng/nhà thầu/hãng/bảo hành" → Chờ nhà thầu / vật tư; "hủy, không làm nữa, báo nhầm" → Hủy.',
    '- ket_qua: việc đã làm hoặc ghi chú (VD: "đã thay 3 bộ nguồn"). giao_cho: tên người được giao nếu tin nói ("giao Thắng", "Quốc làm").',
    '- han: đổi ngày tương đối (mai, thứ 6, cuối tuần, 15/12) thành "yyyy-MM-dd HH:mm", mặc định 17:00. Không nói hạn thì để trống.',
    laKT ? '- muc: "Khẩn" nếu có gấp, khẩn, nguy hiểm, cháy, chập, ngập, kẹt thang, mất điện/nước diện rộng; "Cao" nếu nói quan trọng/ưu tiên; còn lại để trống.'
      : '- muc: "Khẩn" nếu có gấp, khẩn, nguy hiểm, cháy, ẩu đả, trộm cắp, người lạ đột nhập, cây đổ/gãy cành nguy hiểm, cư dân khiếu nại gay gắt; "Cao" nếu nói quan trọng/ưu tiên; còn lại để trống.',
    '- Không chép họ tên, số điện thoại, số giấy tờ của cư dân vào noi_dung/ket_qua: chỉ ghi "cư dân căn …" hoặc "khách". Số đã che hiện là [SĐT], [CCCD] – không đưa vào.',
    '- Hỏi danh sách việc, việc tồn, việc quá hạn → "xem_ds" (khu nếu có). Hỏi chi tiết một việc → "xem_phieu".',
    '- Không hiểu, hoặc thiếu thông tin quan trọng → "khong_ro", kèm cau_hoi ngắn và lua_chon (2–5 phương án cụ thể).',
    '- Chào hỏi, chuyện không liên quan công việc → "khong_phai_viec" với tra_loi ngắn.',
    '- tra_loi: một câu ngắn (tối đa 25 từ) tóm tắt điều bạn hiểu.',
    '- Trường nào tin không nói thì để chuỗi rỗng "" (mảng thì []), nhưng PHẢI điền đủ mọi trường tin có nhắc tới.',
    opt.thoai ? '- Tin nhắn là GHI ÂM giọng nói (tệp âm thanh đính kèm). Chép đúng lời nói vào chep_loi (tiếng Việt có dấu, sửa lỗi chính tả hiển nhiên, giữ từ chuyên môn), rồi hiểu nội dung lời nói như một tin chữ. Nghe không rõ thì "khong_ro".' : '- chep_loi để "".',
    opt.anh ? '- Có ẢNH hiện trường đính kèm. Nếu chữ trong tin không mô tả hư hỏng, hãy mô tả ngắn hư hỏng thấy trong ảnh vào noi_dung (khách quan, không đoán nguyên nhân). Không đoán khu/vị trí từ ảnh nếu không chắc chắn. Ảnh gửi kèm báo xong việc thì chỉ là ảnh nghiệm thu.' : '',
    '',
    laKT ? '' : '(Hai ví dụ sau của Phòng Kỹ thuật, chỉ để minh họa định dạng JSON.)',
    'Ví dụ 1 – tin: "đèn hành lang tầng 5 W3 không sáng, giao Thắng, mai xong" →',
    '{"chep_loi":"","viec":[{"hanh_dong":"tao","ma_phieu":[],"chac_chan_phieu":false,"khu":"W3","vi_tri":"Hành lang tầng 5","noi_dung":"Đèn hành lang tầng 5 không sáng","muc":"","han":"<ngày mai> 17:00","giao_cho":"Thắng","trang_thai":"","ket_qua":"","sua_noi_dung":"","sua_vi_tri":"","sua_khu":"","trung_voi":""}],"tra_loi":"Tạo việc đèn hành lang tầng 5 W3, giao Thắng, hạn mai"}',
    'Ví dụ 2 – tin: "cổng E2 đi lại dây xong rồi, còn nguồn cổng Quốc Học thì đang chờ vật tư" (mỗi việc có đúng 1 việc khớp) →',
    '{"chep_loi":"","viec":[{"hanh_dong":"cap_nhat","ma_phieu":["<mã việc Cổng E2>"],"chac_chan_phieu":true,"khu":"Thấp tầng","vi_tri":"Cổng E2","noi_dung":"","muc":"","han":"","giao_cho":"","trang_thai":"Hoàn thành","ket_qua":"Đã đi lại dây","sua_noi_dung":"","sua_vi_tri":"","sua_khu":"","trung_voi":""},{"hanh_dong":"cap_nhat","ma_phieu":["<mã việc nguồn cổng Quốc Học>"],"chac_chan_phieu":true,"khu":"Thấp tầng","vi_tri":"Cổng Quốc Học","noi_dung":"","muc":"","han":"","giao_cho":"","trang_thai":"Chờ nhà thầu / vật tư","ket_qua":"Chờ vật tư","sua_noi_dung":"","sua_vi_tri":"","sua_khu":"","trung_voi":""}],"tra_loi":"Cổng E2 xong; nguồn cổng Quốc Học chờ vật tư"}',
    '',
    '- Mỗi trường thật ngắn: vi_tri tối đa 6 từ (VD: "Hành lang tầng 5", "Căn 1205", "Cổng E2"); noi_dung 1 câu tối đa 25 từ; ket_qua tối đa 30 từ. Không lặp lại, không giải thích, không ghi gì ngoài giá trị.',
    '',
    'Việc đang mở (mã | khu | vị trí | nội dung | giao | hạn | trạng thái):',
    mo.join('\n') || '(không có)',
    '',
    nc.length ? 'Hội thoại gần đây giữa người này và bot (cũ → mới):\n' + nc.join('\n') + '\n' : '',
    tinTraLoi ? 'Tin nhắn này đang TRẢ LỜI tin sau:\n"""' + tinTraLoi + '"""\n' : '',
    'Tin nhắn:\n"""' + (String(text || '').slice(0, 1500) || (opt.thoai ? '(tin thoại – nghe tệp đính kèm)' : opt.anh ? '(chỉ gửi ảnh, không có chữ)' : '')) + '"""'
  ].filter(x => x !== '').join('\n');
  const parts = [{ text: prompt }].concat((opt.media || []).map(m => ({ inlineData: { mimeType: m.mime, data: m.data } })));
  // Thử lần lượt các mô hình: mô hình mới nhất hay bị quá tải (503) hoặc hết lượt (429)
  let j = null, loiCuoi = null;
  const luot = models.concat(models);   // 2 vòng, nghỉ 2 giây giữa hai vòng
  for (let i = 0; i < luot.length && !j; i++) {
    if (i === models.length) Utilities.sleep(2000);
    const res = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(luot[i]) + ':generateContent', {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true, headers: { 'x-goog-api-key': key },
      payload: JSON.stringify({ contents: [{ role: 'user', parts: parts }],
        generationConfig: { temperature: 0.1, maxOutputTokens: 3000, responseMimeType: 'application/json', responseSchema: NL_SCHEMA } })
    });
    let r;
    try { r = JSON.parse(res.getContentText()); } catch (err) { loiCuoi = { status: 'không đọc được' }; continue; }
    if (r.error) { loiCuoi = r.error; Logger.log('Gemini ' + luot[i] + ' lỗi: ' + (r.error.status || r.error.code)); continue; }
    const txt0 = (((r.candidates || [])[0] || {}).content || { parts: [] }).parts.map(p => p.text || '').join('');
    try { JSON.parse(txt0); } catch (err) { loiCuoi = { status: 'JSON hỏng' }; Logger.log('Gemini ' + luot[i] + ' trả JSON hỏng'); continue; }
    j = r;
  }
  if (!j) loi('AI đang bận (' + ((loiCuoi && (loiCuoi.status || loiCuoi.code)) || 'lỗi') + '). Thử lại sau ít phút hoặc dùng lệnh /lenh.');
  const txt = (((j.candidates || [])[0] || {}).content || { parts: [] }).parts.map(p => p.text || '').join('');
  let h = JSON.parse(txt);
  if (!Array.isArray(h.viec)) h = { chep_loi: h.chep_loi || '', viec: h.hanh_dong ? [h] : [], tra_loi: h.tra_loi, cau_hoi: h.cau_hoi, lua_chon: h.lua_chon };
  // chặn trường dài bất thường (mô hình đôi khi viết lan man)
  const cat = (v, n) => { v = String(v || '').trim(); if (v.length <= n) return v; const c = v.slice(0, n); const i = Math.max(c.lastIndexOf('.'), c.lastIndexOf(',')); return (i > n / 2 ? c.slice(0, i) : c).trim(); };
  h.viec = h.viec.filter(y => y && y.hanh_dong).slice(0, 8).map(y => {
    ['vi_tri', 'giao_cho', 'muc', 'trang_thai', 'phan_loai', 'khu', 'sua_vi_tri', 'sua_khu', 'trung_voi'].forEach(k => { if (y[k]) y[k] = cat(y[k], 60); });
    ['noi_dung', 'ket_qua', 'sua_noi_dung'].forEach(k => { if (y[k]) y[k] = cat(y[k], 300); });
    if (y.han && !chuanNgayGio(y.han)) y.han = '';
    return y;
  });
  ['cau_hoi', 'tra_loi'].forEach(k => { if (h[k]) h[k] = cat(h[k], 300); });
  h.chep_loi = cat(h.chep_loi, 1500);
  return h;
}

/** Thực hiện cả tin: 1 thao tác → như cũ; nhiều thao tác → làm các việc rõ ràng, gộp một tin có nút "Hoàn tác tất cả",
 *  việc chưa rõ thì hỏi riêng bằng tin kèm nút. Trả {text, nut, them:[{text,nut}], ma:[]}. */
function thucHienNhieu(nd, h, ctx) {
  const ds = (h.viec || []).filter(v => v && v.hanh_dong);
  const chung = { tra_loi: h.tra_loi, cau_hoi: h.cau_hoi, lua_chon: h.lua_chon };
  if (ds.length <= 1) return thucHienY(nd, Object.assign({}, ds[0] || { hanh_dong: 'khong_ro' }, chung), ctx);
  const ghi = [], uds = [], them = [], ma = [], loiDs = [];
  const ctx2 = Object.assign({}, ctx, { nhieu: true, anh: [] });
  ds.forEach((v, i) => {
    try {
      const kq = thucHienY(nd, Object.assign({}, v, { tra_loi: '' }), ctx2);
      (kq.ma || []).forEach(m => { if (ma.indexOf(m) < 0) ma.push(m); });
      if (kq.udObj) { uds.push(kq.udObj); ghi.push((ghi.length + 1) + '. ' + kq.dong); }
      else them.push({ text: '(' + (i + 1) + '/' + ds.length + ') ' + kq.text, nut: kq.nut });
    } catch (err) { loiDs.push('⚠️ ' + e(chu(v.noi_dung || (v.ma_phieu || []).join(', ') || v.hanh_dong, 60)) + ': ' + e(String(err && err.message || err))); }
  });
  if (uds.length) capNhatCongBo(bpCuaDs(uds));
  const hieu = h.tra_loi ? '🤖 <i>' + e(h.tra_loi) + '</i>\n' : '';
  let text = hieu + (uds.length ? '📝 <b>Đã ghi ' + uds.length + '/' + ds.length + ' việc:</b>\n' + ghi.join('\n') : 'Chưa ghi việc nào.');
  if (them.length) text += '\n❓ ' + them.length + ' việc cần chọn thêm – xem tin bên dưới.';
  if (loiDs.length) text += '\n' + loiDs.join('\n');
  if (ctx.anh && ctx.anh.length) text += '\n📷 Ảnh đã lưu nhưng chưa gắn vào việc nào (tin có nhiều việc). Trả lời tin của việc cần gắn kèm ảnh.';
  text += '\nCập nhật: ' + e(nd.ten);
  const nut = uds.length ? [[{ text: '↩️ Hoàn tác tất cả (' + uds.length + ')', callback_data: 'u|' + luuTam('ud', { loai: 'nhom', ds: uds }) }]] : undefined;
  return { text: text, nut: nut, them: them, ma: ma };
}

/** Thực hiện một ý định; trả {text, nut, ma:[], udObj?, dong?}. Thiếu thông tin thì hỏi lại bằng nút. */
function thucHienY(nd, y, ctx) {
  y = y || {};
  const hd = y.hanh_dong;
  const ds = docBang('Phiếu việc').filter(r => r.ma);
  const hieu = y.tra_loi ? '🤖 <i>' + e(y.tra_loi) + '</i>\n' : '';
  const tuyChon = { imLang: true, khongCongBo: !!ctx.nhieu };
  const ctxDon = Object.assign({}, ctx, { nhieu: false });
  const bp = boPhan(ctx.bp || 'KT');
  const nhanBP = bp.ma === 'KT' ? '' : ' · ' + e(bp.ten);

  if (hd === 'xem_ds') return { text: lenhDs(y.khu ? (docKhu(y.khu) || (y.khu === KHU_CHUNG ? 'toàn dự án' : y.khu)) : '', bp) };
  if (hd === 'khong_phai_viec') return { text: e(y.tra_loi || 'Tôi ghi công việc tồn đọng. Nhắn kiểu: "' + bp.goi + ' …" hoặc trả lời tin có mã phiếu bằng "xong rồi".') };

  if (hd === 'tao') {
    const noiDung = chu(y.noi_dung || ctx.goc, 2000);
    const khuDs = khuHopLe(bp);
    const khu = y.khu ? (khuDs.indexOf(y.khu) >= 0 ? y.khu : docKhu(y.khu)) : '';
    if (!khu) return hoiChon(nd, y, ctx, 'khu', (noiDung.length >= 5 ? '"' + noiDung.slice(0, 120) + '" – ' : '') + 'Việc này' + nhanBP.replace(' · ', ' của ') + ' ở khu nào?', khuDs);
    if (noiDung.length < 5) return { text: 'Anh/chị mô tả rõ hơn việc cần làm giúp tôi.' };
    // Nghi trùng: AI chỉ ra, hoặc trùng nguyên văn nội dung trong cùng khu
    if (!y.bo_trung) {
      const kk = x => khongDau(x).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      let tr = y.trung_voi ? timMaPhieu(ds, y.trung_voi) : null;
      if (tr && TT_MO.indexOf(tr.trangThai) < 0) tr = null;
      if (tr && bpCua(tr).ma !== bp.ma) tr = null;
      if (!tr) tr = ds.find(r => TT_MO.indexOf(r.trangThai) >= 0 && bpCua(r).ma === bp.ma && r.khu === khu && kk(r.noiDung) === kk(noiDung)) || null;
      if (tr) {
        return hoiChon(nd, Object.assign({}, y, { khu: khu }), ctx, 'trung', 'Có vẻ trùng với việc đang mở:\n' + maNgan(tr.ma) + ' · ' + tr.khu +
          (tr.viTri ? ' – ' + tr.viTri : '') + ': ' + tr.noiDung.slice(0, 140) + ' (' + tr.trangThai + ')\nVẫn tạo việc mới?',
          [tr.ma], ['👌 Đúng là việc này – không tạo'], true);
      }
    }
    // Chỉ gửi ảnh (AI tự mô tả) → xác nhận trước khi tạo
    if (ctx.chiAnh && !y.da_xac_nhan) {
      return hoiChon(nd, Object.assign({}, y, { khu: khu }), ctx, 'xacnhan', 'Tạo việc theo ảnh?\n' + khu + (y.vi_tri ? ' – ' + y.vi_tri : '') + ': ' + noiDung.slice(0, 200),
        ['ok'], ['✅ Tạo việc này']);
    }
    const ph = taoPhieuNoiBo(nd.ten, { khu: khu, viTri: y.vi_tri, noiDung: noiDung, muc: chuanMuc(y.muc), han: chuanNgayGio(y.han) || '',
      giaoCho: y.giao_cho, phanLoai: bp.ma === 'KT' ? chuanLoai(y.phan_loai) : '', heThong: bp.ma === 'KT' ? doanHeThong(noiDung + ' ' + (y.vi_tri || '')) : 'Khác',
      nguon: bp.ma === 'KT' ? 'Nội bộ KT' : 'Ban quản lý', boPhan: bp.ma, anhUrl: ctx.anh || [] }, tuyChon);
    const udObj = { loai: 'tao', ma: ph.ma };
    const dong = '🆕 <b>' + e(maNgan(ph.ma)) + '</b>' + nhanBP + ' ' + e(ph.khu) + (ph.viTri ? ' – ' + e(ph.viTri) : '') + ': ' + e(ph.noiDung.slice(0, 120)) +
      ' · hạn ' + e(hienNgayGio(ph.han)) + (ph.giaoCho ? ' · ' + e(ph.giaoCho) : '');
    if (ctx.nhieu) return { text: dong, udObj: udObj, dong: dong, ma: [ph.ma] };
    const ud = luuTam('ud', udObj);
    return { text: hieu + '🆕 <b>' + e(ph.ma) + '</b> · ' + e(ph.muc) + nhanBP + '\n' + e(ph.khu) + (ph.viTri ? ' – ' + e(ph.viTri) : '') + ': ' + e(ph.noiDung) +
        '\nHạn: ' + e(hienNgayGio(ph.han)) + ' · Giao: ' + e(ph.giaoCho || 'chưa giao') + (ctx.anh && ctx.anh.length ? ' · 📷 ' + ctx.anh.length + ' ảnh' : '') +
        '\n<i>Trả lời tin này để cập nhật (VD: "xong rồi", "chờ vật tư", "giao Quốc").</i>',
      nut: [[{ text: '↩️ Hoàn tác', callback_data: 'u|' + ud }]], udObj: udObj, ma: [ph.ma] };
  }

  if (hd === 'cap_nhat' || hd === 'xem_phieu') {
    const ung = [];
    (y.ma_phieu || []).forEach(m => { const r = timMaPhieu(ds, m, bp); if (r && ung.indexOf(r) < 0) ung.push(r); });
    let r = null;
    if (ung.length === 1 && (y.chac_chan_phieu || hd === 'xem_phieu')) r = ung[0];
    if (!r && ung.length) {
      return hoiChon(nd, y, ctx, 'ma', 'Việc nào ạ?' + (ctx.nhieu && (y.trang_thai || y.ket_qua) ? ' (' + chu(y.trang_thai || y.ket_qua, 60) + ')' : ''),
        ung.slice(0, 5).map(x => x.ma), ung.slice(0, 5).map(x => maNgan(x.ma) + ' · ' + x.khu + (x.viTri ? ' ' + x.viTri : '') + ': ' + x.noiDung), true);
    }
    if (!r) {
      return { text: hieu + 'Tôi chưa tìm thấy việc đang mở nào khớp' + (ctx.nhieu ? ' với "' + e(chu(y.vi_tri || y.ket_qua || y.noi_dung, 60)) + '"' : '') + '. Anh/chị muốn:', nut: [
        [{ text: '➕ Tạo việc mới với nội dung này', callback_data: 'c|' + luuTam('pc', { y: Object.assign({}, y, { hanh_dong: 'tao', noi_dung: y.noi_dung || y.sua_noi_dung || '' }), ctx: ctxDon, nd: nd, truong: '', gt: [] }) + '|x' }],
        [{ text: '📋 Xem việc đang mở', callback_data: 'd|' + bp.ma }]] };
    }
    if (hd === 'xem_phieu') return { text: chiTietPhieu(r), ma: [r.ma] };
    const u = {};
    const tt = chuanTT(y.trang_thai);
    if (tt) u.trangThai = tt;
    const gc = chu(y.ket_qua, 1000);
    if (tt === 'Hoàn thành') u.ketQua = gc || r.ketQua || chu(ctx.goc, 300) || 'Đã hoàn thành (báo qua Telegram)';
    else if (tt === 'Hủy') u.ketQua = gc || chu(ctx.goc, 300);
    else if (gc) u.ketQua = (r.ketQua ? r.ketQua + '\n' : '') + hienNgayGio(ngayGio(new Date())) + ' ' + gc;
    if (y.giao_cho) u.giaoCho = y.giao_cho;
    if (chuanNgayGio(y.han)) u.han = chuanNgayGio(y.han);
    if (chuanMuc(y.muc)) u.muc = chuanMuc(y.muc);
    if (chuanLoai(y.phan_loai)) u.phanLoai = chuanLoai(y.phan_loai);
    if (chu(y.sua_noi_dung, 2000).length >= 3) u.noiDung = chu(y.sua_noi_dung, 2000);
    if (y.sua_vi_tri) u.viTri = chu(y.sua_vi_tri, 120);
    if (y.sua_khu) { const k = khuHopLe(bpCua(r)).indexOf(y.sua_khu) >= 0 ? y.sua_khu : docKhu(y.sua_khu); if (k) u.khu = k; }
    if (ctx.anh && ctx.anh.length) u.anhSauUrl = ctx.anh;
    if (Object.keys(u).length === 0) {
      return hoiChon(nd, y, ctx, 'trang_thai', 'Việc ' + maNgan(r.ma) + ' (' + r.noiDung.slice(0, 60) + ') cập nhật thế nào?', ['Hoàn thành', 'Đang xử lý', 'Chờ nhà thầu / vật tư', 'Hủy'], null, false, r.ma);
    }
    const truoc = sach(r);
    const kq = capNhatPhieuNoiBo(nd.ten, r.ma, u, tuyChon);
    const udObj = { loai: 'sua', ma: r.ma, truoc: truoc };
    const icon = { 'Hoàn thành': '✅', 'Đang xử lý': '🔧', 'Chờ nhà thầu / vật tư': '⏳', 'Hủy': '⛔' }[kq.trangThai] || '✏️';
    const doi = [];
    if (truoc.trangThai !== kq.trangThai) doi.push('Trạng thái: ' + kq.trangThai);
    if (u.noiDung) doi.push('Sửa nội dung (cũ: ' + truoc.noiDung.slice(0, 80) + ')');
    if (u.viTri) doi.push('Vị trí: ' + kq.viTri);
    if (u.khu) doi.push('Khu: ' + kq.khu);
    if (u.giaoCho) doi.push('Giao: ' + kq.giaoCho);
    if (u.han) doi.push('Hạn: ' + hienNgayGio(kq.han));
    if (u.muc) doi.push('Mức: ' + kq.muc);
    if (u.phanLoai) doi.push('Phân loại: ' + kq.phanLoai);
    if (gc) doi.push('Ghi chú: ' + gc);
    if (u.anhSauUrl) doi.push('📷 ' + u.anhSauUrl.length + ' ảnh');
    const dong = (u.noiDung && icon === '✏️' ? '✏️' : icon) + ' <b>' + e(maNgan(kq.ma)) + '</b> ' + e(kq.khu) + (kq.viTri ? ' – ' + e(kq.viTri) : '') + ': ' +
      e(kq.noiDung.slice(0, 100)) + ' → ' + e(doi.join(' · '));
    if (ctx.nhieu) return { text: dong, udObj: udObj, dong: dong, ma: [r.ma] };
    const ud = luuTam('ud', udObj);
    return { text: hieu + icon + ' <b>' + e(kq.ma) + '</b> · ' + e(kq.khu) + (kq.viTri ? ' – ' + e(kq.viTri) : '') + ': ' + e(kq.noiDung.slice(0, 140)) +
        '\n' + e(doi.join(' · ')) + '\nCập nhật: ' + e(nd.ten),
      nut: [[{ text: '↩️ Hoàn tác', callback_data: 'u|' + ud }]], udObj: udObj, ma: [r.ma] };
  }

  // khong_ro
  const lc = (y.lua_chon || []).filter(Boolean).slice(0, 5);
  if (y.cau_hoi && lc.length) return hoiChon(nd, y, ctx, 'tu_do', y.cau_hoi, lc);
  return { text: hieu + 'Tôi chưa rõ anh/chị muốn làm gì. Chọn giúp:', nut: [
    [{ text: '➕ Tạo việc mới', callback_data: 'c|' + luuTam('pc', { y: Object.assign({}, y, { hanh_dong: 'tao', noi_dung: y.noi_dung || ctx.goc }), ctx: ctxDon, nd: nd, truong: '', gt: [] }) + '|x' }],
    [{ text: '📋 Xem việc đang mở', callback_data: 'd|' + bp.ma }, { text: '❓ Hướng dẫn', callback_data: 'h|' }]] };
}

/** Lưu trạng thái chờ chọn, trả {text, nut} có các nút lựa chọn. */
function hoiChon(nd, y, ctx, truong, cauHoi, giaTri, nhan, coTaoMoi, maCo) {
  const id = luuTam('pc', { y: y, ctx: Object.assign({}, ctx, { nhieu: false }), nd: nd, truong: truong, gt: giaTri, ma: maCo || '' });
  const nut = giaTri.map((g, i) => [{ text: String((nhan || giaTri)[i]).slice(0, 60), callback_data: 'c|' + id + '|' + i }]);
  if (truong === 'ma') nut.push([{ text: '➕ Không phải – tạo việc mới', callback_data: 'c|' + id + '|n' }]);
  if (truong === 'trung') nut.push([{ text: '➕ Vẫn tạo việc mới', callback_data: 'c|' + id + '|n' }]);
  nut.push([{ text: '✖️ Bỏ qua', callback_data: 'c|' + id + '|b' }]);
  return { text: (y.tra_loi ? '🤖 <i>' + e(y.tra_loi) + '</i>\n' : '') + '❓ ' + e(cauHoi), nut: nut };
}

/** Bấm nút trên Telegram. */
function xuLyNut(cb) {
  const props = PropertiesService.getScriptProperties();
  const msg = cb.message || {};
  const chat = msg.chat || {};
  if (String(chat.id) !== String(props.getProperty('TELEGRAM_CHAT_ID')) && chat.type !== 'private') return 'nhóm khác';
  const tra = (t) => goiTG('answerCallbackQuery', { callback_query_id: cb.id, text: t || '' });
  const nd = nguoiTelegram(cb.from, 'nut');
  if (nd.trangThai !== 'Được phép') { tra('Bạn chưa được cấp quyền.'); return 'không quyền'; }
  const p = String(cb.data || '').split('|');
  const boNut = () => goiTG('editMessageReplyMarkup', { chat_id: chat.id, message_id: msg.message_id, reply_markup: { inline_keyboard: [] } });
  const gui = (t, nut) => guiTelegram(chat.id, t, msg.message_id, nut);
  try {
    if (p[0] === 'd') { tra(); return gui(lenhDs('', p[1] ? boPhan(p[1]) : null)); }
    if (p[0] === 'h') { tra(); return gui(TRO_GIUP_TN.join('\n')); }
    if (p[0] === 'u') {
      const ud = layTam('ud', p[1]);
      if (!ud) { tra('Đã hết hạn hoàn tác.'); return 'hết hạn'; }
      xoaTam('ud', p[1]); tra('Đang hoàn tác…'); boNut();
      return gui(hoanTac(nd, ud));
    }
    if (p[0] === 'c') {
      const pc = layTam('pc', p[1]);
      if (!pc) { tra('Lựa chọn đã hết hạn, nhắn lại giúp.'); boNut(); return 'hết hạn'; }
      xoaTam('pc', p[1]); boNut();
      if (p[2] === 'b') { tra('Đã bỏ qua'); return 'bỏ qua'; }
      tra();
      let y = pc.y;
      if (p[2] === 'n') { y.hanh_dong = 'tao'; y.noi_dung = y.noi_dung || pc.ctx.goc; y.bo_trung = true; }
      else if (p[2] !== 'x') {
        const v = pc.gt[Number(p[2])];
        if (pc.truong === 'khu') { y.khu = v; y.da_xac_nhan = true; }
        else if (pc.truong === 'ma') { y.ma_phieu = [v]; y.chac_chan_phieu = true; }
        else if (pc.truong === 'trang_thai') { y.trang_thai = v; y.ma_phieu = [pc.ma]; y.chac_chan_phieu = true; }
        else if (pc.truong === 'xacnhan') y.da_xac_nhan = true;
        else if (pc.truong === 'trung') {
          const r = docBang('Phiếu việc').find(x => x.ma === v);
          return gui('👌 Không tạo thêm.\n' + (r ? chiTietPhieu(r) : ''));
        }
        else if (pc.truong === 'tu_do') {
          const h2 = hieuTin(pc.ctx.goc + '\n(Người gửi chọn: ' + v + ')', '', { nguCanh: layNguCanh(chat.id, cb.from.id), bp: pc.ctx.bp });
          const kq2 = thucHienNhieu(nd, h2, pc.ctx);
          gui(kq2.text, kq2.nut); (kq2.them || []).forEach(x => gui(x.text, x.nut));
          ghiNguCanh(chat.id, cb.from.id, '(chọn: ' + v + ')', kq2.text, kq2.ma);
          return 'đã trả lời';
        }
      }
      const kq = thucHienY(nd, y, pc.ctx);
      ghiNguCanh(chat.id, cb.from.id, '(bấm nút)', kq.text, kq.ma);
      return gui(kq.text, kq.nut);
    }
    tra(); return 'không rõ nút';
  } catch (err) {
    return gui('⚠️ ' + e(String(err && err.message || err)));
  }
}

function hoanTac(nd, ud) {
  if (ud.loai === 'nhom') {
    const kq = ud.ds.slice().reverse().map(x => { try { return hoanTac1(nd, x); } catch (err) { return '⚠️ ' + e(x.ma) + ': ' + e(err.message); } });
    capNhatCongBo(bpCuaDs(ud.ds));
    return kq.reverse().join('\n');
  }
  const t = hoanTac1(nd, ud);
  capNhatCongBo(bpTuMa(ud.ma).ma);
  return t;
}
function hoanTac1(nd, ud) {
  const r = docBang('Phiếu việc').find(x => x.ma === ud.ma);
  if (!r) loi('Không còn phiếu ' + ud.ma + '.');
  if (ud.loai === 'tao') {
    capNhatPhieuNoiBo(nd.ten, ud.ma, { trangThai: 'Hủy', ketQua: 'Hoàn tác – tạo nhầm qua Telegram (' + nd.ten + ')' }, { imLang: true, khongCongBo: true });
    return '↩️ Đã hủy phiếu ' + e(ud.ma) + ' vừa tạo.';
  }
  const o = Object.assign({}, ud.truoc, { capNhat: ngayGio(new Date()) });
  voiKhoa(() => ghiDong('Phiếu việc', r._r, o));
  ghiNhatKy(nd.ten, 'Hoàn tác', ud.ma + ' về trạng thái ' + o.trangThai);
  return '↩️ Đã đưa phiếu ' + e(ud.ma) + ' về như trước (' + e(o.trangThai) + ').';
}

/** Mã các bộ phận có phiếu trong danh sách thao tác [{ma}] (để chỉ ghi lại bảng tồn đọng của bộ phận đó). */
function bpCuaDs(ds) {
  const out = [];
  (ds || []).forEach(x => { const m = bpTuMa(x && x.ma).ma; if (out.indexOf(m) < 0) out.push(m); });
  return out;
}

function luuTam(loai, obj) {
  const id = Utilities.getUuid().replace(/-/g, '').slice(0, 10);
  CacheService.getScriptCache().put(loai + '_' + id, JSON.stringify(obj), 21600);
  return id;
}
function layTam(loai, id) { const c = CacheService.getScriptCache().get(loai + '_' + id); return c ? JSON.parse(c) : null; }
function xoaTam(loai, id) { CacheService.getScriptCache().remove(loai + '_' + id); }

function chuanMuc(x) { return x ? (MUC.indexOf(x) >= 0 ? x : docMuc(x)) : ''; }
function chuanLoai(x) { return x ? (PHAN_LOAI.indexOf(x) >= 0 ? x : docLoai(x)) : ''; }
function chuanTT(x) {
  if (!x) return '';
  if (TT_PHIEU.indexOf(x) >= 0) return x;
  const k = khongDau(x).toLowerCase();
  if (/xong|hoan thanh/.test(k)) return 'Hoàn thành';
  if (/dang/.test(k)) return 'Đang xử lý';
  if (/cho/.test(k)) return 'Chờ nhà thầu / vật tư';
  if (/huy/.test(k)) return 'Hủy';
  return '';
}

function goiTG(method, payload) {
  const tk = PropertiesService.getScriptProperties().getProperty('TELEGRAM_TOKEN');
  if (!tk) return null;
  try {
    return UrlFetchApp.fetch('https://api.telegram.org/bot' + tk + '/' + method, {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true, payload: JSON.stringify(payload) });
  } catch (err) { Logger.log('Telegram ' + method + ' lỗi: ' + err); return null; }
}

const TRO_GIUP_TN = [
  '💬 <b>Nhắn tự nhiên cho bot</b>',
  'Trong nhóm: bắt đầu tin bằng <b>bot</b>, hoặc gọi @tên bot, hoặc <b>trả lời</b> vào tin của bot. Nhắn riêng với bot thì nhắn thẳng.',
  '',
  '🗂 <b>Chọn bộ phận bằng chữ đầu tin</b> (mỗi bộ phận một bảng tồn đọng riêng):',
  '<b>botkt</b> (hoặc bot) Kỹ thuật · <b>botcskh</b> CSKH · <b>botan</b> An ninh · <b>botvsmt</b> Vệ sinh môi trường · <b>botcx</b> Cây xanh',
  'VD: <i>botcskh cư dân W1 phản ánh tiếng ồn tầng 12, hạn mai</i> · <i>botcx tỉa cây đường D1 thứ 6 xong</i> · <i>botan còn việc gì?</i>',
  'Trả lời vào tin có mã phiếu thì không cần ghi bộ phận. Không ghi tên, số điện thoại cư dân (bot tự che số điện thoại).',
  '',
  'Ví dụ:',
  '• <i>bot đèn hành lang tầng 5 W3 không sáng, giao Thắng, mai xong</i>',
  '• <i>bot cổng E2 xong rồi, nguồn cổng Quốc Học chờ vật tư, thêm việc thay bóng sảnh W1</i> – nhiều việc một tin',
  '• (trả lời tin có mã phiếu) <i>xong rồi, thay 3 bộ nguồn</i> – gửi kèm ảnh được',
  '• <i>bot việc đó giao Quốc</i> – bot nhớ việc vừa nói trong 2 giờ',
  '• <i>bot sửa 014 thành đèn hắt tranh sảnh</i> – sửa nội dung',
  '• <i>bot W3 còn việc gì?</i>',
  '',
  '🎤 <b>Tin thoại</b>: nhắn riêng với bot, hoặc trả lời vào tin của bot bằng tin thoại. Bot chép lời rồi làm như tin chữ.',
  '📷 <b>Ảnh</b>: gửi ảnh kèm chú thích "bot …", hoặc chỉ gửi ảnh (nhắn riêng / trả lời bot) – bot mô tả hư hỏng và hỏi trước khi tạo.',
  '📖 Từ viết tắt của đội: <code>/tu</code> để xem, <code>/tu MSB = tủ điện tổng</code> để thêm.',
  '',
  'Bot hiểu rõ thì ghi luôn và có nút ↩️ Hoàn tác. Chưa rõ hoặc nghi trùng việc cũ thì hiện nút để chọn.',
  'Lệnh cũ vẫn dùng được: /viec, /xong, /ds… (gõ /lenh để xem).'
];
/* ======================= TIỆN ÍCH ======================= */

function luuAnh(ds, loai) {
  ds = (Array.isArray(ds) ? ds : []).slice(0, MAX_ANH);
  if (!ds.length) return [];
  const f = thuMucAnh(), out = [];
  ds.forEach((a, i) => {
    const m = /^data:(image\/(jpeg|png|webp));base64,(.+)$/.exec(String(a));
    if (!m) return;
    if (m[3].length > 2.8e6) loi('Ảnh quá lớn (tối đa khoảng 2MB mỗi ảnh).');
    const ten = Utilities.formatDate(new Date(), TZ, 'yyyyMMdd-HHmm') + '-' + loai + '-' + (i + 1) + '.' + (m[2] === 'jpeg' ? 'jpg' : m[2]);
    out.push(f.createFile(Utilities.newBlob(Utilities.base64Decode(m[3]), m[1], ten)).getUrl());
  });
  return out;
}

function voiKhoa(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function ghiNhatKy(nguoi, viec, nd) {
  try { themDong('Nhật ký', { luc: ngayGio(new Date()), nguoi: nguoi, viec: viec, noiDung: String(nd).slice(0, 500) }); } catch (err) { /* bỏ qua */ }
}

function sach(r) { const o = Object.assign({}, r); delete o._r; delete o.pin; return o; }
function loi(m) { throw new Error(m); }
function chu(v, max) { return String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max || 200); }
/** Ghi ô dạng chữ (tránh Sheets tự đổi kiểu và chặn chèn công thức). Số giữ nguyên để cộng được. */
function txt(v) {
  if (typeof v === 'number') return v;
  v = String(v == null ? '' : v);
  return v ? "'" + v : '';
}
function e(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function chuanSdt(v) {
  let s = String(v || '').replace(/[^\d+]/g, '').replace(/^\+?84/, '0');
  return /^0\d{9}$/.test(s) ? s : '';
}
function homNay() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }
function ngayGio(d) { return Utilities.formatDate(d, TZ, 'yyyy-MM-dd HH:mm'); }
/** Nhận yyyy-mm-dd hoặc dd/mm/yyyy → yyyy-MM-dd; sai dạng → '' */
function chuanNgay(v) {
  const s = String(v || '').trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s), y, mo, d;
  if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else if ((m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/.exec(s))) { y = +m[3]; mo = +m[2]; d = +m[1]; }
  else return '';
  const t = new Date(Date.UTC(y, mo - 1, d));
  if (t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) return '';
  return y + '-' + ('0' + mo).slice(-2) + '-' + ('0' + d).slice(-2);
}
function chuanNgayGio(v) {
  const s = String(v || '').trim().replace('T', ' ');
  const n = chuanNgay(s);
  if (!n) return '';
  const g = /(\d{1,2}):(\d{2})\s*$/.exec(s);
  return n + ' ' + (g ? ('0' + g[1]).slice(-2) + ':' + g[2] : '17:00');
}
function congNgay(ngay, n) {
  const p = ngay.split('-').map(Number);
  const t = new Date(Date.UTC(p[0], p[1] - 1, p[2] + n));
  return t.getUTCFullYear() + '-' + ('0' + (t.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + t.getUTCDate()).slice(-2);
}
function ngayCach(a, b) {
  const f = x => { const p = x.split('-').map(Number); return Date.UTC(p[0], p[1] - 1, p[2]); };
  return Math.round((f(b) - f(a)) / 864e5);
}
function soNgayThang(thang) { const p = thang.split('-').map(Number); return new Date(Date.UTC(p[0], p[1], 0)).getUTCDate(); }
function hienNgay(n) { const p = String(n).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : n; }
function hienNgayGio(n) { return hienNgay(String(n).slice(0, 10)) + String(n).slice(10); }
