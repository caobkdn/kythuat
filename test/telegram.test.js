const assert = require('assert');
const { makeEnv } = require('./gas-mock');
let pass = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('✓', name); } catch (e) { console.log('✗', name, '\n   ', e.stack.split('\n').slice(0, 3).join('\n    ')); process.exitCode = 1; } };

const env = makeEnv();
env.caiDat();
const P = env._props;
P.TELEGRAM_TOKEN = 'TK'; P.TELEGRAM_CHAT_ID = '-555'; P.TELEGRAM_WEBHOOK_SECRET = 'SEC'; P.TELEGRAM_BOT_USERNAME = 'Eco_kythuat_bot';
// thêm khu chung cao tầng
const ch = env._sheets['Cấu hình'];
ch.rows.forEach(r => { if (r[0] === 'Khu vực') r[1] = 'W1,W2,W3,W4,Cao tầng chung,Thấp tầng'; });
env.CacheService.getScriptCache().put('cauhinh', '');  // xóa cache
delete env._cache.cauhinh;

let uid = 1, mid = 100;
const post = (secret, upd) => JSON.parse(env.doPost({ postData: { contents: JSON.stringify({ fn: 'telegram', args: [secret, upd] }) } }).s);
const gui = (from, text, extra) => {
  const n = env._fetches.length;
  const r = post('SEC', { update_id: uid++, message: Object.assign({ message_id: mid++, chat: { id: -555, type: 'group' }, from, text }, extra || {}) });
  const tl = env._fetches.slice(n).filter(f => /sendMessage/.test(f.u)).map(f => JSON.parse(f.o.payload));
  return { r, tl: tl.map(x => x.text).join('\n---\n'), raw: tl };
};
const CAO = { id: 111, first_name: 'Cao', username: 'caobkdn' };
const TIN = { id: 222, first_name: 'Tín' };
const LA = { id: 333, first_name: 'Người lạ' };

t('sai khóa webhook bị chặn', () => {
  assert(!post('SAI', { update_id: 1 }).ok);
});

t('người đầu tiên /toi thành Quản lý', () => {
  const x = gui(CAO, '/toi@Eco_kythuat_bot');
  assert(/Quản lý/.test(x.tl), x.tl);
  assert.strictEqual(env.docBang('Telegram')[0].trangThai, 'Được phép');
});

t('người sau chờ duyệt, bị chặn lệnh; quản lý duyệt kèm họ tên', () => {
  assert(/Chờ Quản lý duyệt/.test(gui(TIN, '/toi').tl));
  assert(/chưa được cấp quyền/.test(gui(TIN, '/ds').tl));
  assert(/chưa được cấp quyền/.test(gui(TIN, '/duyet 222').tl));
  assert(/Đã cấp quyền cho Hồ Đắc Tín/.test(gui(CAO, '/duyet 222 Hồ Đắc Tín').tl));
  assert(/Không có việc đang mở/.test(gui(TIN, '/ds').tl));
});

t('lệnh cho bot khác và tin thường bị bỏ qua; nhóm lạ bị bỏ qua', () => {
  assert.strictEqual(gui(CAO, '/ds@BotKhac').r.data, 'lệnh cho bot khác');
  assert.strictEqual(gui(CAO, 'chào cả nhà').r.data, 'không phải lệnh');
  const r = post('SEC', { update_id: uid++, message: { message_id: 1, chat: { id: -999, type: 'group' }, from: CAO, text: '/ds' } });
  assert.strictEqual(r.data, 'nhóm khác');
});

t('update trùng chỉ xử lý một lần', () => {
  const u = { update_id: 9999, message: { message_id: 5, chat: { id: -555, type: 'group' }, from: CAO, text: '/ds' } };
  post('SEC', u);
  assert.strictEqual(post('SEC', u).data, 'trùng');
});

let ma1;
t('/viec đủ trường: khu, vị trí, nội dung, mức, hạn, giao — không báo trùng vào nhóm', () => {
  const x = gui(TIN, '/viec W3 | Tầng tum | Tháo cửa tầng tum | cao | 10/12 | Thắng');
  ma1 = /KT\d{6}-\d{3}/.exec(x.tl)[0];
  assert.strictEqual(x.raw.length, 1, 'chỉ 1 tin trả lời');
  const p = env.docBang('Phiếu việc').find(r => r.ma === ma1);
  assert.strictEqual(p.khu, 'W3'); assert.strictEqual(p.viTri, 'Tầng tum'); assert.strictEqual(p.muc, 'Cao');
  assert(/-12-10 17:00$/.test(p.han), p.han); assert.strictEqual(p.giaoCho, 'Thắng'); assert.strictEqual(p.nguoiTao, 'Hồ Đắc Tín');
  assert.strictEqual(p.trangThai, 'Đã giao');
});

t('/viec rút gọn: TT | nội dung; CT → khu cao tầng chung; trung bình → Thường', () => {
  gui(TIN, '/viec TT | Thay 3 bộ nguồn hỏng căn NP06');
  gui(TIN, '/viec ct | Các tòa | Dán số đồng hồ nước | trung bình | 23/12');
  const ds = env.docBang('Phiếu việc');
  assert.strictEqual(ds[1].khu, 'Thấp tầng'); assert.strictEqual(ds[1].noiDung, 'Thay 3 bộ nguồn hỏng căn NP06');
  assert.strictEqual(ds[2].khu, 'Cao tầng chung'); assert.strictEqual(ds[2].muc, 'Thường');
  assert(/thiếu|Cú pháp/i.test(gui(TIN, '/viec W3').tl));
  assert(/Không hiểu khu/.test(gui(TIN, '/viec W9 | abc def').tl));
});

t('/dang bằng mã viết tắt, /cho bằng trả lời tin, ghi chú cộng dồn', () => {
  const ngan = ma1.slice(4);   // 1208-001
  assert(/Đang xử lý/.test(gui(TIN, '/dang ' + ngan + ' đã liên hệ nhà thầu').tl));
  const x = gui(TIN, '/cho chờ bản lề mới', { reply_to_message: { text: '🆕 ' + ma1 + ' · Cao' } });
  assert(/Chờ nhà thầu/.test(x.tl), x.tl);
  const p = env.docBang('Phiếu việc').find(r => r.ma === ma1);
  assert(/đã liên hệ nhà thầu/.test(p.ketQua) && /chờ bản lề mới/.test(p.ketQua), p.ketQua);
});

t('trả lời tin có mã + câu bắt đầu bằng số không bị hiểu nhầm thành mã khác', () => {
  const x = gui(TIN, '/dang 3 bản lề đã về', { reply_to_message: { text: ma1 } });
  assert(new RegExp(ma1).test(x.tl), x.tl);
});

t('/giao /han /muc /loai /xem', () => {
  assert(/Giao: Quốc/.test(gui(CAO, '/giao 001 Quốc').tl));
  assert(/Hạn mới: 15\/12\/\d{4} 09:00/.test(gui(CAO, '/han 001 15/12 9h').tl));
  assert(/Mức: Khẩn/.test(gui(CAO, '/muc 001 khẩn').tl));
  assert(/Phân loại: Bảo hành/.test(gui(CAO, '/loai 001 bảo hành').tl));
  assert(/Tháo cửa tầng tum/.test(gui(CAO, '/xem 001').tl));
});

t('/xong kèm ảnh → Hoàn thành, lưu ảnh sau', () => {
  const x = gui(TIN, undefined, { caption: '/xong 001 Đã tháo cửa, cất kho', photo: [{ file_id: 'a' }, { file_id: 'b' }] });
  assert(/Hoàn thành/.test(x.tl) && /Đã lưu 1 ảnh/.test(x.tl), x.tl);
  const p = env.docBang('Phiếu việc').find(r => r.ma === ma1);
  assert.strictEqual(p.trangThai, 'Hoàn thành'); assert(p.xongLuc); assert(p.anhSau.startsWith('https://drive'));
});

t('/huy bắt buộc lý do; mã không tồn tại báo lỗi', () => {
  assert(/lý do hủy/.test(gui(TIN, '/huy 002').tl));
  assert(/Không tìm thấy phiếu/.test(gui(TIN, '/xong 777 abc').tl));
  assert(/Thiếu mã phiếu/.test(gui(TIN, '/xong đã làm').tl));
});

t('/ds liệt kê việc mở, lọc theo khu', () => {
  const x = gui(TIN, '/ds');
  assert(/Việc đang mở: 2/.test(x.tl), x.tl);
  assert(/Việc đang mở – Thấp tầng: 1/.test(gui(TIN, '/ds tt').tl));
});

t('bảng công bố: tạo sheet, ghi việc mở + việc xong 7 ngày, có cảnh báo', () => {
  env.taoBangCongBo();
  const s = env._cb['CongViecTonDong'];
  const dong = s.rows.slice(5);
  assert.strictEqual(dong.length, 3);
  assert(dong.some(d => d[8] === 'Đã xong'));
  assert.strictEqual(s.rows[4][1], 'Mã phiếu');
  const th = env._cb['TongHop'].rows;
  assert(th.some(r => r[0] === 'Tổng cộng' && r[1] === 2), JSON.stringify(th));
});

t('docHan / docKhu / docMuc', () => {
  assert(/^\d{4}-12-05 17:00$/.test(env.docHan('5/12')));
  assert.strictEqual(env.docHan('5/12/2027 7:30'), '2027-12-05 07:30');
  assert.strictEqual(env.docHan('abc'), '');
  assert.strictEqual(env.docKhu('w2 - w3'), 'W2');
  assert.strictEqual(env.docKhu('Thấp tầng'), 'Thấp tầng');
  assert.strictEqual(env.docMuc('Thấp'), 'Thường');
});

console.log('\n' + pass + ' bài đạt');
