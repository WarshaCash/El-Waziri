// محاكي Google Sheets/Apps Script في الذاكرة: يشغّل ملف apps-script/Code.gs الحقيقي كما هو (بلا نسخة موازية للمنطق).
// يُستعمل في اختبار الخادم المباشر وفي اختبار الجهازين بالمتصفح.
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { randomUUID, createHash, createHmac } from 'node:crypto';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MAX_CELL = 50000;

class FakeSheet {
  constructor(name) { this.name = name; this.grid = []; this.maxRows = 1000; this.maxCols = 26; this.writes = 0; }
  cellAt(r, c) { const v = this.grid[r - 1]?.[c - 1]; return v === undefined ? '' : v; }
  getLastRow() { for (let r = this.grid.length; r >= 1; r--) if (this.grid[r - 1]?.some((v) => v !== '' && v !== undefined)) return r; return 0; }
  getLastColumn() { let max = 0; for (const row of this.grid) row?.forEach((v, i) => { if (v !== '' && v !== undefined) max = Math.max(max, i + 1); }); return max; }
  getMaxRows() { return this.maxRows; }
  getMaxColumns() { return this.maxCols; }
  insertRowsAfter(_, n) { this.maxRows += n; }
  insertColumnsAfter(_, n) { this.maxCols += n; }
  setFrozenRows() {}
  setRightToLeft() {}
  deleteRow(r) { this.grid.splice(r - 1, 1); this.maxRows -= 1; }
  deleteRows(start, n) { this.grid.splice(start - 1, n); this.maxRows -= n; }
  deleteColumns(start, n) { this.grid.forEach((row) => row?.splice(start - 1, n)); this.maxCols -= n; }
  getRange(row, col, nRows = 1, nCols = 1) {
    const sheet = this;
    if (row + nRows - 1 > sheet.maxRows || col + nCols - 1 > sheet.maxCols) throw new Error(`النطاق خارج حدود الجدول ${sheet.name}`);
    const chain = { setFontWeight() { return chain; }, setBackground() { return chain; }, setFontColor() { return chain; }, setNumberFormats() { return chain; } };
    return Object.assign(chain, {
      getValues: () => Array.from({ length: nRows }, (_, i) => Array.from({ length: nCols }, (_, j) => sheet.cellAt(row + i, col + j))),
      setValues(values) {
        sheet.writes++;
        values.forEach((line, i) => line.forEach((v, j) => {
          if (typeof v === 'string' && v.length > MAX_CELL) throw new Error('الخلية أطول من 50000 حرف');
          (sheet.grid[row + i - 1] ||= [])[col + j - 1] = v;
        }));
        return chain;
      },
      clearContent() { for (let i = 0; i < nRows; i++) for (let j = 0; j < nCols; j++) if (sheet.grid[row + i - 1]) sheet.grid[row + i - 1][col + j - 1] = ''; return chain; },
    });
  }
}

export function createAppsScript({ requireLogin = true } = {}) {
  const sheets = new Map(), props = new Map(), cache = new Map(), clock = { offset: 0 };
  const signed = (buf) => [...buf].map((b) => (b > 127 ? b - 256 : b));
  const spreadsheet = {
    getSheetByName: (name) => sheets.get(name) || null,
    insertSheet: (name) => { const s = new FakeSheet(name); sheets.set(name, s); return s; },
    getSheets: () => [...sheets.values()],
    deleteSheet: (s) => sheets.delete(s.name),
  };
  const sandbox = {
    SpreadsheetApp: { getActive: () => spreadsheet, getUi: () => { throw new Error('no ui'); } },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props.get(k) ?? null, setProperty: (k, v) => props.set(k, v) }) },
    CacheService: { getScriptCache: () => ({
      get: (k) => cache.get(k) ?? null, put: (k, v) => { cache.set(k, v); }, remove: (k) => { cache.delete(k); },
    }) },
    Date: { now: () => Date.now() + clock.offset },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (text) => ({ text, setMimeType() { return this; } }) },
    Utilities: {
      getUuid: () => randomUUID(),
      DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
      computeDigest: (_, text) => signed(createHash('sha256').update(text, 'utf8').digest()),
      computeHmacSha256Signature: (text, key) => signed(createHmac('sha256', key).update(text, 'utf8').digest()),
    },
    Logger: { log() {} },
    JSON, Math, Object, String, Number, Array, Boolean, Error,
  };
  vm.runInNewContext(readFileSync(resolve(root, 'apps-script/Code.gs'), 'utf8'), sandbox);
  sandbox.REQUIRE_LOGIN = requireLogin;
  const PASSWORD = 'كلمة-سر-للاختبار';
  sandbox.setPasswordValue_(PASSWORD);
  sandbox.setup();
  const post = (body) => JSON.parse(sandbox.doPost({ postData: { contents: JSON.stringify(body) } }).text);
  const login = (password = PASSWORD) => post({ action: 'login', password });
  let session = login().session;
  const call = (action, payload = {}, useSession = session) => post({ session: useSession, action, ...payload });
  const rowsOf = (name) => {
    const sheet = sheets.get(name), last = sheet.getLastRow();
    return Array.from({ length: Math.max(0, last - 1) }, (_, i) => Array.from({ length: sheet.getLastColumn() }, (_, j) => sheet.cellAt(i + 2, j + 1)));
  };
  return { sandbox, password: PASSWORD, setPassword: (pw) => sandbox.setPasswordValue_(pw), login, get session() { return session; }, call, post, sheets, rowsOf, props, cache, clock, rawPost: (text) => sandbox.doPost({ postData: { contents: text } }).text };
}
