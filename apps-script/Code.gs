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
                  ['capNhat', 'Cập nhật lúc'], ['xongLuc', 'Hoàn thành lúc'], ['lienKet', 'Liên kết']],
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
  'Link trang': ''
};

const VAI_TRO = ['Quản lý', 'Trưởng ca'];
const TT_NV = ['Đang làm', 'Tạm nghỉ', 'Nghỉ việc'];
const CHAM = ['Có mặt', 'Đi muộn', 'Về sớm', 'Nghỉ phép', 'Vắng có phép', 'Vắng không phép', 'Nghỉ bù'];
const NGUON = ['CSKH / Cư dân', 'Bảo vệ', 'Tuần tra', 'Bảo trì', 'Ban quản lý', 'Chủ đầu tư', 'Nội bộ KT'];
const HE_THONG = ['Điện', 'Cấp thoát nước / Bơm', 'PCCC', 'Thang máy', 'Máy phát', 'Camera / ELV', 'Chiếu sáng',
  'Thông gió / Điều hòa', 'Kiến trúc / Hoàn thiện', 'Cửa / Khóa', 'Khác'];
const MUC = ['Khẩn', 'Cao', 'Thường'];
const PHAN_LOAI = ['Chưa xác định', 'Bảo hành', 'Bảo trì', 'Vận hành'];
const DON_VI = ['Nội bộ KT', 'Nhà thầu bảo hành', 'Đơn vị bảo trì thuê ngoài', 'Chủ đầu tư', 'Cư dân tự xử lý'];
const TT_PHIEU = ['Mới', 'Đã giao', 'Đang xử lý', 'Chờ nhà thầu / vật tư', 'Hoàn thành', 'Hủy'];
const TT_MO = ['Mới', 'Đã giao', 'Đang xử lý', 'Chờ nhà thầu / vật tư'];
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
  nhanSuDs: nhanSuDs, nhanVienLuu: nhanVienLuu, chungChiLuu: chungChiLuu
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
  Object.keys(COT).forEach(ten => taoSheet(ten));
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
  ds('Mẫu kiểm tra', 'kieu', ['Đạt/Không', 'Số']);
  ds('Mẫu kiểm tra', 'dangDung', ['Có', 'Không']);
  ds('Kế hoạch bảo trì', 'dangDung', ['Có', 'Không']);
  ds('Chứng chỉ', 'loai', LOAI_CC);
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
  const phieu = docBang('Phiếu việc').filter(r => r.ma);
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
  return docBang('Phiếu việc').filter(r => r.ma && (TT_MO.indexOf(r.trangThai) >= 0 || r.taoLuc.slice(0, 10) >= tu))
    .map(r => { const o = sach(r); o.quaHan = TT_MO.indexOf(r.trangThai) >= 0 && r.han && r.han < bayGio; return o; })
    .sort((a, b) => a.taoLuc < b.taoLuc ? 1 : -1);
}

function phieuTao(token, d) {
  const u = nguoiDung(token);
  return taoPhieuNoiBo(u.ten, d || {});
}

function taoPhieuNoiBo(nguoi, d) {
  const khu = chu(d.khu, 30);
  if (dsKhu().indexOf(khu) < 0) loi('Vui lòng chọn khu vực.');
  const noiDung = chu(d.noiDung, 2000);
  if (noiDung.length < 5) loi('Vui lòng ghi nội dung công việc / sự cố.');
  const heThong = HE_THONG.indexOf(d.heThong) >= 0 ? d.heThong : 'Khác';
  const muc = MUC.indexOf(d.muc) >= 0 ? d.muc : 'Thường';
  const nguon = NGUON.indexOf(d.nguon) >= 0 ? d.nguon : 'Nội bộ KT';
  const phanLoai = PHAN_LOAI.indexOf(d.phanLoai) >= 0 ? d.phanLoai : 'Chưa xác định';
  const donVi = DON_VI.indexOf(d.donVi) >= 0 ? d.donVi : 'Nội bộ KT';
  const giaoCho = chu(d.giaoCho, 120);
  const now = new Date();
  const gio = Number(cauHinh()['Hạn xử lý ' + muc + ' (giờ)']) || { 'Khẩn': 4, 'Cao': 24, 'Thường': 72 }[muc];
  const han = chuanNgayGio(d.han) || ngayGio(new Date(now.getTime() + gio * 3600e3));
  const anh = luuAnh(d.anh, 'truoc');
  return voiKhoa(() => {
    const ma = taoMaPhieu();
    const o = { ma: ma, taoLuc: ngayGio(now), nguon: nguon, khu: khu, viTri: chu(d.viTri, 120), heThong: heThong, noiDung: noiDung,
      muc: muc, phanLoai: phanLoai, donVi: donVi, giaoCho: giaoCho, han: han, trangThai: giaoCho ? 'Đã giao' : 'Mới',
      ketQua: '', anhTruoc: anh.join('\n'), anhSau: '', nguoiTao: nguoi, capNhat: ngayGio(now), xongLuc: '', lienKet: chu(d.lienKet, 120) };
    themDong('Phiếu việc', o);
    ghiNhatKy(nguoi, 'Tạo phiếu', ma + ' – ' + khu + ' – ' + noiDung.slice(0, 80));
    baoTelegram((muc === 'Khẩn' ? '🚨' : muc === 'Cao' ? '🟠' : '🛠') + ' <b>Phiếu mới ' + e(ma) + '</b> · ' + e(muc) + '\n' +
      e(khu) + (o.viTri ? ' – ' + e(o.viTri) : '') + ' · ' + e(heThong) + '\n' + e(noiDung) +
      '\nGiao: ' + e(giaoCho || 'chưa giao') + ' · Hạn: ' + e(hienNgayGio(han)) + '\nNgười tạo: ' + e(nguoi) + linkTrang('phieu=' + ma));
    return sach(o);
  });
}

function taoMaPhieu() {
  const pre = 'KT' + Utilities.formatDate(new Date(), TZ, 'yyyyMMdd').slice(2) + '-';
  const s = sheet('Phiếu việc');
  let n = 0;
  if (s.getLastRow() > 1) s.getRange(2, 1, s.getLastRow() - 1, 1).getDisplayValues().forEach(r => {
    const m = String(r[0]); if (m.indexOf(pre) === 0) n = Math.max(n, Number(m.slice(pre.length)) || 0);
  });
  return pre + ('00' + (n + 1)).slice(-3);
}

function phieuCapNhat(token, ma, u) {
  const nd = nguoiDung(token);
  u = u || {};
  const r = docBang('Phiếu việc').find(x => x.ma === String(ma));
  if (!r) loi('Không tìm thấy phiếu ' + ma + '.');
  const cu = Object.assign({}, r);
  const tt = u.trangThai !== undefined ? u.trangThai : r.trangThai;
  if (TT_PHIEU.indexOf(tt) < 0) loi('Trạng thái không hợp lệ.');
  if (tt === 'Hoàn thành' && !chu(u.ketQua !== undefined ? u.ketQua : r.ketQua, 2000)) loi('Vui lòng ghi kết quả xử lý trước khi đóng phiếu.');
  if (tt === 'Hủy' && !chu(u.ketQua !== undefined ? u.ketQua : r.ketQua, 2000)) loi('Vui lòng ghi lý do hủy phiếu ở ô kết quả.');
  ['giaoCho', 'ketQua', 'viTri'].forEach(k => { if (u[k] !== undefined) r[k] = chu(u[k], k === 'ketQua' ? 2000 : 120); });
  if (u.muc !== undefined && MUC.indexOf(u.muc) >= 0) r.muc = u.muc;
  if (u.phanLoai !== undefined && PHAN_LOAI.indexOf(u.phanLoai) >= 0) r.phanLoai = u.phanLoai;
  if (u.donVi !== undefined && DON_VI.indexOf(u.donVi) >= 0) r.donVi = u.donVi;
  if (u.heThong !== undefined && HE_THONG.indexOf(u.heThong) >= 0) r.heThong = u.heThong;
  if (u.han) r.han = chuanNgayGio(u.han) || r.han;
  const anh = luuAnh(u.anhSau, 'sau');
  if (anh.length) r.anhSau = (r.anhSau ? r.anhSau + '\n' : '') + anh.join('\n');
  r.trangThai = (tt === 'Mới' && r.giaoCho) ? 'Đã giao' : tt;
  r.capNhat = ngayGio(new Date());
  if (r.trangThai === 'Hoàn thành' && !r.xongLuc) r.xongLuc = r.capNhat;
  if (r.trangThai !== 'Hoàn thành') r.xongLuc = '';
  voiKhoa(() => ghiDong('Phiếu việc', r._r, r));
  const doi = [];
  ['trangThai', 'giaoCho', 'muc', 'phanLoai', 'donVi', 'han'].forEach(k => { if (cu[k] !== r[k]) doi.push(k + ': ' + (cu[k] || '–') + ' → ' + r[k]); });
  if (u.ketQua && u.ketQua !== cu.ketQua) doi.push('kết quả: ' + chu(u.ketQua, 80));
  ghiNhatKy(nd.ten, 'Cập nhật phiếu', ma + ' | ' + doi.join('; '));
  if (cu.trangThai !== r.trangThai && (r.trangThai === 'Hoàn thành' || r.trangThai === 'Chờ nhà thầu / vật tư' || r.trangThai === 'Hủy')) {
    baoTelegram((r.trangThai === 'Hoàn thành' ? '✅' : r.trangThai === 'Hủy' ? '⛔' : '⏳') + ' <b>' + e(ma) + '</b> → ' + e(r.trangThai) + '\n' +
      e(r.khu) + (r.viTri ? ' – ' + e(r.viTri) : '') + ': ' + e(r.noiDung.slice(0, 160)) + (r.ketQua ? '\nKết quả: ' + e(r.ketQua) : '') +
      '\nCập nhật: ' + e(nd.ten));
  }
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

/** Chạy tự động mỗi sáng: gửi Telegram tổng hợp việc quá hạn / đến hạn. */
function nhacHangNgay() {
  const nay = homNay(), bayGio = ngayGio(new Date()), qua = congNgay(nay, -1);
  const mo = docBang('Phiếu việc').filter(r => TT_MO.indexOf(r.trangThai) >= 0);
  const quaHan = mo.filter(r => r.han && r.han < bayGio);
  const bt = trangThaiBaoTri().filter(r => r.tinhTrang === 'Quá hạn' || r.tinhTrang === 'Sắp đến hạn');
  const cc = chungChiSapHet();
  const caQua = new Set(docBang('Chấm công').filter(r => r.ngay === qua).map(r => r.ca));
  const lichQua = new Set(docBang('Lịch ca').filter(r => r.ngay === qua).map(r => r.ca));
  const thieuCong = Array.from(lichQua).filter(c => !caQua.has(c));
  const ttQua = docBang('Tuần tra').filter(r => r.ngay === qua);
  const khuTT = new Set(ttQua.map(r => r.khu));
  const chuaTT = dsKhu().filter(k => !khuTT.has(k));

  const p = ['☀️ <b>Nhắc việc Kỹ thuật ' + e(hienNgay(nay)) + '</b>',
    '🛠 Phiếu đang mở: <b>' + mo.length + '</b> · quá hạn: <b>' + quaHan.length + '</b> · khẩn: ' + mo.filter(r => r.muc === 'Khẩn').length];
  quaHan.sort((a, b) => a.han < b.han ? -1 : 1).slice(0, 10).forEach(r =>
    p.push('  • ' + e(r.ma) + ' ' + e(r.khu) + (r.viTri ? '-' + e(r.viTri) : '') + ': ' + e(r.noiDung.slice(0, 70)) + ' (' + e(r.giaoCho || 'chưa giao') + ')'));
  if (bt.length) {
    p.push('🔧 Bảo trì quá hạn/sắp đến hạn: <b>' + bt.length + '</b>');
    bt.slice(0, 10).forEach(r => p.push('  • ' + e(r.khu) + ': ' + e(r.congViec) + ' – ' + (r.tinhTrang === 'Quá hạn' ? 'quá ' + (-r.conNgay) + ' ngày' : 'còn ' + r.conNgay + ' ngày')));
  }
  if (cc.length) {
    p.push('🎓 Chứng chỉ hết hạn/sắp hết: <b>' + cc.length + '</b>');
    cc.slice(0, 10).forEach(r => p.push('  • ' + e(r.ten) + ' – ' + e(r.loai) + ' (' + (r.conNgay < 0 ? 'đã hết ' + (-r.conNgay) + ' ngày' : 'còn ' + r.conNgay + ' ngày') + ')'));
  }
  if (thieuCong.length) p.push('🕒 Hôm qua chưa chấm công: ' + e(thieuCong.join(', ')));
  if (chuaTT.length) p.push('🚶 Hôm qua chưa có tuần tra: ' + e(chuaTT.join(', ')));
  baoTelegram(p.join('\n') + linkTrang(''));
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
  const nhom = (r.result || []).map(x => (x.message || x.my_chat_member || {}).chat).filter(c => c && c.type !== 'private');
  if (!nhom.length) throw new Error('Không thấy nhóm nào. Thêm bot vào nhóm rồi gõ /start trong nhóm, sau đó chạy lại.');
  const c = nhom[nhom.length - 1];
  props.setProperty('TELEGRAM_CHAT_ID', String(c.id));
  baoTelegram('✅ Đã kết nối máy chủ Kỹ thuật SUG với nhóm này.');
  Logger.log('Đã lưu nhóm: ' + c.title + ' (' + c.id + ')');
}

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
