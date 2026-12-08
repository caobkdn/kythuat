/**
 * Trạm chuyển tiếp Telegram → Apps Script (Cloudflare Worker "kythuat-telegram").
 * Telegram gửi webhook tới đây; trạm chuyển nguyên update và khóa bí mật (header
 * X-Telegram-Bot-Api-Secret-Token) sang máy chủ Apps Script. Apps Script tự kiểm khóa.
 * Trạm không lưu gì và không giữ khóa nào.
 */
const GAS = 'https://script.google.com/macros/s/AKfycbwJrGphHGbIZOtDkcLjvrB39XfYkBGq5rMbtT3Yxw9XP9pBBzhzBXCZKgCK8cpV3vuF/exec';

export default {
  async fetch(req) {
    if (req.method !== 'POST') return new Response('Trạm Telegram Kỹ thuật SUG đang chạy.');
    const secret = req.headers.get('X-Telegram-Bot-Api-Secret-Token') || '';
    if (!secret) return new Response('forbidden', { status: 403 });
    let upd;
    try { upd = await req.json(); } catch (e) { return new Response('bad request', { status: 400 }); }
    try {
      await fetch(GAS, { method: 'POST', redirect: 'follow', body: JSON.stringify({ fn: 'telegram', args: [secret, upd] }) });
    } catch (e) {
      return new Response('upstream error', { status: 502 });   // Telegram sẽ gửi lại; Apps Script bỏ update trùng
    }
    return new Response('ok');
  }
};
