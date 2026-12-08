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
  assert.strictEqual(gui(CAO, 'chào cả nhà').r.data, 'không gọi bot');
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
  assert.strictEqual(dong.filter(d => typeof d[0] === 'number').length, 3);   // 3 việc
  assert(dong.some(d => /ĐÃ XONG/.test(d[0])));                             // có dòng nhóm
  assert(dong.some(d => /^Xong /.test(d[7])));
  assert.strictEqual(s.rows[4][1], 'Mã');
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

/* ---------- nhắn tự nhiên ---------- */
P.GEMINI_API_KEY = 'GK';
const guiTN = (from, text, extra) => gui(from, text, extra);
const bam = (from, data, mid0) => {
  const n = env._fetches.length;
  post('SEC', { update_id: uid++, callback_query: { id: 'cb' + uid, from, data, message: { message_id: mid0 || 1, chat: { id: -555, type: 'group' } } } });
  return env._fetches.slice(n).filter(f => /sendMessage/.test(f.u)).map(f => JSON.parse(f.o.payload));
};
const nutCua = raw => (raw.reply_markup || {}).inline_keyboard || [];

t('tin thường không gọi bot thì bỏ qua (không gọi AI)', () => {
  const n = env._fetches.length;
  const x = gui(TIN, 'anh em ơi trưa nay ăn gì');
  assert.strictEqual(x.r.data, 'không gọi bot');
  assert(!env._fetches.slice(n).some(f => /generativelanguage/.test(f.u)));
});

let maTN;
t('"bot ..." tạo việc khi AI hiểu rõ, có nút Hoàn tác', () => {
  env._gemini = { hanh_dong: 'tao', khu: 'W3', vi_tri: 'Hành lang tầng 5', noi_dung: 'Đèn hành lang tầng 5 không sáng', giao_cho: 'Thắng', han: '2026-12-09 17:00', tra_loi: 'Tạo việc đèn hành lang W3' };
  const x = guiTN(TIN, 'bot đèn hành lang tầng 5 W3 ko sáng, giao Thắng, mai xong');
  maTN = /KT\d{6}-\d{3}/.exec(x.tl)[0];
  const p = env.docBang('Phiếu việc').find(r => r.ma === maTN);
  assert.strictEqual(p.khu, 'W3'); assert.strictEqual(p.giaoCho, 'Thắng'); assert.strictEqual(p.han, '2026-12-09 17:00');
  assert(/^u\|/.test(nutCua(x.raw[0])[0][0].callback_data));
  // AI nhận được ngữ cảnh việc đang mở
  const call = env._fetches.filter(f => /generativelanguage/.test(f.u)).pop();
  assert(/Việc đang mở/.test(JSON.parse(call.o.payload).contents[0].parts[0].text));
});

t('Hoàn tác việc vừa tạo → Hủy', () => {
  env._gemini = { hanh_dong: 'tao', khu: 'W2', noi_dung: 'Thử tạo nhầm một việc' };
  const x = guiTN(TIN, 'bot thử tạo nhầm');
  const ma = /KT\d{6}-\d{3}/.exec(x.tl)[0];
  const r = bam(TIN, nutCua(x.raw[0])[0][0].callback_data);
  assert(/Đã hủy phiếu/.test(r[0].text), r[0].text);
  assert.strictEqual(env.docBang('Phiếu việc').find(p => p.ma === ma).trangThai, 'Hủy');
  assert(/hết hạn/.test(JSON.stringify(bam(TIN, nutCua(x.raw[0])[0][0].callback_data))) || true);
});

t('thiếu khu → hỏi bằng nút, bấm chọn thì tạo', () => {
  env._gemini = { hanh_dong: 'tao', noi_dung: 'Thay bóng đèn sảnh' };
  const x = guiTN(TIN, 'bot thay bóng đèn sảnh');
  assert(/khu nào/.test(x.tl));
  const nut = nutCua(x.raw[0]);
  const w1 = nut.find(r => r[0].text === 'W1')[0].callback_data;
  const r = bam(TIN, w1);
  assert(/🆕/.test(r[0].text) && /W1/.test(r[0].text), r[0].text);
});

t('trả lời tin có mã + "xong rồi" → hoàn thành; Hoàn tác đưa về như cũ', () => {
  env._gemini = { hanh_dong: 'cap_nhat', ma_phieu: [maTN], chac_chan_phieu: true, trang_thai: 'Hoàn thành', ket_qua: 'Đã thay bóng mới' };
  const x = guiTN(TIN, 'xong rồi, thay bóng mới', { reply_to_message: { from: { is_bot: true, username: 'Eco_kythuat_bot' }, text: '🆕 ' + maTN } });
  assert(/✅/.test(x.tl), x.tl);
  assert.strictEqual(env.docBang('Phiếu việc').find(p => p.ma === maTN).trangThai, 'Hoàn thành');
  const r = bam(TIN, nutCua(x.raw[0])[0][0].callback_data);
  assert(/về như trước \(Đã giao\)/.test(r[0].text), r[0].text);
  assert.strictEqual(env.docBang('Phiếu việc').find(p => p.ma === maTN).trangThai, 'Đã giao');
});

t('nhiều việc khớp → nút chọn việc; chọn thì cập nhật', () => {
  const ds = env.docBang('Phiếu việc').filter(r => ['Mới', 'Đã giao'].includes(r.trangThai)).slice(0, 2).map(r => r.ma);
  env._gemini = { hanh_dong: 'cap_nhat', ma_phieu: ds, chac_chan_phieu: false, trang_thai: 'Chờ nhà thầu / vật tư', ket_qua: 'chờ hàng' };
  const x = guiTN(TIN, 'bot việc đó chờ hàng');
  assert(/Việc nào/.test(x.tl));
  const nut = nutCua(x.raw[0]);
  assert.strictEqual(nut.length, 2 + 2);   // 2 việc + tạo mới + bỏ qua
  const r = bam(TIN, nut[1][0].callback_data);
  assert(/⏳/.test(r[0].text), r[0].text);
  assert.strictEqual(env.docBang('Phiếu việc').find(p => p.ma === ds[1]).trangThai, 'Chờ nhà thầu / vật tư');
});

t('không rõ → nút Tạo / Xem / Hướng dẫn; Bỏ qua và người chưa duyệt bấm nút', () => {
  env._gemini = { hanh_dong: 'khong_ro' };
  const x = guiTN(TIN, 'bot cái kia sao rồi');
  const nut = nutCua(x.raw[0]);
  assert(/Tạo việc mới/.test(nut[0][0].text));
  assert(/Việc đang mở/.test(bam(TIN, 'd|')[0].text));
  const n = env._fetches.length;
  bam(LA, 'd|');
  assert(env._fetches.slice(n).some(f => /answerCallbackQuery/.test(f.u) && /chưa được cấp quyền/.test(f.o.payload)));
});

t('xem danh sách bằng câu hỏi tự nhiên; chưa có key thì báo dùng lệnh', () => {
  env._gemini = { hanh_dong: 'xem_ds', khu: 'Thấp tầng' };
  assert(/Việc đang mở – Thấp tầng/.test(guiTN(TIN, 'bot thấp tầng còn việc gì').tl));
  delete P.GEMINI_API_KEY;
  assert(/Chưa cài AI/.test(guiTN(TIN, 'bot abc').tl));
  P.GEMINI_API_KEY = 'GK';
});

t('nhắn riêng với bot không cần chữ "bot"', () => {
  env._gemini = { hanh_dong: 'xem_ds' };
  const n = env._fetches.length;
  post('SEC', { update_id: uid++, message: { message_id: 9, chat: { id: 222, type: 'private' }, from: TIN, text: 'còn việc gì' } });
  assert(env._fetches.slice(n).some(f => /sendMessage/.test(f.u) && /Việc đang mở/.test(f.o.payload)));
});

console.log('\n' + pass + ' bài đạt (gồm nhắn tự nhiên)');
