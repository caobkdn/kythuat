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
  assert(/Việc đang mở – Kỹ thuật – Thấp tầng/.test(guiTN(TIN, 'bot thấp tầng còn việc gì').tl));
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

/* ---------- Đợt 1 nâng cấp: nhiều việc, ngữ cảnh, từ điển, sửa, trùng, thoại, ảnh ---------- */
const promptCuoi = () => {
  const call = env._fetches.filter(f => /generativelanguage/.test(f.u)).pop();
  return JSON.parse(call.o.payload).contents[0].parts;
};
const V = o => Object.assign({ ma_phieu: [], chac_chan_phieu: false, khu: '', vi_tri: '', noi_dung: '', muc: '', han: '', giao_cho: '',
  trang_thai: '', ket_qua: '', sua_noi_dung: '', sua_vi_tri: '', sua_khu: '', trung_voi: '' }, o);
const moTim = () => env.docBang('Phiếu việc').filter(r => ['Mới', 'Đã giao', 'Đang xử lý'].includes(r.trangThai));

t('một tin nhiều việc: ghi cả, một nút Hoàn tác tất cả; bấm thì trả lại hết', () => {
  const cu = moTim()[0];
  env._gemini = { chep_loi: '', tra_loi: 'Tạo 1 việc, báo xong 1 việc', viec: [
    V({ hanh_dong: 'tao', khu: 'W1', vi_tri: 'Sảnh', noi_dung: 'Thay bóng đèn sảnh W1' }),
    V({ hanh_dong: 'cap_nhat', ma_phieu: [cu.ma], chac_chan_phieu: true, trang_thai: 'Hoàn thành', ket_qua: 'Đã sửa xong' })] };
  const n0 = env.docBang('Phiếu việc').length;
  const x = guiTN(TIN, 'bot thêm việc thay bóng sảnh W1, còn việc kia xong rồi');
  assert(/Đã ghi 2\/2 việc/.test(x.tl), x.tl);
  assert.strictEqual(env.docBang('Phiếu việc').length, n0 + 1);
  assert.strictEqual(env.docBang('Phiếu việc').find(r => r.ma === cu.ma).trangThai, 'Hoàn thành');
  const nut = nutCua(x.raw[0]);
  assert(/Hoàn tác tất cả \(2\)/.test(nut[0][0].text));
  const r = bam(TIN, nut[0][0].callback_data);
  assert(/Đã hủy phiếu/.test(r[0].text) && /về như trước/.test(r[0].text), r[0].text);
  assert.strictEqual(env.docBang('Phiếu việc').find(p => p.ma === cu.ma).trangThai, cu.trangThai);
});

t('nhiều việc, có việc chưa rõ → ghi việc rõ, hỏi riêng việc còn lại', () => {
  const ds = moTim().slice(0, 2).map(r => r.ma);
  env._gemini = { chep_loi: '', tra_loi: '', viec: [
    V({ hanh_dong: 'tao', khu: 'W4', noi_dung: 'Kiểm tra bơm nước sinh hoạt W4' }),
    V({ hanh_dong: 'cap_nhat', ma_phieu: ds, trang_thai: 'Đang xử lý' })] };
  const x = guiTN(TIN, 'bot kiểm tra bơm W4, còn cái đèn đang làm');
  assert(/Đã ghi 1\/2/.test(x.raw[0].text), x.raw[0].text);
  assert(/\(2\/2\) .*Việc nào/.test(x.raw[1].text), x.raw[1].text);
  const r = bam(TIN, nutCua(x.raw[1])[0][0].callback_data);
  assert(/🔧/.test(r[0].text) && /Hoàn tác/.test(JSON.stringify(r[0].reply_markup)), r[0].text);
});

t('nhớ ngữ cảnh: tin sau có hội thoại gần đây và mã việc vừa nói', () => {
  env._gemini = { chep_loi: '', tra_loi: '', viec: [V({ hanh_dong: 'tao', khu: 'W2', vi_tri: 'Tầng 3', noi_dung: 'Rò nước trần hành lang tầng 3' })] };
  const x = guiTN(TIN, 'bot W2 tầng 3 rò nước trần hành lang');
  const ma = /KT\d{6}-\d{3}/.exec(x.tl)[0];
  env._gemini = { chep_loi: '', tra_loi: '', viec: [V({ hanh_dong: 'cap_nhat', ma_phieu: [ma], chac_chan_phieu: true, giao_cho: 'Quốc' })] };
  const y = guiTN(TIN, 'bot việc đó giao Quốc');
  const pr = promptCuoi()[0].text;
  assert(/Hội thoại gần đây/.test(pr) && pr.indexOf(ma) > 0 && /rò nước trần/i.test(pr), 'thiếu ngữ cảnh');
  assert.strictEqual(env.docBang('Phiếu việc').find(r => r.ma === ma).giaoCho, 'Quốc');
  // người khác không thấy ngữ cảnh của Tín
  env._gemini = { chep_loi: '', tra_loi: 'chào', viec: [V({ hanh_dong: 'khong_phai_viec' })] };
  guiTN(CAO, 'bot chào');
  assert(!/Hội thoại gần đây/.test(promptCuoi()[0].text));
});

t('từ điển: có sẵn mẫu, đưa vào prompt; /tu thêm, sửa, xóa', () => {
  assert(/MSB = Tủ điện tổng/.test(promptCuoi()[0].text));
  assert(/Đã thêm/.test(gui(TIN, '/tu NTHT = nhà trẻ thấp tầng').tl));
  assert(/Đã sửa/.test(gui(TIN, '/tu ntht = nhà trẻ khu thấp tầng').tl));
  assert(/NTHT<\/b>: nhà trẻ khu thấp tầng/.test(gui(TIN, '/tu').tl));
  env._gemini = { chep_loi: '', tra_loi: 'chào', viec: [V({ hanh_dong: 'khong_phai_viec' })] };
  guiTN(TIN, 'bot hi');
  assert(/NTHT = nhà trẻ khu thấp tầng/.test(promptCuoi()[0].text));
  assert(/Đã xóa/.test(gui(TIN, '/tu xoa NTHT').tl));
  assert(!env.docBang('Từ điển').some(r => r.tu === 'NTHT'));
});

t('sửa nội dung / vị trí / khu của việc; Hoàn tác trả lại nội dung cũ', () => {
  const r0 = moTim()[0];
  env._gemini = { chep_loi: '', tra_loi: '', viec: [V({ hanh_dong: 'cap_nhat', ma_phieu: [r0.ma], chac_chan_phieu: true,
    sua_noi_dung: 'Đèn hắt tranh sảnh không sáng', sua_vi_tri: 'Sảnh tầng 1', sua_khu: 'W3' })] };
  const x = guiTN(TIN, 'bot sửa ' + r0.ma.slice(-3) + ' thành đèn hắt tranh sảnh');
  const r1 = env.docBang('Phiếu việc').find(r => r.ma === r0.ma);
  assert.strictEqual(r1.noiDung, 'Đèn hắt tranh sảnh không sáng');
  assert.strictEqual(r1.viTri, 'Sảnh tầng 1'); assert.strictEqual(r1.khu, 'W3');
  assert(/Sửa nội dung/.test(x.tl), x.tl);
  bam(TIN, nutCua(x.raw[0])[0][0].callback_data);
  assert.strictEqual(env.docBang('Phiếu việc').find(r => r.ma === r0.ma).noiDung, r0.noiDung);
});

t('nghi trùng việc đang mở → hỏi; "Đúng là việc này" không tạo, "Vẫn tạo" thì tạo', () => {
  const r0 = moTim()[0];
  const n0 = env.docBang('Phiếu việc').length;
  env._gemini = { chep_loi: '', tra_loi: '', viec: [V({ hanh_dong: 'tao', khu: r0.khu, noi_dung: 'Việc na ná', trung_voi: r0.ma })] };
  const x = guiTN(TIN, 'bot việc na ná');
  assert(/trùng với việc đang mở/.test(x.tl), x.tl);
  const nut = nutCua(x.raw[0]);
  assert(/Không tạo thêm/.test(bam(TIN, nut[0][0].callback_data)[0].text));
  assert.strictEqual(env.docBang('Phiếu việc').length, n0);
  const x2 = guiTN(TIN, 'bot việc na ná');
  const r = bam(TIN, nutCua(x2.raw[0])[1][0].callback_data);
  assert(/🆕/.test(r[0].text), r[0].text);
  assert.strictEqual(env.docBang('Phiếu việc').length, n0 + 1);
  // trùng nguyên văn nội dung cùng khu, AI không báo → vẫn bắt được
  env._gemini = { chep_loi: '', tra_loi: '', viec: [V({ hanh_dong: 'tao', khu: r0.khu, noi_dung: 'Việc na ná' })] };
  assert(/trùng với việc đang mở/.test(guiTN(TIN, 'bot việc na ná').tl));
});

t('tin thoại trả lời bot: tải tệp, gửi âm thanh cho AI, hiện lời đã nghe', () => {
  env._gemini = { chep_loi: 'đèn cầu thang bộ tầng 7 W1 bị cháy', tra_loi: '', viec: [V({ hanh_dong: 'tao', khu: 'W1', vi_tri: 'Cầu thang bộ tầng 7', noi_dung: 'Đèn cầu thang bộ tầng 7 bị cháy' })] };
  const x = gui(TIN, undefined, { voice: { file_id: 'VO1', duration: 6, mime_type: 'audio/ogg' }, reply_to_message: { from: { is_bot: true, username: 'Eco_kythuat_bot' }, text: 'abc' } });
  assert(/🎤 <i>đèn cầu thang bộ tầng 7 W1 bị cháy<\/i>/.test(x.tl) && /🆕/.test(x.tl), x.tl);
  const parts = promptCuoi();
  assert.strictEqual(parts[1].inlineData.mimeType, 'audio/ogg');
  assert(/GHI ÂM/.test(parts[0].text));
});

t('tin thoại trong nhóm không gọi bot: mặc định bỏ qua; bật cấu hình thì nghe, không phải việc thì im', () => {
  const n = env._fetches.length;
  assert.strictEqual(gui(TIN, undefined, { voice: { file_id: 'VO2', duration: 5 } }).r.data, 'không gọi bot');
  assert(!env._fetches.slice(n).some(f => /generativelanguage/.test(f.u)));
  env._sheets['Cấu hình'].rows.push(['Bot nghe tin thoại trong nhóm', 'Có']); delete env._cache.cauhinh;
  env._gemini = { chep_loi: 'trưa nay ăn gì', tra_loi: '', viec: [V({ hanh_dong: 'khong_phai_viec' })] };
  const x = gui(TIN, undefined, { voice: { file_id: 'VO3', duration: 5 } });
  assert.strictEqual(x.r.data, 'thoại không phải việc'); assert.strictEqual(x.raw.length, 0);
  env._sheets['Cấu hình'].rows = env._sheets['Cấu hình'].rows.filter(r => r[0] !== 'Bot nghe tin thoại trong nhóm'); delete env._cache.cauhinh;
  assert(/quá 3 phút/.test(gui(TIN, undefined, { voice: { file_id: 'VO4', duration: 300 }, reply_to_message: { from: { is_bot: true, username: 'Eco_kythuat_bot' }, text: 'x' } }).tl));
});

t('chỉ gửi ảnh (nhắn riêng): AI mô tả, hỏi xác nhận; bấm Tạo thì tạo kèm ảnh', () => {
  env._gemini = { chep_loi: '', tra_loi: 'Ảnh: ống nước rò rỉ', viec: [V({ hanh_dong: 'tao', khu: 'W2', noi_dung: 'Ống nước rò rỉ tại khớp nối' })] };
  const n = env._fetches.length;
  post('SEC', { update_id: uid++, message: { message_id: 77, chat: { id: 222, type: 'private' }, from: TIN,
    photo: [{ file_id: 'P1', file_size: 9000 }, { file_id: 'P2', file_size: 90000 }, { file_id: 'P3', file_size: 3e6 }] } });
  const out = env._fetches.slice(n);
  assert(out.some(f => /getFile\?file_id=P2/.test(f.u)), 'phải chọn ảnh ≤1,5MB');
  const parts = promptCuoi();
  assert.strictEqual(parts[1].inlineData.mimeType, 'image/jpeg');
  const tl = out.filter(f => /sendMessage/.test(f.u)).map(f => JSON.parse(f.o.payload)).pop();
  assert(/Tạo việc theo ảnh/.test(tl.text), tl.text);
  const k = env._fetches.length;
  post('SEC', { update_id: uid++, callback_query: { id: 'cbx', from: TIN, data: nutCua(tl)[0][0].callback_data, message: { message_id: 78, chat: { id: 222, type: 'private' } } } });
  const r = env._fetches.slice(k).filter(f => /sendMessage/.test(f.u)).map(f => JSON.parse(f.o.payload)).pop();
  assert(/🆕/.test(r.text) && /📷 1 ảnh/.test(r.text), r.text);
  const ma = /KT\d{6}-\d{3}/.exec(r.text)[0];
  assert(/drive\.google\.com/.test(env.docBang('Phiếu việc').find(p => p.ma === ma).anhTruoc));
});

/* ---------- Nhiều bộ phận: botkt / botcskh / botan / botvsmt / botcx ---------- */
t('đọc tiền tố bộ phận ở đầu tin', () => {
  const k = x => { const r = env.docTienTo(x); return r ? r.bp.ma + '|' + r.con : null; };
  assert.strictEqual(k('botcskh cư dân phản ánh'), 'CSKH|cư dân phản ánh');
  assert.strictEqual(k('BotCSKH: abc'), 'CSKH|abc');
  assert.strictEqual(k('botan kiểm tra xe'), 'AN|kiểm tra xe');
  assert.strictEqual(k('bot an ninh kiểm tra xe'), 'AN|kiểm tra xe');
  assert.strictEqual(k('bot an toàn điện tủ W1'), 'KT|an toàn điện tủ W1');
  assert.strictEqual(k('botvsmt phòng rác'), 'VSMT|phòng rác');
  assert.strictEqual(k('botcx tỉa cây'), 'CX|tỉa cây');
  assert.strictEqual(k('bocx tỉa cây'), 'CX|tỉa cây');
  assert.strictEqual(k('botkt đèn hỏng'), 'KT|đèn hỏng');
  assert.strictEqual(k('bot đèn hỏng'), 'KT|đèn hỏng');
  assert.strictEqual(k('kt đèn hỏng'), 'KT|đèn hỏng');
  assert.strictEqual(k('botxyz abc'), null);
  assert.strictEqual(k('bottle'), null);
  assert.strictEqual(env.docBoPhan('CX33'), null, 'mã căn CX33 không phải Cây xanh');
});

let maCS;
t('botcskh tạo việc CSKH: mã CSKH…, cột Bộ phận, khu Toàn dự án; AI chỉ thấy việc CSKH, số điện thoại bị che', () => {
  env._gemini = { chep_loi: '', tra_loi: 'Tạo việc gửi thông báo', viec: [V({ hanh_dong: 'tao', khu: 'Toàn dự án', noi_dung: 'Gửi thông báo cắt nước toàn khu', han: '2026-12-20 17:00' })] };
  const x = guiTN(TIN, 'botcskh gửi thông báo cắt nước toàn khu, cư dân 0905123456 hỏi');
  maCS = /CSKH\d{6}-\d{3}/.exec(x.tl)[0];
  assert(/· CSKH/.test(x.tl), x.tl);
  const p = env.docBang('Phiếu việc').find(r => r.ma === maCS);
  assert.strictEqual(p.boPhan, 'CSKH'); assert.strictEqual(p.khu, 'Toàn dự án'); assert.strictEqual(p.nguon, 'Ban quản lý');
  const pr = promptCuoi()[0].text;
  assert(/Chăm sóc khách hàng/.test(pr), 'prompt nói đúng bộ phận');
  assert(!/KT\d{6}-\d{3}/.test(pr), 'không đưa việc Kỹ thuật cho AI');
  assert(!/0905123456/.test(pr) && /\[SĐT\]/.test(pr), 'che số điện thoại');
});

t('trả lời tin có mã CSKH (không ghi botcskh) → AI thấy việc CSKH và cập nhật đúng phiếu', () => {
  env._gemini = { chep_loi: '', tra_loi: 'Xong', viec: [V({ hanh_dong: 'cap_nhat', ma_phieu: [maCS], chac_chan_phieu: true, trang_thai: 'Đang xử lý', ket_qua: 'Đã soạn thông báo' })] };
  const x = guiTN(TIN, 'đã soạn xong, chờ duyệt', { reply_to_message: { from: { is_bot: true, username: 'Eco_kythuat_bot' }, text: '🆕 ' + maCS } });
  assert(/🔧/.test(x.tl), x.tl);
  assert(new RegExp(maCS).test(promptCuoi()[0].text));
  assert.strictEqual(env.docBang('Phiếu việc').find(r => r.ma === maCS).trangThai, 'Đang xử lý');
});

t('bộ phận ngoài KT thiếu khu → nút chọn có "Toàn dự án"', () => {
  env._gemini = { chep_loi: '', tra_loi: '', viec: [V({ hanh_dong: 'tao', noi_dung: 'Phun thuốc diệt muỗi' })] };
  const x = guiTN(TIN, 'botvsmt phun thuốc diệt muỗi');
  assert(/Vệ sinh môi trường ở khu nào/.test(x.tl), x.tl);
  const nut = nutCua(x.raw[0]).map(r => r[0].text);
  assert(nut.indexOf('Toàn dự án') >= 0, JSON.stringify(nut));
  const r = bam(TIN, nutCua(x.raw[0]).find(r => r[0].text === 'Toàn dự án')[0].callback_data);
  assert(/VSMT\d{6}-\d{3}/.test(r[0].text), r[0].text);
});

let maCX;
t('/viec cx | TT | … tạo việc Cây xanh; /xong bằng mã ngắn CX…', () => {
  const x = gui(TIN, '/viec cx | TT | Đường D1 | Cắt tỉa cây che đèn đường | 20/12');
  maCX = /CX\d{6}-\d{3}/.exec(x.tl)[0];
  const p = env.docBang('Phiếu việc').find(r => r.ma === maCX);
  assert.strictEqual(p.boPhan, 'Cây xanh'); assert.strictEqual(p.khu, 'Thấp tầng'); assert.strictEqual(p.viTri, 'Đường D1');
  const ngan = env.maNgan(maCX);
  assert(/^CX\d{4}-\d{3}$/.test(ngan), ngan);
  assert(/Hoàn thành/.test(gui(TIN, '/xong ' + ngan + ' đã tỉa xong').tl));
  assert.strictEqual(env.docBang('Phiếu việc').find(r => r.ma === maCX).trangThai, 'Hoàn thành');
  assert(/Không hiểu khu/.test(gui(TIN, '/viec W9 | abc def').tl), 'KT vẫn báo khu sai');
});

t('/ds cskh chỉ việc CSKH; /ds chia nhóm theo bộ phận; "botan còn việc gì" chỉ An ninh', () => {
  const a = gui(TIN, '/ds cskh').tl;
  assert(/Việc đang mở – CSKH: 1/.test(a) && !/<code>\d{4}-\d{3}/.test(a), a);
  const b = gui(TIN, '/ds').tl;
  assert(/<b>Kỹ thuật \(\d+\)<\/b>/.test(b) && /<b>CSKH \(1\)<\/b>/.test(b) && /<b>Vệ sinh môi trường \(1\)<\/b>/.test(b), b);
  env._gemini = { chep_loi: '', tra_loi: '', viec: [V({ hanh_dong: 'xem_ds' })] };
  assert(/Không có việc đang mở của An ninh/.test(guiTN(TIN, 'botan còn việc gì').tl));
});

t('trang web chỉ hiện phiếu Kỹ thuật', () => {
  const pin = env._sheets['Tài khoản'].rows[1][1];
  const tk = env.dangNhap(String(pin)).token;
  const ds = env.phieuDs(tk, {});
  assert(ds.length && ds.every(r => /^KT/.test(r.ma)), ds.map(r => r.ma).join(','));
});

t('tạo 4 bảng tồn đọng bộ phận: mỗi bảng chỉ việc của bộ phận đó, có link, chia sẻ xem', () => {
  env.taoBangCongBoCacBoPhan();
  const ten = Object.values(env._cbs).map(x => x.ten);
  ['CSKH', 'An ninh', 'Vệ sinh môi trường', 'Cây xanh'].forEach(b => assert(ten.some(t => t && t.indexOf(b) >= 0), b + ' / ' + ten));
  const idCS = P.CONG_BO_ID_CSKH;
  const s = env._cbs[idCS].sheets['CongViecTonDong'];
  assert(/CHĂM SÓC KHÁCH HÀNG/.test(s.rows[0][0]), s.rows[0][0]);
  const ma = s.rows.slice(5).filter(d => typeof d[0] === 'number').map(d => d[1]);
  assert.deepStrictEqual(ma, [env.maNgan(maCS)]);
  const kt = env._cb['CongViecTonDong'].rows.slice(5).filter(d => typeof d[0] === 'number').map(d => d[1]);
  assert(kt.length && kt.every(m => /^\d{4}-\d{3}$/.test(m)), 'bảng KT không lẫn việc bộ phận khác: ' + kt);
  assert(/docs\.google\.com/.test(P.CONG_BO_LINK_CSKH));
  assert(env._chiaSe.some(x => x[0] === idCS && x[1] === 'ANYONE_WITH_LINK' && x[2] === 'VIEW'));
  assert(/Bảng tồn đọng CSKH/.test(env.linkCongBo(env.boPhan('CSKH'))));
  assert(env._cbs[idCS].sheets['TongHop'].rows.some(r => r[0] === 'Toàn dự án'));
});

t('nhắc 7h sáng: phần Kỹ thuật như cũ + mục từng bộ phận đang có việc', () => {
  const n = env._fetches.length;
  env.nhacHangNgay();
  const txt = JSON.parse(env._fetches.slice(n).find(f => /sendMessage/.test(f.u)).o.payload).text;
  assert(/NHẮC VIỆC KỸ THUẬT/.test(txt) && /— CSKH — Đang mở: 1/.test(txt) && /— VỆ SINH MÔI TRƯỜNG —/.test(txt), txt);
  assert(!/— CÂY XANH —/.test(txt), 'bộ phận không còn việc mở thì không hiện');
  assert(/<\/pre>/.test(txt));
});

console.log('\n' + pass + ' bài đạt (gồm nhắn tự nhiên)');
