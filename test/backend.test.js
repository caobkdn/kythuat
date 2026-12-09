const assert = require('assert');
const { makeEnv } = require('./gas-mock');
let pass = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('✓', name); } catch (e) { console.log('✗', name, '\n   ', e.stack.split('\n').slice(0, 3).join('\n    ')); process.exitCode = 1; } };
const post = (env, fn, args) => JSON.parse(env.doPost({ postData: { contents: JSON.stringify({ fn, args }) } }).s);
const ok = r => { assert(r.ok, r.error); return r.data; };

const env = makeEnv();
env.caiDat();
env._props.TELEGRAM_TOKEN = 'TK'; env._props.TELEGRAM_CHAT_ID = '-100';
const S = env._sheets;
const homNay = env.homNay();
const pinQL = String(S['Tài khoản'].rows[1][1]);
// thêm 1 trưởng ca
S['Tài khoản'].appendRow(["'Tín", "'246813", "'Trưởng ca", "'Có", '']);

t('caiDat tạo đủ trang tính, mẫu kiểm tra, kế hoạch bảo trì, PIN, lịch nhắc', () => {
  ['Tài khoản', 'Nhân viên', 'Lịch ca', 'Chấm công', 'Sổ giao ca', 'Phiếu việc', 'Mẫu kiểm tra', 'Tuần tra', 'Thiết bị',
    'Kế hoạch bảo trì', 'Nhật ký bảo trì', 'Chứng chỉ', 'Cấu hình', 'Nhật ký'].forEach(n => assert(S[n], n));
  assert(/^\d{6}$/.test(pinQL), pinQL);
  assert(S['Mẫu kiểm tra'].rows.length > 20);
  assert.strictEqual(S['Kế hoạch bảo trì'].rows.length - 1, 4 * 10 + 2);
  assert.strictEqual(env._triggers, 1);
});

t('PIN sai bị từ chối, hàm lạ bị chặn, chưa đăng nhập bị chặn', () => {
  assert(/không đúng/.test(post(env, 'dangNhap', ['000000']).error));
  assert(/không hợp lệ/.test(post(env, 'caiDat', []).error));
  assert(/PHIEN_HET/.test(post(env, 'tongQuan', ['xyz']).error));
});

const ql = ok(post(env, 'dangNhap', [pinQL]));
const tc = ok(post(env, 'dangNhap', ['246813']));
t('đăng nhập trả boot', () => {
  assert.strictEqual(ql.vaiTro, 'Quản lý');
  assert.strictEqual(tc.vaiTro, 'Trưởng ca');
  assert.deepStrictEqual(ql.boot.khu, ['W1', 'W2', 'W3', 'W4', 'Thấp tầng']);
  assert.strictEqual(ql.boot.ca.length, 4);
  assert(ql.boot.mau.length > 20);
});

t('trưởng ca không được thêm nhân viên', () => {
  assert(/Chỉ tài khoản Quản lý/.test(post(env, 'nhanVienLuu', [tc.token, { ten: 'Ai đó' }]).error));
});

t('quản lý thêm nhân viên, mã tự tăng', () => {
  const a = ok(post(env, 'nhanVienLuu', [ql.token, { ten: 'Lê Văn Thắng', chucDanh: 'Kỹ thuật viên', khu: 'W1', sdt: '0905 111 222' }]));
  const b = ok(post(env, 'nhanVienLuu', [ql.token, { ten: 'Trần Minh', chucDanh: 'Kỹ thuật viên', khu: 'W2' }]));
  const c = ok(post(env, 'nhanVienLuu', [ql.token, { ten: 'Nguyễn Tín', chucDanh: 'Trưởng ca', khu: 'W3' }]));
  assert.deepStrictEqual([a.ma, b.ma, c.ma], ['KT001', 'KT002', 'KT003']);
  assert.strictEqual(a.sdt, '0905111222');
  const sua = ok(post(env, 'nhanVienLuu', [ql.token, { ma: 'KT002', ten: 'Trần Minh', chucDanh: 'Tổ trưởng', khu: 'W2' }]));
  assert.strictEqual(sua.chucDanh, 'Tổ trưởng');
  assert.strictEqual(S['Nhân viên'].rows.length, 4);
});

const CA1 = 'Ca 1 (06:00–14:00)';
t('xếp lịch ca lặp 7 ngày, xếp lại thì thay thế', () => {
  const r = ok(post(env, 'caLuuLich', [tc.token, homNay, CA1, [{ maNV: 'KT001' }, { maNV: 'KT002' }], env.congNgay(homNay, 6)]));
  assert.deepStrictEqual(r, { soNgay: 7, soNguoi: 2 });
  assert.strictEqual(S['Lịch ca'].rows.length - 1, 14);
  ok(post(env, 'caLuuLich', [tc.token, homNay, CA1, [{ maNV: 'KT001' }, { maNV: 'KT003', khu: 'W4' }]]));
  const l = ok(post(env, 'caLay', [tc.token, homNay, CA1])).lich;
  assert.deepStrictEqual(l.map(x => x.maNV).sort(), ['KT001', 'KT003']);
  assert.strictEqual(l.find(x => x.maNV === 'KT003').khu, 'W4');
  assert.strictEqual(S['Lịch ca'].rows.length - 1, 14);
});

t('chấm công: kiểm lỗi, ghi đè theo ngày+ca+NV', () => {
  assert(/chưa chọn/.test(post(env, 'chamCongLuu', [tc.token, homNay, CA1, [{ maNV: 'KT001', trangThai: '' }]]).error));
  assert(/07:30/.test(post(env, 'chamCongLuu', [tc.token, homNay, CA1, [{ maNV: 'KT001', trangThai: 'Có mặt', gioVao: '7h' }]]).error));
  assert(/chưa tới/.test(post(env, 'chamCongLuu', [tc.token, env.congNgay(homNay, 1), CA1, []]).error));
  ok(post(env, 'chamCongLuu', [tc.token, homNay, CA1, [{ maNV: 'KT001', trangThai: 'Có mặt', gioVao: '06:00', gioRa: '14:00' },
    { maNV: 'KT003', trangThai: 'Đi muộn', gioVao: '06:20', ghiChu: 'xe hỏng' }]]));
  ok(post(env, 'chamCongLuu', [tc.token, homNay, CA1, [{ maNV: 'KT001', trangThai: 'Có mặt', tangCa: 2 }]]));
  const c = ok(post(env, 'caLay', [tc.token, homNay, CA1])).cham;
  assert.strictEqual(c.length, 2);
  assert.strictEqual(c.find(x => x.maNV === 'KT001').tangCa, '2');
});

t('tổng hợp tháng', () => {
  const r = ok(post(env, 'chamCongThang', [ql.token, homNay.slice(0, 7)]));
  const a = r.ds.find(x => x.maNV === 'KT001'), c = r.ds.find(x => x.maNV === 'KT003');
  assert.strictEqual(a.coMat, 1); assert.strictEqual(a.tangCa, 2);
  assert.strictEqual(c.diMuon, 1);
  assert.strictEqual(c.ngay[Number(homNay.slice(8))], 'M');
});

t('sổ giao ca: có tồn đọng thì báo Telegram, ghi lại thì đè', () => {
  const n = env._fetches.length;
  assert(/công việc đã làm/.test(post(env, 'giaoCaLuu', [tc.token, { ngay: homNay, ca: CA1, noiDung: '' }]).error));
  ok(post(env, 'giaoCaLuu', [tc.token, { ngay: homNay, ca: CA1, khu: 'W1', noiDung: 'Tuần tra phòng bơm W1, thay 2 đèn hành lang T5', tonDong: 'Phòng bơm W1 đọng nước', nguoiNhan: 'Thắng' }]));
  ok(post(env, 'giaoCaLuu', [tc.token, { ngay: homNay, ca: CA1, khu: 'W1', noiDung: 'Tuần tra phòng bơm W1 (sửa)', tonDong: '' }]));
  assert.strictEqual(S['Sổ giao ca'].rows.length - 1, 1);
  assert.strictEqual(env._fetches.length, n + 1);
  assert(/Phòng bơm W1 đọng nước/.test(JSON.parse(env._fetches[n].o.payload).text));
});

let ma1;
t('tạo phiếu: hạn theo mức, có người giao → Đã giao, báo Telegram', () => {
  assert(/khu vực/.test(post(env, 'phieuTao', [tc.token, { noiDung: 'abc' }]).error));
  const p = ok(post(env, 'phieuTao', [tc.token, { khu: 'W1', viTri: 'Tầng hầm', heThong: 'PCCC', muc: 'Khẩn', nguon: 'Bảo vệ',
    noiDung: 'Báo cháy giả tầng hầm W1, nghi lỗi module', giaoCho: 'Nguyễn Tín', phanLoai: 'Bảo hành', donVi: 'Nhà thầu bảo hành',
    anh: ['data:image/jpeg;base64,' + Buffer.from('anh').toString('base64')] }]));
  ma1 = p.ma;
  assert(/^KT\d{6}-001$/.test(p.ma), p.ma);
  assert.strictEqual(p.trangThai, 'Đã giao');
  assert(p.anhTruoc.startsWith('https://drive'));
  const gio = (new Date(p.han.replace(' ', 'T') + ':00+07:00') - new Date(p.taoLuc.replace(' ', 'T') + ':00+07:00')) / 3600e3;
  assert.strictEqual(gio, 4);
  assert(/Phiếu mới/.test(JSON.parse(env._fetches[env._fetches.length - 1].o.payload).text));
  const p2 = ok(post(env, 'phieuTao', [tc.token, { khu: 'Thấp tầng', viTri: 'TT2', heThong: 'Chiếu sáng', noiDung: 'Đèn đường TT2 nhảy CB', han: '2020-01-01 08:00' }]));
  assert.strictEqual(p2.ma.slice(-3), '002');
  assert.strictEqual(p2.trangThai, 'Mới');
});

t('đóng phiếu cần kết quả; hoàn thành ghi giờ xong; mở lại xóa giờ xong', () => {
  assert(/kết quả xử lý/.test(post(env, 'phieuCapNhat', [tc.token, ma1, { trangThai: 'Hoàn thành' }]).error));
  const r = ok(post(env, 'phieuCapNhat', [tc.token, ma1, { trangThai: 'Hoàn thành', ketQua: 'Nhà thầu thay module tầng hầm' }]));
  assert(r.xongLuc);
  assert(/✅/.test(JSON.parse(env._fetches[env._fetches.length - 1].o.payload).text));
  const r2 = ok(post(env, 'phieuCapNhat', [tc.token, ma1, { trangThai: 'Đang xử lý' }]));
  assert.strictEqual(r2.xongLuc, '');
  ok(post(env, 'phieuCapNhat', [tc.token, ma1, { trangThai: 'Hoàn thành' }]));
});

t('danh sách phiếu có cờ quá hạn; tổng quan đếm đúng', () => {
  const ds = ok(post(env, 'phieuDs', [tc.token, {}]));
  assert.strictEqual(ds.length, 2);
  assert.strictEqual(ds.find(x => x.khu === 'Thấp tầng').quaHan, true);
  const tq = ok(post(env, 'tongQuan', [tc.token]));
  assert.strictEqual(tq.phieu.mo, 1); assert.strictEqual(tq.phieu.quaHan, 1);
  assert.strictEqual(tq.phieu.xong7, 1);
  assert.strictEqual(tq.cong.daCham, 2);
});

t('tuần tra: số ngoài ngưỡng → Không đạt, tạo phiếu tự động', () => {
  const mau = ql.boot.mau.filter(m => m.apDung === 'Cao tầng' && m.cum === 'Phòng bơm sinh hoạt');
  const so = mau.find(m => m.kieu === 'Số' && m.dv === 'bar');
  const ketQua = mau.map(m => m.kieu === 'Số' ? { ma: m.ma, giaTri: m === so ? '2,1' : '80' } : { ma: m.ma, dat: 'Đạt' });
  assert(/cần ghi mô tả/.test(post(env, 'tuanTraLuu', [tc.token, { khu: 'W1', ca: CA1, ketQua }]).error));
  ketQua.find(x => x.ma === so.ma).ghiChu = 'Áp tụt, bơm không tự chạy';
  const r = ok(post(env, 'tuanTraLuu', [tc.token, { khu: 'W1', ca: CA1, ketQua, taoPhieu: true, nguoiKT: 'Lê Văn Thắng' }]));
  assert.strictEqual(r.soMuc, 4); assert.strictEqual(r.khongDat, 1); assert.strictEqual(r.phieu.length, 1);
  const ds = ok(post(env, 'tuanTraDs', [tc.token, homNay]));
  assert.strictEqual(ds[0].muc.find(m => m.dat === 'Không đạt').giaTri, '2,1 bar');
  const p = ok(post(env, 'phieuDs', [tc.token, {}])).find(x => x.ma === r.phieu[0]);
  assert.strictEqual(p.heThong, 'Cấp thoát nước / Bơm');
  assert.strictEqual(p.nguon, 'Tuần tra');
});

t('bảo trì: chưa có lần đầu → ghi thực hiện → trong hạn; quá hạn khi lần cuối cũ', () => {
  let d = ok(post(env, 'baoTriDs', [tc.token]));
  const kh = d.keHoach.find(x => x.khu === 'W1' && /máy phát/.test(x.congViec));
  assert.strictEqual(kh.tinhTrang, 'Chưa có lần đầu');
  ok(post(env, 'baoTriGhi', [tc.token, { maKH: kh.ma, ngay: homNay, ketQua: 'Đạt' }]));
  const kh2 = d.keHoach.find(x => x.khu === 'W2' && /máy phát/.test(x.congViec));
  ok(post(env, 'baoTriGhi', [tc.token, { maKH: kh2.ma, ngay: env.congNgay(homNay, -10), ketQua: 'Có tồn tại', ghiChu: 'Ắc quy yếu 22V', taoPhieu: true }]));
  d = ok(post(env, 'baoTriDs', [tc.token]));
  assert.strictEqual(d.keHoach.find(x => x.ma === kh.ma).tinhTrang, 'Sắp đến hạn');   // chu kỳ 7 ≤ báo trước 7
  assert.strictEqual(d.keHoach.find(x => x.ma === kh2.ma).tinhTrang, 'Quá hạn');
  assert.strictEqual(d.keHoach[0].tinhTrang, 'Quá hạn');
  assert.strictEqual(d.nhatKy.length, 2);
  assert(d.nhatKy.find(x => x.phieu));
  // ghi một lần cũ hơn không làm lùi "lần gần nhất"
  ok(post(env, 'baoTriGhi', [tc.token, { maKH: kh.ma, ngay: env.congNgay(homNay, -30) }]));
  assert.strictEqual(ok(post(env, 'baoTriDs', [tc.token])).keHoach.find(x => x.ma === kh.ma).lanCuoi, homNay);
});

t('chứng chỉ: sắp hết hạn hiện ở tổng quan', () => {
  assert(/Chỉ tài khoản Quản lý/.test(post(env, 'chungChiLuu', [tc.token, {}]).error));
  ok(post(env, 'chungChiLuu', [ql.token, { maNV: 'KT001', loai: 'An toàn điện', so: 'AT-01', hetHan: env.congNgay(homNay, 10) }]));
  ok(post(env, 'chungChiLuu', [ql.token, { maNV: 'KT002', loai: 'PCCC & CNCH', hetHan: '31/12/2030' }]));
  const tq = ok(post(env, 'tongQuan', [tc.token]));
  assert.strictEqual(tq.chungChi.length, 1);
  assert.strictEqual(tq.chungChi[0].conNgay, 10);
  const ns = ok(post(env, 'nhanSuDs', [tc.token]));
  assert.strictEqual(ns.chungChi.find(x => x.maNV === 'KT002').hetHan, '2030-12-31');
  assert(!('ghiChu' in ns.nhanVien[0]));
});

t('nhắc hằng ngày gửi một tin tổng hợp', () => {
  const n = env._fetches.length;
  env.nhacHangNgay();
  assert.strictEqual(env._fetches.length, n + 1);
  const txt = JSON.parse(env._fetches[n].o.payload).text;
  assert(/NHẮC VIỆC KỸ THUẬT/.test(txt) && /VIỆC QUÁ HẠN/.test(txt) && /CHỨNG CHỈ/.test(txt), txt);
  assert(/^☀️ <pre>[\s\S]*<\/pre>/.test(txt), 'cả khối trong <pre> để chạm là chép');
  assert(!/KT\d{6}-\d{3}/.test(txt), 'không có mã phiếu');
  assert(!/chấm công|tuần tra|Nguyễn Tín/i.test(txt), 'không có chấm công, tuần tra, tên người làm');
  console.log(txt);
});

t('ô chữ được ghi dạng text, chặn công thức', () => {
  ok(post(env, 'phieuTao', [tc.token, { khu: 'W2', noiDung: '=IMPORTXML("http://x")' }]));
  const row = S['Phiếu việc'].rows[S['Phiếu việc'].rows.length - 1];
  assert.strictEqual(row[6], '=IMPORTXML("http://x")');  // mock bỏ dấu ' khi lưu – nghĩa là đã có tiền tố '
});

t('chuẩn ngày', () => {
  assert.strictEqual(env.chuanNgay('5/1/2027'), '2027-01-05');
  assert.strictEqual(env.chuanNgay('2027-02-30'), '');
  assert.strictEqual(env.chuanNgayGio('2027-01-05T08:30'), '2027-01-05 08:30');
});

console.log('\n' + pass + ' bài đạt');
