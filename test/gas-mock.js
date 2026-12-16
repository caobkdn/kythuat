// Môi trường Google Apps Script giả lập để chạy thử Code.gs trong Node.
const fs = require('fs'), vm = require('vm');

function cellIn(v) {
  if (typeof v === 'string') {
    if (v.startsWith("'")) return v.slice(1);
    if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v);   // Sheets tự đổi chuỗi số thành số
  }
  return v;
}
class Sheet {
  constructor(name) { this.name = name; this.rows = []; }
  getLastRow() { return this.rows.length; }
  getMaxRows() { return 1000; }
  appendRow(r) { this.rows.push(r.map(cellIn)); }
  setFrozenRows() {}
  deleteRow(r) { this.rows.splice(r - 1, 1); }
  clear() { this.rows = []; }
  setColumnWidth() { return this; }
  getMaxColumns() { return 26; }
  setHiddenGridlines() { return this; }
  getRange(a, b, c, d) {
    if (typeof a === 'string') return new Range(this, 1, 1, 1000, 2);
    return new Range(this, a, b, c || 1, d || 1);
  }
}
class Range {
  constructor(s, r, c, nr, nc) { Object.assign(this, { s, r, c, nr, nc }); }
  _get(fmt) {
    const out = [];
    for (let i = 0; i < this.nr; i++) {
      const row = this.s.rows[this.r - 1 + i] || [];
      const o = [];
      for (let j = 0; j < this.nc; j++) { const v = row[this.c - 1 + j]; o.push(v === undefined ? '' : fmt(v)); }
      out.push(o);
    }
    return out;
  }
  getValues() { return this._get(v => v); }
  getDisplayValues() { return this._get(v => String(v)); }
  setValues(vs) { vs.forEach((row, i) => row.forEach((v, j) => this._set(this.r + i, this.c + j, v))); return this; }
  setValue(v) { this._set(this.r, this.c, v); return this; }
  _set(r, c, v) { while (this.s.rows.length < r) this.s.rows.push([]); this.s.rows[r - 1][c - 1] = cellIn(v); }
  setFontWeight() { return this; } setFontColor() { return this; } setFontColors() { return this; } setFontWeights() { return this; } setHorizontalAlignment() { return this; } setBorder() { return this; } merge() { return this; } breakApart() { return this; } setBackground() { return this; } setFontSize() { return this; } setWrap() { return this; } setVerticalAlignment() { return this; } setBackgrounds() { return this; } setNumberFormat() { return this; } setDataValidation() { return this; }
  createTextFinder(t) {
    const self = this;
    const f = { matchEntireCell() { return f; }, matchCase() { return f; },
      findNext() {
        for (let i = 0; i < self.nr; i++) {
          const v = (self.s.rows[self.r - 1 + i] || [])[self.c - 1];
          if (String(v).toLowerCase() === String(t).toLowerCase()) return { getRow: () => self.r + i };
        }
        return null;
      } };
    return f;
  }
}
function makeEnv() {
  const sheets = {}, props = {}, cache = {}, files = [], fetches = [];
  const ss = { getSheetByName: n => sheets[n] || null, insertSheet: n => (sheets[n] = new Sheet(n)) };
  const cb = {}; const ss2 = { getId: () => 'CB1', getSheetByName: n => cb[n] || null, insertSheet: n => (cb[n] = new Sheet(n)),
    getSheets: () => Object.values(cb), deleteSheet: () => {} };
  // Sheet công bố của các bộ phận khác: CB2, CB3… (CB1 là của Kỹ thuật như cũ)
  const cbs = { CB1: { ss: ss2, sheets: cb } };
  const taoCB = (ten) => {
    const id = 'CB' + (Object.keys(cbs).length + 1), sh = {};
    cbs[id] = { ten, sheets: sh, ss: { getId: () => id, getSheetByName: n => sh[n] || null, insertSheet: n => (sh[n] = new Sheet(n)),
      getSheets: () => Object.values(sh), deleteSheet: () => {} } };
    return cbs[id].ss;
  };
  let daTaoCB1 = false;
  const pad = n => ('0' + n).slice(-2);
  const RealDate = Date;
  const env = {
    SpreadsheetApp: { BorderStyle: { SOLID: 'solid' }, getActive: () => ss, openById: id => (cbs[id] ? cbs[id].ss : ss), create: (ten) => { if (!daTaoCB1) { daTaoCB1 = true; cbs.CB1.ten = ten; return ss2; } return taoCB(ten); },
      newDataValidation: () => ({ requireValueInList() { return this; }, setAllowInvalid() { return this; }, build() { return {}; } }) },
    ScriptApp: { getProjectTriggers: () => [], deleteTrigger() {}, newTrigger: () => { const b = { timeBased: () => b, everyDays: () => b, atHour: () => b, inTimezone: () => b, create: () => { env._triggers++; } }; return b; } },
    CacheService: { getScriptCache: () => ({ get: k => (k in cache ? cache[k] : null), put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: {
      formatDate(d, tz, f) {
        const x = new Date(d.getTime() + 7 * 3600e3);
        return f.replace('yyyy', x.getUTCFullYear()).replace('MM', pad(x.getUTCMonth() + 1)).replace('dd', pad(x.getUTCDate()))
          .replace('HH', pad(x.getUTCHours())).replace('mm', pad(x.getUTCMinutes()));
      },
      sleep: () => {},
      getUuid: () => 'abcdef12-3456-7890-' + (++env._uuid),
      base64Decode: s => Buffer.from(s, 'base64'),
      base64Encode: b => Buffer.from(b).toString('base64'),
      newBlob: (bytes, type, name) => ({ bytes, type, name })
    },
    DriveApp: {
      getFolderById: id => { if (id !== 'F1') throw new Error('no'); return env._folder; },
      createFolder: () => env._folder,
      getFileById: id => ({ setSharing: (a, p) => { env._chiaSe.push([id, a, p]); } }),
      Access: { ANYONE_WITH_LINK: 'ANYONE_WITH_LINK' }, Permission: { VIEW: 'VIEW' }
    },
    _chiaSe: [],
    _folder: { getId: () => 'F1', createFile: b => { files.push(b); return { getUrl: () => 'https://drive.google.com/file/d/' + b.name }; } },
    UrlFetchApp: { fetch: (u, o) => { fetches.push({ u, o });
      const body = /generativelanguage/.test(u) ? JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(env._gemini || { hanh_dong: 'khong_ro' }) }] } }] }) : /getFile/.test(u) ? '{"ok":true,"result":{"file_path":"photos/a.jpg"}}' : /getMe/.test(u) ? '{"ok":true,"result":{"username":"Eco_kythuat_bot"}}' : '{"ok":true,"result":[]}';
      return { getContentText: () => body, getBlob: () => ({ name: 'blob', getBytes: () => [65, 66, 67], setName(n) { this.name = n; return this; } }) }; } },
    ContentService: { createTextOutput: s => ({ s, setMimeType() { return this; } }), MimeType: { JSON: 'json' } },
    Logger: { log: m => env._log.push(m) }, _log: [], _triggers: 0, _uuid: 0, _now: null,
    console
  };
  vm.createContext(env);
  vm.runInContext(fs.readFileSync(__dirname + '/../apps-script/Code.gs', 'utf8'), env);
  env._sheets = sheets; env._cb = cb; env._cbs = cbs; env._props = props; env._cache = cache; env._files = files; env._fetches = fetches;
  return env;
}
module.exports = { makeEnv };
