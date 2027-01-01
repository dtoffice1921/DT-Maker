// Giao diện DT Maker.
import { VERSION } from './version.js';
import { exams, sheets, uid, persist } from './store.js';
import { defaultSettings, validateSettings, maxScore, counts, score, fmt } from './scoring.js';
import { parseQrText, parseKeySheet, checkKeys, keyToString, keysToRows, normP3, padKey, keyDiff, normKeyP1, showKeyP1, normCode, parseQuickP1, parseQuickP2, parseQuickP3, quickText, keyHasAny } from './keys.js';
import { readXlsx, writeXlsx } from './xlsx.js';
import { readQr } from './qr.js';
import { SheetCamera, dropKept, hasKept } from './camera.js';
import { FORMS, formOf, DEFAULT_FORM, sameFamily, otherForm } from './phieu/index.js';
import { exportTestSet, exportMarked } from './bokiemtra.js';
import { sheetMarks, drawMarks, drawScore, MARK } from './marks.js';
import { Readers, extraReaders } from './luongdoc.js';
import { readFrame as readShot } from './dockhung.js';
import { readExamFiles, checkMap, showNodes, MAP_V } from './dethi.js';
import { nextName, sameName, copyExam } from './saochep.js';
import { samePaper, compareSheets } from './tobai.js';
import { byStudent, byQuestion, usedCodes, content, worstFirst, WEAK } from './phantich.js';

const $ = (sel, el = document) => el.querySelector(sel);
const root = $('#app');
const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
worker.addEventListener('error', (ev) => toast('Không nạp được bộ đọc phiếu: ' + (ev.message || 'trình duyệt quá cũ'), 6000));
const readers = new Readers(worker, () => new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }),
  extraReaders(navigator.hardwareConcurrency || 2, navigator.deviceMemory));
const ask = (msg, transfer) => readers.ask(msg, transfer);
const camMemo = {}; // camera của máy này có nhiễu không (xem js/dockhung.js)

function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) el.append(k.nodeType ? k : String(k));
  return el;
}

// append bỏ qua null/false (DOM append sẽ in chữ "null")
function put(el, ...kids) {
  for (const k of kids.flat()) if (k != null && k !== false) el.append(k);
  return el;
}

function toast(msg, ms = 2600) {
  const t = h('div', { class: 'toast' }, msg);
  document.body.append(t);
  setTimeout(() => t.remove(), ms);
}

let camera = null;
// keep: chỉ chuyển thẻ thì giữ camera thêm một lúc để quay lại không phải cho phép camera lần nữa.
function stopCamera(keep = false) { if (camera) { camera.stop(keep); camera = null; } }
// Đang mở bài vừa chụp để thầy soát và ghi điểm (chỉ khi tắt Tự động quét).
let reviewing = false;
function setReviewing(on) { reviewing = on; document.body.classList.toggle('noscroll', on); }

// ------------------------------------------------------------------ điều hướng

window.addEventListener('hashchange', route);
window.addEventListener('load', () => { persist(); route(); });
// Ứng dụng cài trên điện thoại: lưu sẵn để chạy khi mất mạng, và tự lên bản mới.
//
// Trên iPhone, ứng dụng ở màn hình chính thường chỉ được đưa từ nền lên chứ không mở lại,
// nên mã cũ cứ chạy mãi. Vì vậy mỗi lần mở hay quay lại ứng dụng, trang hỏi máy chủ số
// phiên bản mới nhất (version.json, không qua bộ nhớ đệm). Nếu khác bản đang chạy:
//  - đang không chấm dở (camera tắt, không ở trang xem phiếu): tự tải lại ngay;
//  - đang chấm dở: hiện thanh "Có bản mới", tự tải lại khi thầy rời màn hình chấm.
let pendingUpdate = false, lastCheck = 0;
const sess = { get: (k) => { try { return sessionStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { sessionStorage.setItem(k, v); } catch {} }, del: (k) => { try { sessionStorage.removeItem(k); } catch {} } };
const busy = () => !!camera || reviewing || location.hash.startsWith('#/sheet/');

async function latestVersion() {
  const r = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' });
  if (!r.ok) throw new Error('version.json ' + r.status);
  return String((await r.json()).version || '');
}

function reloadForUpdate(target) {
  // Chống tải lại liên tục khi máy chủ chưa kịp đưa đủ tệp mới: mỗi bản chỉ tự tải lại một lần.
  if (sess.get('dtm-reload-for') === target) return false;
  sess.set('dtm-reload-for', target);
  // Chờ bộ lưu ngoại tuyến (service worker) của bản mới cài xong rồi mới tải lại. Tải lại giữa chừng thì
  // trên iPhone bộ lưu cũ có thể bị tắt khi đang đưa tệp, làm trang mất tệp giao diện (css) như bản 29.
  toast('Đang cập nhật DT Maker…', 8000);
  waitNewWorker(8000).then(() => location.reload());
  return true;
}

// Chờ service worker mới (nếu đang cài) chuyển sang chạy, tối đa ms mili giây.
async function waitNewWorker(ms) {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    const sw = reg && (reg.installing || reg.waiting);
    if (!sw) return;
    await new Promise((res) => {
      const t = setTimeout(res, ms);
      const done = () => { if (sw.state === 'activated' || sw.state === 'redundant') { clearTimeout(t); res(); } };
      sw.addEventListener('statechange', done);
      done();
    });
  } catch {}
}

// Trang tải xong mà tệp giao diện (css/app.css) không vào được: tải lại tệp đó một lần, vẫn không được
// thì tải lại cả trang một lần. Nhận biết qua biến màu --pri khai báo đầu tệp css.
function cssOk() { return !!getComputedStyle(document.documentElement).getPropertyValue('--pri').trim(); }
function ensureCss() {
  if (cssOk()) { sess.del('dtm-css-reload'); return; }
  if (document.querySelector('link[data-css-fix]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.dataset.cssFix = '1';
  link.href = `css/app.css?r=${Date.now()}`;
  const after = () => {
    if (cssOk()) { sess.del('dtm-css-reload'); return; }
    if (sess.get('dtm-css-reload')) return;
    sess.set('dtm-css-reload', '1');
    location.reload();
  };
  link.addEventListener('load', () => setTimeout(after, 50));
  link.addEventListener('error', after);
  document.head.append(link);
}

async function checkUpdate(manual = false) {
  if (!manual && Date.now() - lastCheck < 20000) return;
  lastCheck = Date.now();
  if (!navigator.onLine) { if (manual) toast('Đang không có mạng, chưa kiểm tra được.'); return; }
  let v;
  try { v = await latestVersion(); } catch { if (manual) toast('Không kiểm tra được, thầy thử lại sau.'); return; }
  if (!v || v === VERSION) { if (manual) toast(`Đang dùng bản mới nhất (${VERSION}).`); return; }
  try { const reg = await navigator.serviceWorker?.getRegistration(); await reg?.update(); } catch {}
  if (manual) { sess.del('dtm-reload-for'); reloadForUpdate(v); return; }
  if (busy()) { pendingUpdate = v; showUpdate(); return; }
  if (!reloadForUpdate(v)) showUpdate();
}

// Tắt camera ngay khi rời app (về màn hình chính, khoá máy, đổi app) để đèn camera trên iPhone tắt liền
window.addEventListener('pagehide', () => { stopCamera(); dropKept(); });
let camOffByHide = false;
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { camOffByHide = !!camera || hasKept(); stopCamera(); dropKept(); }
  else if (camOffByHide) { camOffByHide = false; route(); }
});
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => checkUpdate());
}
if (location.protocol === 'https:') {
  window.addEventListener('load', () => setTimeout(() => checkUpdate(), 1500));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkUpdate(); });
  window.addEventListener('pageshow', (ev) => { if (ev.persisted) checkUpdate(); });
  window.addEventListener('focus', () => checkUpdate());
  window.addEventListener('online', () => checkUpdate());
  setInterval(() => checkUpdate(), 30 * 60 * 1000);
}
window.addEventListener('load', ensureCss);
// Vừa lên bản mới thì báo một dòng.
window.addEventListener('load', () => {
  if (sess.get('dtm-reload-for') === VERSION) {
    sess.del('dtm-reload-for');
    setTimeout(() => toast(`Đã cập nhật DT Maker lên bản ${VERSION}.`, 3500), 300);
  }
});

function showUpdate() {
  if (document.querySelector('.update')) return;
  document.body.append(h('div', { class: 'update' },
    h('span', {}, 'Có bản mới của DT Maker.'),
    h('button', { onclick: () => { sess.del('dtm-reload-for'); location.reload(); } }, 'Cập nhật'),
    h('button', { class: 'x', onclick: (ev) => ev.target.parentElement.remove() }, 'Để sau')));
}

// Dòng nhỏ báo đang không có mạng, để thầy biết vẫn chấm được.
function netBadge() {
  let b = document.querySelector('.offline');
  if (navigator.onLine) { if (b) b.remove(); return; }
  if (!b) document.body.append(h('div', { class: 'offline' }, 'Đang không có mạng. Vẫn chấm được, dữ liệu lưu trên máy.'));
}
window.addEventListener('online', netBadge);
window.addEventListener('offline', netBadge);
window.addEventListener('load', netBadge);

// Đang sửa đáp án mà chưa lưu: hỏi trước khi rời trang (bấm thẻ khác, nút quay lại).
let leaveGuard = null;
document.addEventListener('click', (ev) => {
  const a = ev.target.closest && ev.target.closest('a[href^="#"]');
  if (a && leaveGuard && !leaveGuard()) { ev.preventDefault(); ev.stopPropagation(); }
}, true);
window.addEventListener('beforeunload', (ev) => { if (leaveGuard && !leaveGuard(true)) { ev.preventDefault(); ev.returnValue = ''; } });

// Mỗi lần chuyển trang vẽ vào một khung mới, để hai lần chuyển nhanh liên tiếp không vẽ chồng lên nhau.
let routeSeq = 0;
async function route() {
  leaveGuard = null;
  setReviewing(false);
  stopCamera(true);
  if (pendingUpdate && !busy() && reloadForUpdate(pendingUpdate)) return;
  const [, page, id, tab] = (location.hash.slice(1) || '/').split('/');
  const view = document.createElement('div');
  const seq = ++routeSeq;
  // Trang một phiếu: dựng xong hết mới thay trang cũ, để khi sang em khác màn hình không trống rồi nhảy.
  if (page === 'sheet' && id) {
    const mount = () => { if (seq !== routeSeq) return false; root.replaceChildren(view); return true; };
    mount.peek = () => seq === routeSeq;
    return sheetPage(id, view, mount);
  }
  root.replaceChildren(view);
  if (page === 'exam' && id) return examPage(id, tab || 'cham', view);
  return homePage(view);
}

// ------------------------------------------------------------------ trang đầu

async function homePage(app) {
  const list = await exams.all();
  put(app, 
    h('header', { class: 'home-head' }, h('div', { class: 'logo' }, 'DTM'), h('div', {}, h('h1', {}, 'DT Maker'), h('p', { class: 'sub' }, 'Chấm trắc nghiệm bằng camera, phiếu TNMaker mã đề 4 số'))),
    h('button', { class: 'primary big', onclick: newExam }, '+ Tạo bài kiểm tra'),
    list.length ? h('ul', { class: 'cards' }, list.map((e) => h('li', {},
      h('a', { href: `#/exam/${e.id}` }, h('b', {}, e.name), h('span', {}, `${Object.keys(e.keys || {}).length} mã đề · ${e.count || 0} bài đã chấm`)),
      h('button', { class: 'copy', onclick: () => copyDialog(e) }, 'Sao chép'),
      h('button', { class: 'danger del', onclick: (ev) => deleteDialog(e, ev.currentTarget.closest('li')) }, 'Xoá'),
    ))) : h('p', { class: 'muted' }, 'Chưa có bài kiểm tra nào.'),
  );
}

async function newExam() {
  const e = { id: uid(), name: 'Bài kiểm tra ' + new Date().toLocaleDateString('vi-VN'), created: Date.now(), form: DEFAULT_FORM, settings: defaultSettings(), keys: {}, count: 0 };
  await exams.put(e);
  location.hash = `#/exam/${e.id}/caidat`;
}

// Sao chép cấu hình và đáp án sang một bài mới chưa có bài chấm, để chấm phòng thi khác.
async function copyDialog(e) {
  const names = (await exams.all()).map((x) => x.name);
  const err = h('div', { class: 'err' });
  const inp = h('input', { value: nextName(e.name, names), autocomplete: 'off', 'aria-label': 'Tên bản sao', onkeydown: (ev) => { if (ev.key === 'Enter') ok(); } });
  const close = () => dlg.remove();
  let going = false;
  const ok = async () => {
    const name = inp.value.normalize('NFC').trim();
    if (!name) { err.textContent = 'Thầy đặt tên cho bản sao.'; return; }
    if (names.some((n) => sameName(n) === sameName(name))) { err.textContent = 'Đã có bài tên này. Thầy đặt tên khác để khỏi chấm nhầm phòng.'; return; }
    if (going) return;
    going = true;
    try {
      const src = await exams.get(e.id);
      const c = copyExam(src, name, uid());
      await exams.put(c);
      dropKept(); // camera của phòng vừa chấm không tự mở lại ở phòng mới khi bài cuối còn nằm trong khung
      close();
      toast(`Đã tạo "${name}"`, 3000);
      location.hash = `#/exam/${c.id}/cham`;
    } catch (ex) { going = false; err.textContent = 'Không sao chép được: ' + (ex.message || ex); }
  };
  const dlg = h('div', { class: 'modal', onclick: (ev) => { if (ev.target === dlg) close(); } },
    h('div', { class: 'sheet-box', role: 'dialog', 'aria-modal': 'true' },
      h('b', {}, 'Sao chép bài kiểm tra'), inp, err,
      h('div', { class: 'muted small' }, `Giữ cấu hình và ${Object.keys(e.keys || {}).length} mã đề của "${e.name}". Bài đã chấm không đi theo.`),
      h('div', { class: 'kbtns2' }, h('button', { onclick: close }, 'Huỷ'), h('button', { class: 'primary', onclick: ok }, 'Sao chép'))));
  document.body.append(dlg);
}

// Xoá bài kiểm tra ngay ở trang đầu. Nút nằm sát Sao chép nên luôn hỏi lại, nêu rõ tên bài và số bài đã chấm sẽ mất.
async function deleteDialog(e, li) {
  const n = (await sheets.ids(e.id)).length;
  const close = () => dlg.remove();
  const ok = async (ev) => {
    const btn = ev.currentTarget; btn.disabled = true;
    try { await exams.del(e.id); } catch (ex) { btn.disabled = false; toast('Không xoá được: ' + (ex.message || ex), 4000); return; }
    close();
    toast(`Đã xoá "${e.name}"`);
    // Bỏ đúng dòng đó, danh sách không nhảy về đầu trang; hết bài thì vẽ lại trang đầu.
    const ul = li.parentElement;
    li.remove();
    if (ul && !ul.children.length) route();
  };
  const dlg = h('div', { class: 'modal', onclick: (ev) => { if (ev.target === dlg) close(); } },
    h('div', { class: 'sheet-box', role: 'dialog', 'aria-modal': 'true' },
      h('b', {}, `Xoá "${e.name}"?`),
      h('div', {}, n ? `Mất luôn ${n} bài đã chấm và đáp án của bài này. Không lấy lại được.` : 'Bài này chưa có bài chấm nào. Cấu hình và đáp án sẽ mất, không lấy lại được.'),
      h('div', { class: 'kbtns2' }, h('button', { onclick: close }, 'Huỷ'), h('button', { class: 'danger solid', onclick: ok }, 'Xoá'))));
  document.body.append(dlg);
}

// ------------------------------------------------------------------ trang bài kiểm tra

async function examPage(id, tab, app) {
  const e = await exams.get(id);
  if (!e) { location.hash = '#/'; return; }
  // Cách tính điểm đổi (bản 2026-12-14-24: câu Phần I "Tất cả" ai cũng có điểm): chấm lại một lần các bài đã chấm.
  if ((e.rule || 0) < 2) { e.rule = 2; await rescoreAll(e); await exams.put(e); }
  const tabs = [['caidat', 'Cấu hình'], ['dapan', 'Đáp án'], ['cham', 'Chấm'], ['ketqua', 'Kết quả'], ['phantich', 'Phân tích']];
  put(app, 
    h('header', { class: 'bar' }, h('a', { href: '#/', class: 'back' }, '‹'), h('h2', {}, e.name)),
    h('nav', { class: 'tabs' }, tabs.map(([k, t]) => h('a', { href: `#/exam/${id}/${k}`, class: k === tab ? 'on' : '' }, t))),
  );
  const body = h('section', { class: 'body' });
  put(app, body);
  if (tab === 'caidat') return settingsTab(e, body);
  if (tab === 'dapan') return keysTab(e, body);
  if (tab === 'ketqua') { sess.set('dtm-list-tab', 'ketqua'); return resultsTab(e, body); }
  if (tab === 'phantich') { sess.set('dtm-list-tab', 'phantich'); return analysisTab(e, body); }
  return gradeTab(e, body);
}

// ---------- Cấu hình

// Chọn loại phiếu học sinh làm bài. Mỗi loại có bộ đọc riêng. Khi đã có bài chấm thì chỉ đổi được giữa các mẫu cùng họ
// (ảnh đã lưu dùng lại được), và máy đọc lại mọi bài theo mẫu mới; các loại khác thì ảnh đã lưu theo khuôn cũ nên khoá.
function formField(e, body) {
  const graded = (e.count || 0) > 0, cur = formOf(e).id;
  const open = (f) => !graded || sameFamily(f.id, cur);
  const sel = h('select', { disabled: !FORMS.some((f) => f.id !== cur && open(f)), onchange: async (ev) => {
    const id = ev.target.value;
    if (graded && !confirm(`Đổi loại phiếu và đọc lại ${e.count} bài đã chấm? Chỗ thầy đã sửa tay vẫn giữ nguyên.`)) { ev.target.value = cur; return; }
    sel.disabled = true;
    await switchForm(e, id, (t) => { note.textContent = t; });
    if (!document.contains(body)) return;
    body.innerHTML = '';
    settingsTab(e, body);
  } }, FORMS.map((f) => h('option', { value: f.id, selected: f.id === cur, disabled: !open(f) }, f.name)));
  const note = h('span', { class: 'muted' }, !graded ? '' : sel.disabled ? 'Đã có bài chấm nên không đổi được.' : 'Đổi giữa hai mẫu TNMaker thì máy đọc lại các bài đã chấm, không phải chụp lại.');
  return h('label', { class: 'field' }, 'Loại phiếu học sinh làm bài', sel, note);
}

// Đổi loại phiếu của bài kiểm tra; đã có bài chấm thì đọc lại hết theo loại mới từ ảnh đã lưu.
async function switchForm(e, id, say = () => {}) {
  stopCamera(); dropKept(); // camera đang mở còn dò theo mẫu cũ
  e.form = id;
  await exams.put(e);
  const r = await rereadAll(e, (i, n) => say(`Đang đọc ${i + 1}/${n}…`));
  toast(r.done || r.failed ? `Đã đổi loại phiếu, đọc lại ${r.done} bài` + (r.failed ? `, ${r.failed} bài không đọc lại được` : '') : 'Đã đổi loại phiếu', 4000);
}

// Lời nhắc khi phiếu học sinh làm là mẫu khác cùng họ với mẫu đang chọn, kèm nút đổi.
function formTip(e, alt) {
  const btn = h('button', { class: 'primary wide', onclick: async () => {
    btn.disabled = true;
    await switchForm(e, alt.id, (t) => { btn.textContent = t; });
    route();
  } }, 'Đổi loại phiếu và đọc lại');
  return h('div', { class: 'warn' }, `Phiếu này là mẫu "${alt.name}", khác mẫu đang chọn nên máy đọc sai mã đề. Bấm nút dưới đây thì các bài đã chấm cũng được đọc lại, không phải chụp lại.`, btn);
}

function settingsTab(e, body) {
  const s = structuredClone(e.settings);
  const num = (val, set, step = 'any', min = 0, max) => h('input', { type: 'number', inputmode: 'decimal', value: val, step, min, max, oninput: (ev) => { set(parseFloat(ev.target.value.replace(',', '.'))); upd(); } });
  const sw = (on, set) => h('input', { type: 'checkbox', class: 'switch', checked: on, onchange: (ev) => { set(ev.target.checked); upd(); } });
  const maxEl = h('b');
  const errEl = h('div', { class: 'err' });
  const per1 = h('span', { class: 'muted' }), per3 = h('span', { class: 'muted' });
  function upd() {
    maxEl.textContent = fmt(maxScore(s));
    per1.textContent = s.p1.n ? `mỗi câu ${fmt(s.p1.total / s.p1.n)} điểm` : '';
    per3.textContent = s.p3.n ? `mỗi câu ${fmt(s.p3.total / s.p3.n)} điểm` : '';
    const errs = validateSettings(s, formOf(e).LIMITS);
    errEl.textContent = errs.join('. ');
  }
  put(body, 
    h('label', { class: 'field' }, 'Tên bài', h('input', { value: e.name, oninput: (ev) => { e.name = ev.target.value; } })),
    formField(e, body),
    h('div', { class: 'part' },
      h('div', { class: 'row' }, h('b', {}, 'Phần 1 (A, B, C, D)'), sw(s.p1.on, (v) => { s.p1.on = v; })),
      h('div', { class: 'grid2' },
        h('label', {}, `Số câu (tối đa ${formOf(e).LIMITS.p1})`, num(s.p1.n, (v) => { s.p1.n = Math.round(v); }, 1, 1, formOf(e).LIMITS.p1)),
        h('label', {}, 'Tổng điểm', num(s.p1.total, (v) => { s.p1.total = v; }, 0.25))),
      per1),
    h('div', { class: 'part' },
      h('div', { class: 'row' }, h('b', {}, 'Phần 2 (Đúng/Sai)'), sw(s.p2.on, (v) => { s.p2.on = v; })),
      h('label', {}, `Số câu (tối đa ${formOf(e).LIMITS.p2})`, num(s.p2.n, (v) => { s.p2.n = Math.round(v); }, 1, 1, formOf(e).LIMITS.p2)),
      h('div', { class: 'grid4' }, [0, 1, 2, 3].map((i) => h('label', {}, `Đúng ${i + 1} ý`, num(s.p2.pts[i], (v) => { s.p2.pts[i] = v; }, 0.05))))),
    h('div', { class: 'part' },
      h('div', { class: 'row' }, h('b', {}, 'Phần 3 (Trả lời ngắn)'), sw(s.p3.on, (v) => { s.p3.on = v; })),
      h('div', { class: 'grid2' },
        h('label', {}, `Số câu (tối đa ${formOf(e).LIMITS.p3})`, num(s.p3.n, (v) => { s.p3.n = Math.round(v); }, 1, 1, formOf(e).LIMITS.p3)),
        h('label', {}, 'Tổng điểm', num(s.p3.total, (v) => { s.p3.total = v; }, 0.25))),
      per3,
      h('label', { class: 'row' }, 'So đáp số theo giá trị số (2,5 = 2,50)', h('input', { type: 'checkbox', class: 'switch', checked: s.p3Compare === 'number', onchange: (ev) => { s.p3Compare = ev.target.checked ? 'number' : 'text'; } }))),
    h('p', {}, 'Điểm tối đa: ', maxEl),
    errEl,
    h('div', { class: 'actions two' },
      h('button', { class: 'primary', onclick: async () => {
        if (validateSettings(s, formOf(e).LIMITS).length) return toast('Cấu hình chưa hợp lệ');
        e.settings = s;
        await exams.put(e);
        await rescoreAll(e);
        toast('Đã lưu cấu hình');
      } }, 'Lưu'),
      h('button', { onclick: () => { Object.assign(s, defaultSettings()); body.innerHTML = ''; e.settings = s; settingsTab(e, body); } }, 'Về mặc định')),
    h('button', { class: 'danger wide', onclick: async () => {
        if (!confirm(`Xoá bài "${e.name}" và mọi bài đã chấm của nó? Không lấy lại được.`)) return;
        await exams.del(e.id); location.hash = '#/';
      } }, 'Xoá bài kiểm tra'),
    h('div', { class: 'version' },
      h('span', {}, `Phiên bản DT Maker: ${VERSION}`),
      h('button', { class: 'link', onclick: () => checkUpdate(true) }, 'Kiểm tra cập nhật')),
  );
  upd();
}

async function rescoreAll(e) {
  const list = await sheets.byExam(e.id);
  for (const x of list) { applyScore(x, e); await sheets.put(x); }
}

// ---------- Đáp án

function keysTab(e, body) {
  const fileIn = h('input', { type: 'file', accept: '.xlsx', hidden: true, onchange: async (ev) => {
    const f = ev.target.files[0]; if (!f) return;
    try {
      const shs = await readXlsx(await f.arrayBuffer());
      let keys = null, lastErr;
      for (const sh of shs) { try { keys = parseKeySheet(sh.rows); break; } catch (err) { lastErr = err; } }
      if (!keys) throw lastErr;
      await addKeys(e, keys, `tệp ${f.name}`);
    } catch (err) { toast(err.message || String(err), 4000); }
    ev.target.value = '';
  } });
  const imgIn = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: async (ev) => {
    for (const f of ev.target.files) {
      try {
        const bmp = await createImageBitmap(f);
        const txt = await readQr(bmp);
        if (!txt) { toast(`Không đọc được mã QR trong ${f.name}`, 4000); continue; }
        await addKeys(e, parseQrText(txt), 'mã QR');
      } catch (err) { toast(err.message || String(err), 4000); }
    }
    ev.target.value = '';
  } });
  const codes = Object.keys(e.keys || {}).sort();
  const warns = checkKeys(e.keys || {}, e.settings);
  const editor = keyEditor(e, codes);
  put(body, 
    h('div', { class: 'actions' },
      h('button', { class: 'primary', onclick: () => scanQr(e, body) }, 'Quét QR bằng camera'),
      h('button', { onclick: () => imgIn.click() }, 'Chọn ảnh QR'),
      h('button', { onclick: () => fileIn.click() }, 'Nhập tệp Excel'),
      h('button', { onclick: () => editor.addCode() }, 'Tự nhập mã đề'),
      fileIn, imgIn),
    h('div', { id: 'qrbox' }),
    h('h3', {}, `${codes.length} mã đề`),
    warns.length ? h('div', { class: 'warn' }, h('b', {}, 'Đáp án thiếu câu so với cấu hình:'), h('ul', {}, warns.slice(0, 8).map((w) => h('li', {}, w)))) : null,
    editor,
    codes.length ? h('div', { class: 'actions two' },
      h('button', { onclick: () => exportKeys(e) }, 'Xuất đáp án'),
      h('button', { class: 'danger', onclick: async () => {
        if (!confirm('Xoá toàn bộ đáp án của bài này?')) return;
        e.keys = {}; await exams.put(e); await rescoreAll(e); route();
      } }, 'Xoá đáp án')) : null,
  );
}

// Tải tệp Excel đáp án, cùng dạng tệp nhập vào nên nhập lại được ngay.
function exportKeys(e) {
  const blob = writeXlsx([{ name: 'Đáp án', rows: keysToRows(e.keys || {}, e.settings) }]);
  const a = h('a', { href: URL.createObjectURL(blob), download: `Đáp án - ${e.name.replace(/[\\/:*?"<>|]/g, '_')}.xlsx` });
  document.body.append(a); a.click(); a.remove();
  toast(`Đã xuất đáp án ${Object.keys(e.keys || {}).length} mã đề`);
}

async function addKeys(e, keys, from) {
  const n = Object.keys(keys).length;
  const dup = Object.keys(keys).filter((c) => e.keys[c] && keyToString(e.keys[c]) !== keyToString(keys[c]));
  if (dup.length && !confirm(`Mã đề ${dup.join(', ')} đã có đáp án khác. Thay bằng đáp án mới?`)) return;
  e.keys = { ...(e.keys || {}), ...keys };
  await exams.put(e);
  await rescoreAll(e);
  toast(`Đã thêm ${n} mã đề từ ${from}`);
  route();
}

// Xem lại, sửa và tự nhập đáp án từng mã đề. Sửa trên bản nháp; chỉ khi bấm "Lưu đáp án" mới thay đáp án
// và chấm lại các bài đã chấm của mã đề đó. Thầy cô cũng tự thêm mã đề mới, đổi mã, xoá mã ngay tại đây,
// không cần tệp Excel hay mã QR. Đáp án lưu cùng một dạng cho mọi loại phiếu.
function keyEditor(e, codesIn) {
  const s = e.settings;
  const sk = `dtm-keycode-${e.id}`;
  let codes = [...codesIn];
  let code = codes.includes(sess.get(sk)) ? sess.get(sk) : codes[0];
  let isNew = false; // mã đề vừa thêm, chưa lưu
  let base, draft;
  const load = () => { base = padKey(code ? (e.keys || {})[code] : null, s); draft = structuredClone(base); };
  load();
  const wrap = h('div', { class: 'keyview' });
  const bar = h('div', { class: 'keybar', hidden: true });
  const diff = () => keyDiff(base, draft);
  leaveGuard = (silent) => {
    const n = diff().length;
    if (!n) return true;
    return silent ? false : confirm(isNew ? `Mã đề mới ${code} chưa lưu. Bỏ mã đề này?` : `Mã đề ${code} có ${n} chỗ sửa chưa lưu. Bỏ các chỗ sửa đó?`);
  };
  // Trước khi rời mã đề đang xem: hỏi nếu còn chỗ sửa chưa lưu; mã mới chưa lưu thì bỏ khỏi danh sách.
  const leaveCode = () => {
    const n = diff().length;
    if (n && !confirm(isNew ? `Mã đề mới ${code} chưa lưu. Bỏ mã đề này?` : `Mã đề ${code} có ${n} chỗ sửa chưa lưu. Bỏ các chỗ sửa đó?`)) return false;
    if (isNew) { codes = codes.filter((c) => c !== code); isNew = false; code = codes[0]; load(); }
    return true;
  };
  const sheetsOf = async (cs) => (await sheets.byExam(e.id)).filter((x) => cs.includes(x.made));
  async function rescoreCodes(cs) {
    const list = await sheetsOf(cs);
    let changed = 0;
    for (const x of list) {
      const before = x.score ? x.score.total : null;
      applyScore(x, e);
      if ((x.score ? x.score.total : null) !== before) changed++;
      await sheets.put(x);
    }
    return { n: list.length, changed };
  }

  function refreshBar() {
    const d = diff(), n = d.length;
    bar.hidden = !n && !isNew;
    bar.replaceChildren(
      isNew && !n ? h('span', {}, 'Mã đề mới ', h('b', {}, code), ', chưa nhập đáp án')
        : h('span', {}, isNew ? `Mã đề mới ${code}: ` : 'Đã sửa ', h('b', {}, n), isNew ? ' ô, chưa lưu' : ' chỗ, chưa lưu'),
      h('div', { class: 'kbtns' },
        h('button', { onclick: () => {
          if (isNew) { codes = codes.filter((c) => c !== code); isNew = false; code = codes[0]; load(); render(); return; }
          draft = structuredClone(base); render();
        } }, isNew ? 'Bỏ mã này' : 'Huỷ thay đổi'),
        h('button', { class: 'primary', onclick: saveKey }, 'Lưu đáp án')));
    const set = new Set(d);
    wrap.querySelectorAll('[data-k]').forEach((el) => el.classList.toggle('chg', set.has(el.dataset.k)));
  }

  async function saveKey(ev) {
    if (!keyHasAny(draft)) return toast(`Chưa nhập đáp án nào cho mã đề ${code}`);
    const btn = ev.currentTarget; btn.disabled = true; btn.textContent = 'Đang lưu…';
    const n = diff().length, wasNew = isNew;
    e.keys = e.keys || {};
    e.keys[code] = structuredClone(draft);
    await exams.put(e);
    const r = await rescoreCodes([code]);
    base = structuredClone(draft); isNew = false;
    sess.set(sk, code);
    toast((wasNew ? `Đã lưu mã đề ${code}.` : `Đã lưu ${n} chỗ sửa ở mã đề ${code}.`) + (r.n ? ` Đã chấm lại ${r.n} bài, ${r.changed} bài đổi điểm.` : ''), 4500);
    leaveGuard = null;
    route();
  }

  // Hộp hỏi mã đề (thêm mã mới hoặc đổi mã).
  function codeDialog(title, value, note, onOk) {
    const err = h('div', { class: 'err' });
    const inp = h('input', { value, inputmode: 'numeric', pattern: '[0-9]*', maxlength: 4, autocomplete: 'off', class: 'code big-code', placeholder: 'Ví dụ 1201', 'aria-label': 'Mã đề',
      onkeydown: (ev) => { if (ev.key === 'Enter') ok(); } });
    const close = () => dlg.remove();
    const ok = async () => {
      const r = normCode(inp.value);
      if (r.err) { err.textContent = r.err; return; }
      const m = await onOk(r.code);
      if (m) { err.textContent = m; return; }
      close();
    };
    const dlg = h('div', { class: 'modal', onclick: (ev) => { if (ev.target === dlg) close(); } },
      h('div', { class: 'sheet-box', role: 'dialog', 'aria-modal': 'true' },
        h('b', {}, title), inp, err, h('div', { class: 'muted small' }, note),
        h('div', { class: 'kbtns2' }, h('button', { onclick: close }, 'Huỷ'), h('button', { class: 'primary', onclick: ok }, 'Đồng ý'))));
    document.body.append(dlg);
    setTimeout(() => inp.focus(), 50);
  }

  function addCode() {
    if (!leaveCode()) return;
    render();
    codeDialog('Thêm mã đề', '', 'Gõ mã đề 3 hoặc 4 chữ số, đúng như học sinh tô ở cột Mã đề trên phiếu. Sau đó chạm từng ô để nhập đáp án, hoặc bấm Gõ nhanh để gõ cả phần một lần.', async (c) => {
      if ((e.keys || {})[c]) { code = c; sess.set(sk, c); load(); render(); toast(`Mã đề ${c} đã có đáp án, đang mở để xem và sửa`); return null; }
      codes = [...codes, c].sort(); code = c; isNew = true; load(); render();
      wrap.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return null;
    });
  }

  function renameCode() {
    if (diff().length && !isNew) return toast('Lưu hoặc huỷ các chỗ sửa trước khi đổi mã đề', 3500);
    const old = code;
    codeDialog(`Đổi mã đề ${old}`, old, 'Chỉ đổi số mã đề, đáp án giữ nguyên. Các bài đã chấm có mã mới sẽ được chấm lại.', async (c) => {
      if (c === old) return null;
      if ((e.keys || {})[c]) return `Mã đề ${c} đã có. Xoá mã đó trước hoặc chọn số khác.`;
      if (isNew) { codes = [...codes.filter((x) => x !== old), c].sort(); code = c; render(); return null; }
      const nOld = (await sheetsOf([old])).length;
      if (nOld && !confirm(`${nOld} bài đã chấm đang có mã ${old} (máy đọc trên phiếu) sẽ chưa có đáp án sau khi đổi. Vẫn đổi?`)) return null;
      e.keys[c] = e.keys[old]; delete e.keys[old];
      await exams.put(e);
      const r = await rescoreCodes([old, c]);
      sess.set(sk, c);
      toast(`Đã đổi mã đề ${old} thành ${c}.` + (r.n ? ` Đã chấm lại ${r.n} bài.` : ''), 4500);
      leaveGuard = null;
      route();
      return null;
    });
  }

  async function deleteCode() {
    if (isNew) { if (leaveCode()) render(); return; }
    const n = (await sheetsOf([code])).length;
    if (!confirm(`Xoá mã đề ${code} và đáp án của nó?` + (n ? ` ${n} bài đã chấm của mã này sẽ chưa có điểm cho tới khi có lại đáp án.` : ''))) return;
    delete e.keys[code];
    await exams.put(e);
    await rescoreCodes([code]);
    toast(`Đã xoá mã đề ${code}`);
    leaveGuard = null;
    route();
  }

  // Gõ nhanh cả một phần: hiện sẵn đáp án đang có, sửa hay gõ lại rồi bấm Điền vào bảng.
  const QUICK = {
    p1: { title: 'Phần I', parse: parseQuickP1, empty: '', ph: 'BBDCADBACD…',
      help: 'Gõ liền các chữ A, B, C, D theo thứ tự câu (có dấu cách cũng được). Câu nhiều đáp án đúng ghi trong ngoặc, ví dụ [AB]; [ABCD] là Tất cả. Dấu - là câu để trống.' },
    p2: { title: 'Phần II', parse: parseQuickP2, empty: ['', '', '', ''], ph: 'DDSS TFTF ĐSĐS',
      help: 'Mỗi câu 4 chữ theo ý a, b, c, d. Đúng gõ D, T hoặc Đ; Sai gõ S hoặc F; chữ hoa hay thường đều được, gõ trộn cũng được (DDSS, TFTF, ĐSĐS). Các câu cách nhau bằng dấu cách. Bộ gõ Telex đổi DD thành Đ cũng không sao.' },
    p3: { title: 'Phần III', parse: parseQuickP3, empty: '', ph: '12 2,5 -3 0,75',
      help: 'Các đáp số cách nhau bằng dấu cách. Dấu chấm hay dấu phẩy thập phân đều được. Dấu - đứng riêng là câu để trống.' },
  };
  function quickFill(part) {
    const q = QUICK[part], max = draft[part].length;
    const err = h('div', { class: 'err' });
    const cnt = h('div', { class: 'muted small' });
    const ta = h('textarea', { rows: 3, class: 'quick', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', placeholder: q.ph });
    ta.value = quickText(draft, part);
    const check = () => {
      const r = q.parse(ta.value, max);
      err.textContent = r.err || (r.value.length > max ? `Thẻ Cấu hình đang đặt ${q.title} ${max} câu, dãy vừa gõ có ${r.value.length} câu.` : '');
      cnt.textContent = r.err ? '' : `Đọc được ${r.value.length}/${max} câu.`;
      return !r.err && r.value.length <= max ? r.value : null;
    };
    ta.addEventListener('input', check);
    const close = () => dlg.remove();
    const dlg = h('div', { class: 'modal', onclick: (ev) => { if (ev.target === dlg) close(); } },
      h('div', { class: 'sheet-box', role: 'dialog', 'aria-modal': 'true' },
        h('b', {}, `Mã ${code} · Gõ nhanh ${q.title}`),
        h('div', { class: 'muted small' }, q.help),
        ta, cnt, err,
        h('div', { class: 'kbtns2' },
          h('button', { onclick: close }, 'Đóng, không đổi'),
          h('button', { class: 'primary', onclick: () => {
            const v = check(); if (!v) return;
            draft[part] = Array.from({ length: max }, (_, i) => (i < v.length ? structuredClone(v[i]) : structuredClone(q.empty)));
            close(); render();
          } }, 'Điền vào bảng'))));
    check();
    document.body.append(dlg);
    setTimeout(() => ta.focus(), 50);
  }
  const quickBtn = (part) => h('button', { class: 'link', onclick: () => quickFill(part) }, 'Gõ nhanh cả phần');
  const partHead = (title, part) => h('div', { class: 'khead' }, h('h4', {}, title), quickBtn(part));

  // Phần I: chạm vào ô thì hiện hộp chọn A, B, C, D. Chọn được nhiều chữ cho câu đề sai.
  function p1Cell(i) {
    const v = draft.p1[i];
    return h('button', { class: 'kcell p1' + (v.length > 1 ? ' multi' : ''), 'data-k': `p1:${i}`, onclick: () => pickP1(i) },
      h('span', {}, `Câu ${i + 1}`), h('b', {}, v ? showKeyP1(v) : '—'));
  }
  function pickP1(i) {
    const sel = new Set(draft.p1[i]);
    let fresh = true; // lần chạm đầu thay đáp án cũ (câu một đáp án), các lần sau chọn thêm hoặc bỏ
    const btns = ['A', 'B', 'C', 'D'].map((l) => h('button', { onclick: () => {
      if (fresh && sel.size === 1) { sel.clear(); sel.add(l); } else if (sel.has(l)) sel.delete(l); else sel.add(l);
      fresh = false; paint();
    } }, l));
    const note = h('div', { class: 'muted small' });
    const paint = () => {
      btns.forEach((b) => b.classList.toggle('on', sel.has(b.textContent)));
      note.textContent = sel.size > 1 ? `Câu này có ${sel.size === 4 ? 'cả 4' : sel.size} đáp án đúng: học sinh tô một ô bất kì trong số đó đều được điểm.`
        : 'Chạm một chữ để đổi đáp án. Câu đề sai thì chạm thêm chữ khác (hoặc Tất cả) để có nhiều đáp án đúng.';
      if (sel.size === 4) note.textContent = 'Tất cả: em nào cũng được điểm câu này, kể cả bỏ trống hay tô nhiều ô.';
    };
    const close = () => dlg.remove();
    const dlg = h('div', { class: 'modal', onclick: (ev) => { if (ev.target === dlg) close(); } },
      h('div', { class: 'sheet-box', role: 'dialog', 'aria-modal': 'true' },
        h('b', {}, `Mã ${code} · Phần I câu ${i + 1}`),
        h('div', { class: 'muted' }, `Đáp án đang lưu: ${base.p1[i] ? showKeyP1(base.p1[i]) : 'chưa có'}`),
        h('div', { class: 'abcdpick' }, btns),
        note,
        h('div', { class: 'kbtns2' },
          h('button', { onclick: () => { ['A', 'B', 'C', 'D'].forEach((l) => sel.add(l)); fresh = false; paint(); } }, 'Tất cả (A, B, C, D)'),
          h('button', { class: 'primary', onclick: () => { draft.p1[i] = normKeyP1([...sel].join('')); close(); render(); } }, 'Xong')),
        h('button', { class: 'link', onclick: close }, 'Đóng, không đổi')));
    paint();
    document.body.append(dlg);
  }

  // Phần III: chạm vào ô để gõ.
  function inputCell(part, i) {
    const k = `${part}:${i}`;
    const inp = h('input', {
      value: draft[part][i] || '', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
      enterkeyhint: 'done', 'aria-label': `Phần III câu ${i + 1}`,
      placeholder: '—',
      onfocus: (ev) => { const t = ev.target; setTimeout(() => { try { t.setSelectionRange(0, t.value.length); } catch {} }, 0); },
      onkeydown: (ev) => { if (ev.key === 'Enter') ev.target.blur(); },
    });
    inp.addEventListener('change', () => {
      const r = normP3(inp.value);
      if (r.err) { toast(r.err, 4000); inp.value = draft.p3[i] || ''; return; }
      draft.p3[i] = r.value; inp.value = r.value; refreshBar();
    });
    return h('label', { class: `kcell ${part}`, 'data-k': k }, h('span', {}, `Câu ${i + 1}`), inp);
  }

  // Phần II: chạm vào ô thì hiện hộp chọn Đúng hoặc Sai.
  function tfCell(i, j) {
    const k = `p2:${i}:${j}`;
    const v = draft.p2[i][j];
    return h('td', { 'data-k': k }, h('button', { class: 'tfcell', onclick: () => pickTF(i, j) }, v === 'D' ? 'Đúng' : v === 'S' ? 'Sai' : '—'));
  }
  function pickTF(i, j) {
    const cur = draft.p2[i][j];
    const close = () => dlg.remove();
    const choose = (v) => { draft.p2[i][j] = v; close(); render(); };
    const dlg = h('div', { class: 'modal', onclick: (ev) => { if (ev.target === dlg) close(); } },
      h('div', { class: 'sheet-box', role: 'dialog', 'aria-modal': 'true' },
        h('b', {}, `Mã ${code} · Phần II câu ${i + 1}, ý ${'abcd'[j]}`),
        h('div', { class: 'muted' }, `Đáp án đang lưu: ${base.p2[i][j] === 'D' ? 'Đúng' : base.p2[i][j] === 'S' ? 'Sai' : 'chưa có'}`),
        h('div', { class: 'tfpick' },
          h('button', { class: cur === 'D' ? 'on' : '', onclick: () => choose('D') }, 'Đúng'),
          h('button', { class: cur === 'S' ? 'on' : '', onclick: () => choose('S') }, 'Sai')),
        h('button', { class: 'link', onclick: close }, 'Đóng')));
    document.body.append(dlg);
  }

  function render() {
    const addBtn = h('button', { onclick: addCode }, '+ Thêm mã đề');
    if (!code) {
      wrap.replaceChildren(
        h('h3', {}, 'Tự nhập mã đề và đáp án'),
        h('div', { class: 'actions' }, addBtn));
      bar.hidden = true;
      return;
    }
    const sel = h('select', { class: 'short', onchange: (ev) => {
      const to = ev.target.value;
      if (!leaveCode()) { ev.target.value = code; return; }
      code = to; sess.set(sk, code); load(); render();
    } }, codes.map((c) => h('option', { value: c, selected: c === code }, c === code && isNew ? `${c} (mới)` : c)));
    const parts = [];
    if (s.p1.on && draft.p1.length) parts.push(partHead('Phần I · A–D', 'p1'),
      h('div', { class: 'kgrid' }, draft.p1.map((_, i) => p1Cell(i))));
    if (s.p2.on && draft.p2.length) parts.push(partHead('Phần II · Đúng/Sai', 'p2'),
      h('table', { class: 'ktf' },
        h('thead', {}, h('tr', {}, ['Câu', 'a', 'b', 'c', 'd'].map((t) => h('th', {}, t)))),
        h('tbody', {}, draft.p2.map((_, i) => h('tr', {}, h('td', {}, i + 1), [0, 1, 2, 3].map((j) => tfCell(i, j)))))));
    if (s.p3.on && draft.p3.length) parts.push(partHead('Phần III · Trả lời ngắn', 'p3'),
      h('div', { class: 'kgrid' }, draft.p3.map((_, i) => inputCell('p3', i))));
    wrap.replaceChildren(
      h('h3', {}, 'Xem, sửa và tự nhập đáp án'),
      h('div', { class: 'codebar' },
        h('label', { class: 'row left' }, 'Mã đề', sel),
        h('div', { class: 'codebtns' },
          addBtn,
          h('button', { onclick: renameCode }, 'Đổi mã'),
          h('button', { class: 'danger', onclick: deleteCode }, 'Xoá mã'))),
      ...parts, bar);
    refreshBar();
  }
  render();
  wrap.addCode = addCode;
  return wrap;
}

async function scanQr(e, body) {
  const box = $('#qrbox', body);
  box.innerHTML = '';
  const video = h('video', { playsinline: true, muted: true, class: 'qrvideo' });
  const info = h('p', { class: 'muted' }, 'Hướng camera vào mã QR đáp án…');
  const stop = h('button', {}, 'Dừng quét');
  put(box, video, info, stop);
  let stream, alive = true;
  stop.onclick = () => { alive = false; };
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 } } });
  } catch { toast('Không mở được camera. Trang cần chạy qua https và được cho phép dùng camera.', 5000); box.innerHTML = ''; return; }
  video.srcObject = stream; await video.play();
  const seen = new Set();
  const cv = document.createElement('canvas');
  while (alive && document.body.contains(video)) {
    const txt = await readQr(video, cv);
    if (txt && !seen.has(txt)) {
      seen.add(txt);
      try {
        const keys = parseQrText(txt);
        e.keys = { ...(e.keys || {}), ...keys };
        await exams.put(e);
        info.textContent = `Đã đọc ${seen.size} mã QR, tổng ${Object.keys(e.keys).length} mã đề. Quét tiếp mã khác hoặc bấm Dừng.`;
        if (navigator.vibrate) navigator.vibrate(60);
      } catch (err) { info.textContent = err.message; }
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  stream.getTracks().forEach((t) => t.stop());
  await rescoreAll(e);
  route();
}

// ---------- Chấm

function gradeTab(e, body) {
  const nk = Object.keys(e.keys || {}).length;
  const hint = h('div', { class: 'hint' }, 'Bấm "Mở camera" để bắt đầu');
  const banner = h('div', { class: 'banner', hidden: true });
  const last = h('div', { class: 'last' });
  const tally = h('p', { class: 'muted tally' });
  const video = h('video', { playsinline: true, muted: true });
  const overlay = h('canvas', { class: 'overlay' });
  const redo = h('div', { class: 'redo', hidden: true });
  const tip = h('div');
  const stage = h('div', { class: 'stage' }, video, overlay, hint, redo, banner);
  const ui = { banner, last, tally, tip, n: 0, mode: 'camera' };
  const filesIn = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: async (ev) => {
    const fs = [...ev.target.files]; ev.target.value = '';
    let i = 0;
    ui.mode = 'file'; ui.dups = 0; ui.errs = 0; ui.single = fs.length === 1;
    for (const f of fs) {
      hint.textContent = `Đang đọc ảnh ${++i}/${fs.length}…`;
      try {
        const bmp = await createImageBitmap(f);
        const s = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
        const w = Math.round(bmp.width * s), hh = Math.round(bmp.height * s);
        const c = new OffscreenCanvas(w, hh); const g = c.getContext('2d'); g.drawImage(bmp, 0, 0, w, hh);
        const d = g.getImageData(0, 0, w, hh).data;
        const gray = new Uint8Array(w * hh);
        for (let p = 0, q = 0; q < gray.length; p += 4, q++) gray[q] = (d[p] * 77 + d[p + 1] * 150 + d[p + 2] * 29) >> 8;
        await handleFrame(e, { w, h: hh, data: gray, final: true }, ui, f.name);
      } catch (err) { ui.errs++; toast(`${f.name}: ${err.message || err}`, 4000); }
    }
    const extra = [ui.dups ? `${ui.dups} ảnh trùng phiếu đã chấm nên bỏ qua` : '', ui.errs ? `${ui.errs} ảnh không đọc được` : ''].filter(Boolean).join(', ');
    hint.textContent = `Xong ${fs.length} ảnh` + (extra ? `: ${extra}` : '');
    ui.mode = 'camera';
  } });
  const openCam = async () => {
    readers.warm();
    camera = new SheetCamera(video, overlay, ask, {
      form: formOf(e).id,
      auto: !e.manual,
      onHint: (t) => { hint.textContent = t; },
      // Có lỗi giữa chừng thì báo ra và chụp tiếp được, không để màn hình đứng ở "Đang đọc phiếu…".
      onCapture: (frame) => handleFrame(e, frame, ui).catch((err) => {
        sound.play('err');
        showBanner(ui, 'err', 'Lỗi khi chấm phiếu', [String(err && err.message || err)], [], 5000);
        return 'error';
      }),
    });
    camera.hold = reviewing;
    if (e.manual && ui.once) camera.waitNext();
    try { await camera.start(); camBtn.textContent = 'Tắt camera'; paintMode(); } catch { camera = null; toast('Không mở được camera. Trang cần chạy qua https và được cho phép dùng camera.', 5000); }
  };
  const camBtn = h('button', { class: 'primary', onclick: async () => {
    if (camera) { stopCamera(); dropKept(); camBtn.textContent = 'Mở camera'; hint.textContent = 'Đã tắt camera'; paintMode(); return; }
    sound.unlock();
    await openCam();
  } }, 'Mở camera');
  // Mở lại bài vừa chấm: thôi chờ bài kế tiếp; lỡ máy đang chụp dở một bài thì để bài đó hiện ra.
  const openLast = async () => {
    if (ui.shot) return;
    if (camera) { camera.once = false; await camera.idle(); }
    if (!reviewing) ui.review(ui.lastId);
  };
  const snapBtn = h('button', { onclick: async () => {
    sound.unlock();
    if (!camera) { toast('Thầy bấm "Mở camera" trước'); return; }
    if (!e.manual) { camera.snap(); return; }
    // Tắt tự động quét: mỗi lần bấm đúng một bài, bấm hai lần liền không thành hai bài.
    if (ui.shot || reviewing) return;
    if (!video.videoWidth) { toast('Camera đang mở, thầy chờ một chút'); return; }
    ui.shot = true; paintMode();
    clearTimeout(ui.bannerTimer); banner.hidden = true;
    const cam = camera, wait = cam.once;
    cam.once = false; // đang chờ bài kế tiếp mà thầy tự bấm chụp: chụp ngay tờ trong khung
    try {
      await cam.idle();
      if (reviewing || camera !== cam) return;
      if (await cam.snap() === 'error' && wait) cam.waitNext();
    } finally { ui.shot = false; paintMode(); }
  } }, 'Chụp ngay');
  const autoSw = h('input', { type: 'checkbox', class: 'switch', checked: !e.manual, onchange: async (ev) => {
    e.manual = !ev.target.checked;
    e.pending = null; ui.retake = null; setNext(null);
    if (camera) camera.setAuto(!e.manual);
    ui.last.replaceChildren();
    paintMode();
    await exams.put(e);
  } });
  // Đang chờ tự chụp bài kế tiếp (sau khi bấm "Chụp bài tiếp theo"). Nhớ qua lần khoá máy hay chuyển thẻ,
  // cùng với bài vừa chấm để không chụp lại đúng tờ đó.
  const nk1 = `dtm-next-${e.id}`;
  function setNext(id) { ui.once = !!id; if (id) sess.set(nk1, id); else sess.del(nk1); }
  if (e.manual && !e.pending && sess.get(nk1)) { ui.once = true; ui.lastId = sess.get(nk1); }
  function paintMode() {
    const m = !!e.manual;
    camBtn.className = m && camera ? '' : 'primary';
    snapBtn.className = m && camera ? 'primary' : '';
    snapBtn.disabled = !!ui.shot;
    snapBtn.textContent = ui.shot ? 'Đang chấm…' : 'Chụp ngay';
    if (m) tally.textContent = e.count ? `Đã chấm ${e.count} bài.` : '';
    else tally.textContent = ui.n ? `Lượt này đã chấm ${ui.n} phiếu.` : '';
    redo.hidden = !ui.retake;
    if (ui.retake) redo.replaceChildren(h('span', {}, `Đang chụp lại bài số ${ui.retake.no}`), h('button', { onclick: () => { const { id } = ui.retake; ui.retake = null; paintMode(); ui.review(id); } }, 'Thôi'));
  }

  // Mở bài vừa chụp trên cả màn hình: soát, sửa, ghi điểm, rồi mới chụp bài tiếp theo. Camera vẫn giữ mở ở dưới
  // để iPhone không hỏi quyền lại. e.pending nhớ bài đang soát, nên khoá máy hay thoát ra mở lại vẫn thấy bài đó.
  ui.review = async (id, fromFile = false, shot = null) => {
    setNext(null);
    if (!document.contains(body) || reviewing) return; // thầy đã sang thẻ khác: e.pending còn đó, quay lại sẽ mở
    if (camera) camera.rest(!fromFile);
    setReviewing(true);
    const box = h('div', { class: 'soat' });
    const rv = { e, fromFile, shot, alt: ui.alt };
    const shut = async (reopen) => {
      if (rv.dispose) rv.dispose();
      box.remove();
      setReviewing(false);
      paintMode();
      if (!ui.retake) ui.last.replaceChildren(...(ui.lastId ? [h('button', { class: 'link', onclick: openLast }, 'Mở lại bài vừa chấm')] : []));
      if (camera && camera.alive()) { camera.seen = null; if (ui.once) camera.waitNext(); else camera.once = false; camera.hold = false; } else if (reopen || camera) { stopCamera(); await openCam(); }
    };
    rv.next = async () => { ui.lastId = id; e.pending = null; if (!fromFile) setNext(id); await exams.put(e); await shut(!fromFile); };
    rv.back = async () => { ui.lastId = id; e.pending = null; await exams.put(e); await shut(false); };
    rv.retake = async (no) => { ui.retake = { id, no }; await shut(true); };
    rv.gone = async () => { ui.lastId = null; e.pending = null; await exams.put(e); await shut(false); };
    if (e.pending !== id) { e.pending = id; await exams.put(e); }
    await sheetPage(id, box, () => { if (!document.contains(body)) return false; body.append(box); return true; }, rv);
  };
  // Vừa chuyển thẻ khi camera đang mở: mở lại luôn bằng camera đang giữ, không hỏi quyền.
  if (hasKept()) setTimeout(openCam);
  // Nạp sẵn bản tóm tắt các bài đã chấm, để lần chụp đầu tiên không phải chờ.
  setTimeout(() => { if (document.contains(body)) sheets.heads(e.id).catch(() => {}); }, 400);
  put(body,
    nk ? null : h('div', { class: 'warn' }, 'Chưa có đáp án. Vẫn chấm được, nhưng điểm sẽ tính khi thầy nhập đáp án ở thẻ Đáp án.'),
    stage,
    tip,
    h('div', { class: 'actions two grade' }, camBtn, snapBtn,
      h('button', { onclick: () => filesIn.click() }, 'Chọn ảnh có sẵn'),
      h('label', { class: 'autosw' }, h('span', {}, 'Tự động quét'), autoSw), filesIn),
    tally,
    last,
  );
  paintMode();
  // Lần trước chưa soát xong một bài (khoá máy, thoát ra giữa chừng): mở lại đúng bài đó.
  if (e.manual && e.pending) {
    sheets.get(e.pending).then((x) => {
      if (!document.contains(body) || reviewing) return;
      if (x && x.examId === e.id) ui.review(x.id); else { e.pending = null; exams.put(e); }
    });
  }
}

// Âm báo: tiếng cao khi chấm xong, tiếng trầm khi lỗi. Trình duyệt chỉ cho phát sau khi thầy bấm một nút.
const sound = {
  ctx: null,
  unlock() {
    try { if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)(); this.ctx.resume(); } catch { this.ctx = null; }
  },
  play(kind) {
    const pat = { ok: [[880, 0, 0.12], [1320, 0.14, 0.16]], warn: [[880, 0, 0.12], [660, 0.16, 0.2]], err: [[220, 0, 0.35]] }[kind];
    if (navigator.vibrate) navigator.vibrate(kind === 'err' ? [200, 80, 200] : kind === 'warn' ? [80, 60, 80] : 80);
    const c = this.ctx; if (!c) return;
    for (const [f, t, d] of pat) {
      const o = c.createOscillator(), g = c.createGain();
      o.frequency.value = f; o.type = 'sine';
      g.gain.setValueAtTime(0.25, c.currentTime + t); g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + t + d);
      o.connect(g).connect(c.destination); o.start(c.currentTime + t); o.stop(c.currentTime + t + d + 0.02);
    }
  },
};

// Hiện kết quả to trên khung camera, đủ lâu để thầy đọc. Bấm vào để tắt sớm.
function showBanner(ui, kind, title, lines, buttons = [], ms = 3000) {
  const b = ui.banner;
  clearTimeout(ui.bannerTimer);
  b.className = `banner ${kind}`;
  b.replaceChildren(
    h('div', { class: 'bIcon' }, kind === 'ok' ? '✓' : kind === 'err' ? '✕' : '!'),
    h('div', { class: 'bTitle' }, title),
    ...lines.map((l) => h('div', { class: 'bLine' }, l)),
    ...(buttons.length ? [h('div', { class: 'actions' }, buttons)] : []),
  ); // replaceChildren in chữ "null" nếu đưa null vào, nên chỉ thêm khi có nút
  b.hidden = false;
  b.onclick = (ev) => { if (ev.target === b || !ev.target.closest('button')) hide(); };
  const hide = () => { b.hidden = true; if (camera) camera.pause(400); };
  if (camera) camera.pause(ms);
  ui.bannerTimer = setTimeout(() => { b.hidden = true; }, ms);
  return hide;
}

const TIPS = {
  corners: 'Đặt phiếu trên mặt bàn, chụp thẳng từ trên xuống, thấy đủ 4 ô vuông đen ở góc, không để ngón tay hay bóng điện thoại che góc.',
  markers: 'Vuốt phẳng phiếu, chụp thẳng và đủ sáng, không để bóng che phiếu.',
};

// Đọc một khung hình (cách đọc, chụp thêm và gộp khung: js/dockhung.js).
function readFrame(e, frame, isOld = null) {
  return readShot(readers, frame, {
    form: formOf(e).id, n: counts(e.settings), isOld, memo: camMemo,
    open: (r) => activeFlags(r, e.settings).length,
    p3Right: (m) => { const key = (e.keys || {})[m.made]; return key ? score(m.answers, key, e.settings).detail.p3 : []; },
  });
}

async function handleFrame(e, frame, ui, label) {
  // Tự chụp bài kế tiếp: tờ vừa chấm còn nằm trong khung thì bỏ qua, chờ tờ khác.
  const n = counts(e.settings), strict = !!(frame.next && frame.next.strict);
  const last = frame.next && ui.lastId ? (await sheets.heads(e.id).catch(() => [])).find((o) => o.id === ui.lastId) : null;
  const was = last && { made: last.readMade, sbd: last.readSbd, answers: last.read, flags: last.flags };
  const isOld = was && ((r) => samePaper(was, r, n, strict));
  const t0 = Date.now();
  const r = await readFrame(e, frame, isOld);
  const t1 = Date.now();
  if (frame.next && (!camera || !camera.once || reviewing)) return 'same'; // thầy vừa bấm việc khác: bỏ lần tự chụp này
  if (isOld && r.ok) {
    if (isOld(r)) { ui.maybe = null; return 'same'; }
    // Chỉ thiếu hay thừa vết tô, không có câu nào đọc rõ ra đáp án khác: có thể tay đang che lên tờ cũ.
    // Đọc hai lần liền ra như nhau mới coi là tờ khác.
    if (!compareSheets(was, r, n).clash && !(ui.maybe && samePaper(ui.maybe, r, n))) { ui.maybe = r; return 'again'; }
  }
  if (!r.ok && strict) return 'same'; // tay thầy che lên tờ vừa chấm: không báo lỗi
  ui.maybe = null;
  if (!r.ok) {
    if (!frame.final) return 'retry';
    if (ui.mode === 'file') { ui.errs = (ui.errs || 0) + 1; toast(`${label}: ${r.error}. ${TIPS[r.code] || ''}`, 5000); return 'error'; }
    sound.play('err');
    showBanner(ui, 'err', 'Chưa đọc được phiếu', [r.error + '.', TIPS[r.code] || 'Thầy chụp lại phiếu này.'], [], 5000);
    return 'error';
  }
  // Mã đề đọc không ra: xem có phải phiếu thuộc mẫu khác cùng họ với mẫu đang chọn không.
  ui.alt = /[-*]/.test(r.made) ? otherForm(formOf(e).id, r.rect) : null;
  if (ui.alt) ui.tip.replaceChildren(formTip(e, ui.alt));
  const pic = grayCanvas(r.rect);
  const img = await pic.convertToBlob({ type: 'image/jpeg', quality: 0.75 });
  const x = {
    id: uid(), examId: e.id, time: Date.now(), label: label || '',
    sbd: r.sbd, made: r.made, answers: r.answers, read: structuredClone(r.answers), readMade: r.made, readSbd: r.sbd,
    p3cols: r.p3cols,
    flags: r.flags, regions: r.regions, sharp: r.sharp, img, reviewed: false,
    cam: frame.cam || '', shots: r.shots || 1, // cỡ khung hình camera và số khung đã gộp, để dò lỗi theo từng máy
    ms: { doc: t1 - t0, nen: Date.now() - t1, luong: readers.lanes }, // thời gian đọc phiếu, nén ảnh (mili giây) và số luồng đọc
  };
  applyScore(x, e);
  if (e.manual && (ui.mode !== 'file' || ui.single)) return saveOne(e, x, ui, { x, bmp: pic, rect: r.rect });

  // Cùng SBD và cùng mã đề đã có trong bài này: không lưu thêm, hỏi thầy.
  let known = !/[-*]/.test(x.sbd) ? (await sheets.heads(e.id)).find((o) => o.sbd === x.sbd && o.made === x.made) : null;
  // Học sinh không tô SBD: phiếu vừa chấm xong mà mọi câu trả lời và mã đề y hệt thì là chụp lại cùng phiếu.
  if (!known && ui.lastSaved && Date.now() - ui.lastSaved.time < 180000 && ui.lastSaved.made === x.made
    && JSON.stringify(ui.lastSaved.read) === JSON.stringify(x.read)) known = await sheets.get(ui.lastSaved.id).catch(() => null);
  if (known) {
    if (ui.mode === 'file') { ui.dups = (ui.dups || 0) + 1; return 'dup'; }
    sound.play('warn');
    const hide = showBanner(ui, 'dup', 'Phiếu này đã chấm rồi', [
      `${/[-*]/.test(x.sbd) ? 'Phiếu vừa chấm' : 'SBD ' + x.sbd}, mã đề ${x.made}: ${known.score ? fmt(known.score.total) + ' điểm' : 'chưa có điểm'}.`,
      'Lần chụp này chưa lưu.',
    ], [
      h('button', { onclick: () => hide() }, 'Bỏ qua'),
      h('button', { class: 'primary', onclick: async () => {
        x.id = known.id; x.time = known.time; await sheets.put(x);
        hide(); toast(`Đã lưu đè phiếu${/[-*]/.test(x.sbd) ? "" : " SBD " + x.sbd}`); showLast(x, ui.last);
      } }, 'Lưu đè lần này'),
    ], 6000);
    return 'dup';
  }

  await sheets.put(x);
  ui.lastSaved = { id: x.id, time: Date.now(), made: x.made, read: x.read };
  e.count = (e.count || 0) + 1; await exams.put(e);
  ui.n++;
  if (ui.tally) ui.tally.textContent = `Lượt này đã chấm ${ui.n} phiếu.`;
  showLast(x, ui.last);
  if (ui.mode !== 'file') {
    const kind = x.status === 'ok' ? 'ok' : 'warn';
    sound.play(kind);
    if (ui.alt) showBanner(ui, 'warn', 'Khác mẫu phiếu đang chọn', ['Phiếu đã lưu. Thầy bấm nút đổi loại phiếu ở dưới khung camera.'], [], 3000);
    else showBanner(ui, kind, x.score ? `${fmt(x.score.total)} điểm` : 'Đã lưu phiếu', [
      `SBD ${x.sbd} · mã đề ${x.made}`,
      x.status === 'ok' ? 'Đã chấm xong. Đặt phiếu tiếp theo vào.' : statusText(x) + '. Xem ở thẻ Kết quả.',
    ], [], 3000);
  }
  return 'ok';
}

// Tắt tự động quét: lưu bài vừa chụp rồi mở ngay bài đó. Bài thi cắt phách thường không có SBD, và hai em có thể tô
// trùng SBD, nên khi nghi trùng thì để thầy quyết, không tự bỏ qua và không ghi đè bài khác.
// shot: bài vừa đọc còn trong bộ nhớ, để mở ra ngay không phải nạp lại từ kho.
async function saveOne(e, x, ui, shot) {
  const list = await sheets.heads(e.id);
  const old = ui.retake ? list.find((o) => o.id === ui.retake.id) : null;
  const read = JSON.stringify(x.read);
  const k = list.findIndex((o) => o !== old && o.readMade === x.made
    && ((!/[-*]/.test(x.sbd) && (o.sbd === x.sbd || o.readSbd === x.sbd)) || JSON.stringify(o.read) === read));
  if (k >= 0) {
    if (camera) camera.hold = true;
    sound.play('warn');
    const pick = await askSame(ui, list[k], k + 1, x, old ? ui.retake.no : list.length + 1);
    if (pick === 'open') { ui.retake = null; await ui.review(list[k].id, ui.mode === 'file'); return 'dup'; }
  }
  if (old) { x.id = old.id; x.time = old.time; }
  await sheets.put(x);
  ui.retake = null;
  if (!old) { e.count = (e.count || 0) + 1; ui.n++; }
  e.pending = x.id;
  await exams.put(e);
  if (k < 0) sound.play(x.status === 'ok' ? 'ok' : 'warn');
  await ui.review(x.id, ui.mode === 'file', { ...shot, idx: old ? list.indexOf(old) : list.length });
  if (camera) readers.train({ type: 'process', form: formOf(e).id, w: shot.rect.w, h: shot.rect.h, data: shot.rect.data });
  return 'ok';
}

function askSame(ui, known, no, x, newNo) {
  return new Promise((res) => {
    const pts = (y) => (y.score ? `${fmt(y.score.total)} điểm` : 'chưa có điểm');
    const why = JSON.stringify(known.read) === JSON.stringify(x.read) ? `Các câu tô giống hệt bài số ${no}` : `Cùng số báo danh ${x.sbd} với bài số ${no}`;
    const done = (v) => { dlg.remove(); res(v); };
    const dlg = h('div', { class: 'modal' },
      h('div', { class: 'sheet-box', role: 'dialog', 'aria-modal': 'true' },
        h('b', {}, 'Bài này có thể đã chấm rồi'),
        h('div', {}, `${why}, cùng mã đề ${x.made}. Bài số ${no}: ${pts(known)}. Lần chụp này: ${pts(x)}.`),
        h('div', { class: 'kbtns2' },
          h('button', { onclick: () => done('open') }, `Mở bài số ${no}`),
          h('button', { class: 'primary', onclick: () => done('new') }, `Là bài khác, lưu bài số ${newNo}`))));
    ui.banner.parentElement.parentElement.append(dlg);
  });
}

// Ảnh phiếu đã nắn (xám) thành canvas: nén để lưu, và vẽ thẳng lên màn hình soát.
function grayCanvas({ w, h: hh, data }) {
  const c = new OffscreenCanvas(w, hh);
  const g = c.getContext('2d', { willReadFrequently: true });
  const id = g.createImageData(w, hh);
  for (let i = 0, j = 0; i < data.length; i++, j += 4) { id.data[j] = id.data[j + 1] = id.data[j + 2] = data[i]; id.data[j + 3] = 255; }
  g.putImageData(id, 0, 0);
  return c;
}

// Tính điểm và trạng thái của một phiếu.
function applyScore(x, e) {
  const key = (e.keys || {})[x.made];
  x.score = key ? score(x.answers, key, e.settings) : null;
  const open = x.reviewed ? [] : activeFlags(x, e.settings);
  if (!key) x.status = 'nokey';
  else if (open.length) x.status = 'review';
  else x.status = 'ok';
  x.nOpen = open.length;
}

// Vị trí các ô trên ảnh phiếu đã lưu. Đo lại các dấu phụ trên ảnh để vòng khoanh khớp ô cả khi giấy cong.
// rect: ảnh xám còn trong bộ nhớ (bài vừa chụp) thì đo thẳng trên đó.
function sheetPositions(e, bmp, n, rect = null) {
  let corr = null;
  try {
    if (rect) return formOf(e).bubbleCenters(rect.w, rect.h, n, formOf(e).sheetCorrection(rect));
    const c = new OffscreenCanvas(bmp.width, bmp.height), g = c.getContext('2d');
    g.drawImage(bmp, 0, 0);
    const d = g.getImageData(0, 0, bmp.width, bmp.height).data, gray = new Uint8Array(bmp.width * bmp.height);
    for (let i = 0, j = 0; j < gray.length; i += 4, j++) gray[j] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
    corr = formOf(e).sheetCorrection({ w: bmp.width, h: bmp.height, data: gray });
  } catch {}
  return formOf(e).bubbleCenters(bmp.width, bmp.height, n, corr);
}

// Vẽ ảnh phiếu, vòng khoanh đúng/sai và điểm lên ctx (dùng cho Ảnh cả phiếu và Xuất bài đã chấm).
function paintSheet(ctx, e, x, bmp, pos, showMarks = true) {
  const key = e.keys[x.made];
  ctx.drawImage(bmp, 0, 0);
  if (showMarks && key) drawMarks(ctx, sheetMarks(x, key, e.settings, pos), pos.r);
  if (showMarks && x.score) drawScore(ctx, fmt(x.score.total), formOf(e).scoreRegion(bmp.width, bmp.height));
}

// Ảnh JPEG cả phiếu đã khoanh, để xuất ra tệp PDF.
async function markedJpeg(e, x) {
  const bmp = await createImageBitmap(x.img);
  try {
    const c = new OffscreenCanvas(bmp.width, bmp.height);
    paintSheet(c.getContext('2d'), e, x, bmp, sheetPositions(e, bmp, counts(e.settings)));
    return await c.convertToBlob({ type: 'image/jpeg', quality: 0.85 });
  } finally { bmp.close && bmp.close(); }
}

// Chỉ tính các chỗ cần xem thuộc những câu đang dùng trong Cấu hình.
function activeFlags(x, s) {
  const n = counts(s);
  return x.flags.filter((f) => f.q == null || (n[f.part] != null && f.q < n[f.part]));
}

function statusText(x) {
  if (x.status === 'nokey') return /[-*]/.test(x.made) ? 'Mã đề chưa đọc được' : `Mã đề ${x.made} không có trong đáp án`;
  if (x.status === 'review') return `Cần xem lại ${x.nOpen} chỗ`;
  return 'Đã chấm';
}

function showLast(x, box) {
  box.innerHTML = '';
  put(box, h('a', { href: `#/sheet/${x.id}`, class: `result ${x.status}` },
    h('div', {}, h('span', {}, 'SBD ', h('b', {}, x.sbd)), h('span', {}, 'Mã đề ', h('b', {}, x.made))),
    h('div', { class: 'score' }, x.score ? fmt(x.score.total) : '?'),
    h('div', { class: 'st' }, statusText(x), x.status === 'ok' ? '' : ' · bấm để xem'),
  ));
}

// ---------- Kết quả

async function resultsTab(e, body) {
  const list = await sheets.byExam(e.id);
  const nReview = list.filter((x) => x.status !== 'ok').length;
  // Cùng SBD xuất hiện nhiều lần (chụp trùng hoặc tô nhầm SBD)
  const seen = {};
  list.forEach((x) => { if (!/[-*]/.test(x.sbd)) seen[x.sbd] = (seen[x.sbd] || 0) + 1; });
  const dup = (x) => seen[x.sbd] > 1;
  const tip = h('div');
  put(body, 
    h('div', {}, `${list.length} bài`, nReview ? h('b', { class: 'warnText' }, ` · ${nReview} bài cần xem lại`) : ''),
    tip,
    list.length ? h('div', { class: 'actions two' },
      h('button', { onclick: async (ev) => {
        const btn = ev.currentTarget; btn.disabled = true;
        // Đọc lại bằng cách nhận diện mới nhất: nếu máy chủ đã có bản mới thì lên bản đó trước.
        if (navigator.onLine && location.protocol === 'https:') {
          btn.textContent = 'Đang kiểm tra bản mới…';
          let v = '';
          try { v = await latestVersion(); } catch {}
          if (v && v !== VERSION) {
            try { const reg = await navigator.serviceWorker?.getRegistration(); await reg?.update(); } catch {}
            toast(`Đang lên bản ${v}. Mở lại xong thầy bấm Đọc lại phiếu lần nữa.`, 4000);
            sess.del('dtm-reload-for'); setTimeout(() => reloadForUpdate(v), 800); return;
          }
        }
        const r = await rereadAll(e, (i, n) => { btn.textContent = `Đang đọc ${i + 1}/${n}…`; });
        toast(`Đã đọc lại ${r.done} phiếu, ${r.changed} phiếu có thay đổi` + (r.failed ? `, ${r.failed} phiếu không đọc lại được` : ''), 4000);
        body.innerHTML = ''; resultsTab(e, body);
      } }, 'Đọc lại phiếu'),
      h('button', { onclick: async (ev) => {
        const btn = ev.currentTarget; btn.disabled = true; btn.textContent = 'Đang tạo tệp…';
        try {
          const r = await exportTestSet(e, list);
          toast(`Đã tạo tệp PDF ${r.pages} phiếu` + (r.missing ? `, ${r.missing} phiếu mất ảnh nên không có trong tệp` : ''), 4000);
        } catch (err) { toast('Không tạo được tệp: ' + (err.message || err), 5000); }
        btn.disabled = false; btn.textContent = 'Xuất bộ kiểm tra';
      } }, 'Xuất bộ kiểm tra')) : null,
    list.length ? h('div', { class: 'actions two' },
      h('button', { onclick: async (ev) => {
        const btn = ev.currentTarget; btn.disabled = true;
        try {
          let k = 0;
          const r = await exportMarked(e, list, (x) => { btn.textContent = `Đang vẽ ${++k}/${list.length}…`; return markedJpeg(e, x); });
          toast(`Đã tạo tệp PDF ${r.pages} bài đã chấm` + (r.missing ? `, ${r.missing} phiếu mất ảnh nên không có trong tệp` : ''), 4000);
        } catch (err) { toast('Không tạo được tệp: ' + (err.message || err), 5000); }
        btn.disabled = false; btn.textContent = 'Xuất bài đã chấm';
      } }, 'Xuất bài đã chấm'),
      h('button', { class: 'primary', onclick: () => exportXlsx(e, list) }, 'Xuất Excel')) : null,
    Object.values(seen).some((v) => v > 1) ? h('div', { class: 'warn' }, 'Có số báo danh bị trùng. Có thể một phiếu được chụp hai lần, hoặc học sinh tô nhầm số báo danh.') : null,
    list.length ? h('table', { class: 'results' },
      h('thead', {}, h('tr', {}, ['#', 'Họ tên (ảnh)', 'Mã đề', 'Điểm', ''].map((t) => h('th', {}, t)))),
      h('tbody', {}, list.map((x, i) => h('tr', { class: x.status, onclick: () => { location.hash = `#/sheet/${x.id}`; } },
        h('td', {}, i + 1),
        h('td', { class: 'name' }, nameCanvas(x, false, formOf(e))),
        h('td', {}, x.made),
        h('td', { class: 'pts' }, h('b', {}, x.score ? fmt(x.score.total) : '?'),
          x.score ? h('div', { class: 'muted small' }, `${fmt(x.score.p1)} · ${fmt(x.score.p2)} · ${fmt(x.score.p3)}`) : null),
        h('td', { class: 'st' }, x.status === 'ok' ? '✓' : '!'))))) : h('p', { class: 'muted' }, 'Chưa chấm bài nào.'),
  );
  findOtherForm(e, list).then((f) => { if (f && document.contains(tip)) tip.replaceChildren(formTip(e, f)); });
}

// Có bài không đọc được mã đề: xem thử vài ảnh đã lưu có phải là mẫu khác cùng họ với mẫu đang chọn không.
async function findOtherForm(e, list) {
  for (const x of list.filter((y) => y.img && /[-*]/.test(y.readMade || y.made)).slice(0, 3)) {
    try { const f = otherForm(formOf(e).id, await blobToGray(x.img)); if (f) return f; } catch {}
  }
  return null;
}

// Ảnh khung họ tên học sinh viết tay trên phiếu, để thầy nhìn tên mà vào điểm (học sinh không cần tô SBD).
// Vẽ lần lượt từng ảnh tên (không mở cùng lúc ảnh của cả lớp, iPhone dễ hết bộ nhớ và bỏ trắng).
let nameQueue = Promise.resolve();
function nameCanvas(x, wide, form, ready) {
  const c = h('canvas', { class: wide ? 'nameimg wide' : 'nameimg' });
  const paint = (bmp) => {
    const r = form.nameRegion(bmp.width, bmp.height);
    const sc = Math.min(2, 640 / r.w);
    c.width = Math.round(r.w * sc); c.height = Math.round(r.h * sc);
    c.getContext('2d').drawImage(bmp, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
  };
  // Đã có sẵn ảnh (trang một phiếu) thì vẽ ngay, để khung tên có đúng chiều cao từ đầu.
  if (ready) { paint(ready); return c; }
  const lost = () => c.replaceWith(h('div', { class: (wide ? 'nameimg wide' : 'nameimg') + ' lost' }, 'Mất ảnh phiếu, thầy chụp lại phiếu này'));
  if (!x.img) { setTimeout(lost); return c; }
  const draw = async () => {
    let bmp;
    for (let t = 0; t < 3 && !bmp; t++) {
      try { bmp = await createImageBitmap(x.img); } catch { await new Promise((r) => setTimeout(r, 300)); }
    }
    if (!bmp) {
      // Ảnh trong bộ nhớ hỏng thì đọc lại từ kho.
      const y = await sheets.get(x.id).catch(() => null);
      if (y && y.img) { try { bmp = await createImageBitmap(y.img); x.img = y.img; } catch {} }
    }
    if (!bmp) { lost(); return; }
    paint(bmp);
    bmp.close && bmp.close();
  };
  nameQueue = nameQueue.then(draw, draw).catch(() => {});
  return c;
}

// Đọc lại ảnh đã lưu của mọi phiếu trong bài. Câu nào thầy đã tự sửa thì giữ nguyên câu trả lời thầy chọn.
async function rereadAll(e, onProgress) {
  const list = await sheets.byExam(e.id);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  let done = 0, changed = 0, failed = 0;
  for (const [i, x] of list.entries()) {
    onProgress(i, list.length);
    let r;
    try {
      const g = await blobToGray(x.img);
      r = await ask({ type: 'process', form: formOf(e).id, w: g.w, h: g.h, data: g.data }, [g.data.buffer]);
    } catch (err) { r = { ok: false }; }
    if (!r.ok) { failed++; continue; }
    const before = JSON.stringify([x.answers, x.made, x.sbd]);
    const edited = new Set();
    for (const p of ['p1', 'p2', 'p3']) {
      const old = x.answers[p] || [];
      old.forEach((v, q) => { if (!same(v, (x.read[p] || [])[q])) edited.add(`${p}:${q}`); });
      x.answers[p] = r.answers[p].map((v, q) => (edited.has(`${p}:${q}`) ? old[q] : v));
    }
    if (x.made === x.readMade) x.made = r.made; else edited.add('made');
    if (x.sbd === x.readSbd) x.sbd = r.sbd; else edited.add('sbd');
    x.read = r.answers; x.readMade = r.made; x.readSbd = r.sbd; x.p3cols = r.p3cols;
    // Vùng ảnh từng câu đo lại (đã tính độ cong của giấy). Giữ lời báo ảnh mờ cũ; bỏ lời báo ở chỗ thầy đã sửa.
    if (r.regions) x.regions = { ...x.regions, ...r.regions };
    const fk = (f) => (f.q == null ? f.part : `${f.part}:${f.q}`);
    const seen = new Set(x.flags.map(fk));
    const fresh = r.flags.filter((f) => f.part !== 'photo' && !edited.has(fk(f)));
    x.flags = [...x.flags.filter((f) => f.part === 'photo'), ...fresh];
    // Phiếu thầy đã xác nhận chỉ mở lại khi có chỗ cần xem mới.
    if (x.reviewed && fresh.some((f) => !seen.has(fk(f)))) x.reviewed = false;
    applyScore(x, e);
    await sheets.put(x);
    done++;
    if (JSON.stringify([x.answers, x.made, x.sbd]) !== before) changed++;
  }
  return { done, changed, failed };
}

async function blobToGray(blob) {
  const bmp = await createImageBitmap(blob);
  const c = new OffscreenCanvas(bmp.width, bmp.height);
  const g = c.getContext('2d');
  g.drawImage(bmp, 0, 0);
  const d = g.getImageData(0, 0, bmp.width, bmp.height).data;
  const out = new Uint8Array(bmp.width * bmp.height);
  for (let i = 0, j = 0; j < out.length; i += 4, j++) out[j] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
  return { w: bmp.width, h: bmp.height, data: out };
}

function exportXlsx(e, list) {
  const s = e.settings;
  const n = counts(s);
  const hdr = ['STT', 'SBD', 'Mã đề', 'Điểm P1', 'Điểm P2', 'Điểm P3', 'Tổng', 'Ghi chú'];
  for (let i = 0; i < n.p1; i++) hdr.push(`P1.${i + 1}`);
  for (let i = 0; i < n.p2; i++) hdr.push(`P2.${i + 1}`);
  for (let i = 0; i < n.p3; i++) hdr.push(`P3.${i + 1}`);
  const rows = [hdr];
  list.forEach((x, i) => {
    const sc = x.score;
    const row = [i + 1, x.sbd, x.made, sc ? sc.p1 : '', sc ? sc.p2 : '', sc ? sc.p3 : '', sc ? sc.total : '', x.status === 'ok' ? '' : statusText(x)];
    for (let k = 0; k < n.p1; k++) row.push(x.answers.p1[k] || '');
    for (let k = 0; k < n.p2; k++) row.push((x.answers.p2[k] || []).map((v) => (v === 'D' ? 'Đ' : v || '_')).join(''));
    for (let k = 0; k < n.p3; k++) row.push(x.answers.p3[k] || '');
    rows.push(row);
  });
  const blob = writeXlsx([{ name: 'Kết quả', rows }]);
  const a = h('a', { href: URL.createObjectURL(blob), download: `${e.name.replace(/[\\/:*?"<>|]/g, '_')}.xlsx` });
  document.body.append(a); a.click(); a.remove();
}

// ---------- Phân tích

const PNAME = { p1: 'Phần I', p2: 'Phần II', p3: 'Phần III' };
const pc = (x) => `${Math.round(x)}%`;
const meter = (v, cls = '') => h('div', { class: `meter ${cls}` }, h('i', { style: `width:${Math.max(0, Math.min(100, v)).toFixed(1)}%` }));

async function analysisTab(e, body) {
  const list = await sheets.byExam(e.id);
  const S = byStudent(e, list);
  if (!S.students.length) {
    put(body, h('p', { class: 'muted' }, list.length ? 'Chưa bài nào có điểm. Thầy xem lại mã đề ở thẻ Kết quả và đáp án ở thẻ Đáp án.' : 'Chưa chấm bài nào.'));
    return;
  }
  const n = S.students.length;
  put(body,
    h('div', {}, `${n} bài · trung bình `, h('b', {}, fmt(S.mean)), ' điểm',
      S.skipped ? h('span', { class: 'warnText' }, ` · ${S.skipped} bài chưa có điểm, không tính`) : null),
    h('div', { class: 'part anparts' }, S.parts.map((p) => h('div', { class: 'anpart' },
      h('div', { class: 'row' }, h('b', {}, PNAME[p]), h('span', {}, `${fmt(S.part[p].mean)}/${fmt(S.max[p])} điểm · `, h('b', {}, pc(S.part[p].pct)))),
      meter(S.part[p].pct)))),
    questionBlock(e, list),
    studentBlock(e, S));
}

// Câu nào cả lớp sai nhiều.
function questionBlock(e, list) {
  const wrap = h('div');
  const codes = usedCodes(list);
  const sk = `dtm-an-code-${e.id}`;
  // Mỗi mã chỉ một, hai em làm thì xem riêng từng mã không nói lên điều gì nên không hiện ô chọn mã.
  const pick = codes.length > 1 && codes.some(([, k]) => k >= 3);
  let code = pick && codes.some(([c]) => c === sess.get(sk)) ? sess.get(sk) : '';
  let all = false;
  const open = new Set();
  const fileIn = h('input', { type: 'file', accept: '.docx,.zip', multiple: true, hidden: true, onchange: async (ev) => {
    const fs = [...ev.target.files]; ev.target.value = '';
    if (!fs.length) return;
    toast('Đang đọc tệp đề…', 1500);
    try {
      const map = await readExamFiles(await Promise.all(fs.map(async (f) => ({ name: f.name, buf: await f.arrayBuffer() }))));
      const c = checkMap(map, e.keys);
      const miss = codes.filter(([k]) => !map.codes[k]).map(([k]) => k);
      if (miss.length === codes.length) throw new Error(`Tệp này có mã đề ${Object.keys(map.codes).slice(0, 4).join(', ')}…, không có mã nào của các bài đã chấm.`);
      if (!goodMap(c)) throw new Error('Câu hỏi trong tệp Word không khớp đáp án của bài này. Có thể đây là đề của lần trộn khác.');
      e.map = map;
      await exams.put(e);
      open.clear();
      toast(`Đã ghép câu của ${Object.keys(map.codes).length} mã đề`, 3500);
      render();
    } catch (err) { toast(err.message || String(err), 6000); }
  } });

  function render() {
    const chk = e.map ? checkMap(e.map, e.keys) : null;
    const E = { ...e, map: goodMap(chk) ? e.map : null };
    const A = byQuestion(E, list, code || null);
    const none = Object.keys(A.how).filter((p) => A.how[p] === 'none');
    const byFile = Object.values(A.how).includes('file');
    const odd = new Set(E.map && !code ? chk.badQs : []);
    const rows = worstFirst(A.qs);
    const shown = all ? A.qs : rows.slice(0, 10);
    const left = [...new Set(Object.values(A.left).flat())];
    const nLeft = list.filter((x) => x.score && left.includes(x.made)).length;
    const twins = byFile ? E.map.twins || [] : [];
    wrap.replaceChildren(...[
      h('h3', {}, all ? 'Tất cả các câu' : 'Câu cả lớp sai nhiều'),
      pick ? h('label', { class: 'row left' }, 'Mã đề', h('select', { class: 'short', onchange: (ev) => { code = ev.target.value; sess.set(sk, code); open.clear(); render(); } },
        h('option', { value: '' }, `Tất cả (${codes.length} mã)`), codes.map(([c, k]) => h('option', { value: c, selected: c === code }, `${c} (${k} bài)`)))) : null,
      none.length ? h('div', { class: 'part anfile' },
        h('div', {}, `Mỗi mã đề đã xáo câu. Thầy chọn tệp Word "Đề gộp tất cả các mã đề" (hoặc cả gói zip) do DT Mix xuất, máy sẽ ghép câu của các mã với nhau để tính ${none.map((p) => PNAME[p]).join(', ')}.`),
        h('button', { class: 'primary', onclick: () => fileIn.click() }, 'Chọn tệp Đề gộp')) : null,
      A.refs.length && !code && codes.length > 1 ? h('div', { class: 'muted' }, `Số câu ghi theo mã đề ${[...new Set(A.refs)].join(', ')}.`,
        byFile ? h('button', { class: 'link', onclick: () => fileIn.click() }, 'Đổi tệp đề') : null) : null,
      byFile && E.map.v !== MAP_V ? h('div', { class: 'part anfile' },
        h('div', {}, 'Tệp Đề gộp của bài này được đọc bằng bản cũ nên công thức, vectơ chưa hiện đúng. Thầy chọn lại tệp đó một lần.'),
        h('button', { class: 'primary', onclick: () => fileIn.click() }, 'Chọn lại tệp Đề gộp')) : null,
      left.length ? h('div', { class: 'warn' }, `Tệp đề không có mã ${left.join(', ')} nên ${nLeft} bài không tính ở đây.`) : null,
      twins.length ? h('div', { class: 'warn' }, `Trong tệp Word, ${twins.map((t) => qName(...t.split(':'))).join(' và ')} (mã ${E.map.ref}) in giống hệt nhau nên chưa ghép được. Thầy xem lại đề đã in.`) : null,
      shown.length ? h('div', { class: 'anlist' }, shown.map((r) => row(E, r, odd))) : null,
      A.qs.length > 10 ? h('button', { class: 'wide', onclick: () => { all = !all; render(); if (!all) wrap.scrollIntoView({ block: 'start' }); } }, all ? 'Chỉ xem 10 câu sai nhiều nhất' : `Xem cả ${A.qs.length} câu`) : null,
      fileIn].filter(Boolean));
  }

  function row(E, r, odd) {
    const id = `${r.part}:${r.q}`;
    const c = content(E, r);
    const box = h('div', { class: 'item q an' });
    const paint = () => box.replaceChildren(...[
      h('button', { class: 'anhead', 'aria-expanded': String(open.has(id)), onclick: () => { if (open.has(id)) open.delete(id); else open.add(id); paint(); } },
        h('span', { class: 'row' }, h('b', {}, qName(r.part, r.q)), h('b', { class: r.rate >= 50 ? 'bad' : '' }, `${pc(r.rate)} sai`)),
        meter(r.rate, r.rate >= 50 ? 'bad' : ''),
        c && !open.has(id) ? h('span', { class: 'muted anstem' }, showNodes(c.stem, 110)) : null,
        r.part === 'p2' && !open.has(id) && r.items.some((x) => x.n) ? h('span', { class: 'muted' }, r.items.map((x, j) => `${'abcd'[j]} ${pc(x.n ? 100 * x.wrong / x.n : 0)}`).join(' · ')) : null),
      open.has(id) ? detail(r, c, odd.has(id)) : null].filter(Boolean));
    paint();
    return box;
  }

  function detail(r, c, isOdd) {
    const line = (label, text, right, ok, v) => h('div', { class: 'anopt' + (ok ? ' ok' : '') }, h('b', {}, label), h('div', {}, text && text.length ? h('span', {}, text) : null, meter(v, ok ? 'ok' : '')), h('span', { class: 'num' }, right));
    const out = [c ? h('div', {}, showNodes(c.stem)) : null,
      isOdd ? h('div', { class: 'warnText' }, 'Đáp án của câu này không giống nhau giữa các mã đề, thầy xem lại ở thẻ Đáp án.') : null];
    const more = [r.blank ? `${r.blank} em bỏ trống` : '', r.multi ? `${r.multi} em tô nhiều ô` : ''].filter(Boolean).join(', ');
    if (r.part === 'p1') {
      if (r.key !== null) ['A', 'B', 'C', 'D'].forEach((l, k) => out.push(line(l, c && c.opts ? showNodes(c.opts[k]) : null, `${r.opt[k]} em`, r.key.includes(l), 100 * r.opt[k] / r.n)));
      if (more) out.push(h('div', { class: 'muted' }, more));
    } else if (r.part === 'p2') {
      r.items.forEach((x, j) => { if (x.n) out.push(line('abcd'[j], [...(c && c.opts ? showNodes(c.opts[j]) : []), x.key === 'D' ? ' (Đúng)' : x.key === 'S' ? ' (Sai)' : ''].filter(Boolean), `${x.wrong} em sai`, false, 100 * x.wrong / x.n)); });
    } else {
      out.push(h('div', {}, 'Đáp án: ', h('b', {}, r.key)));
      if (r.got.length) out.push(h('div', { class: 'muted' }, `Các em ghi sai: ${r.got.slice(0, 5).map(([v, k]) => `${v} (${k} em)`).join('; ')}`));
      if (more) out.push(h('div', { class: 'muted' }, more));
    }
    return h('div', { class: 'andetail' }, out.filter(Boolean));
  }

  render();
  return wrap;
}
const goodMap = (c) => !!c && c.total > 0 && c.bad / c.total <= 0.1;
const qName = (p, q) => `${PNAME[p]} câu ${+q + 1}`;

// Em nào yếu phần nào: dưới 50% điểm của phần đó.
function studentBlock(e, S) {
  const wrap = h('div');
  const rowOf = new Map(); // giữ lại từng dòng để không phải vẽ lại ảnh tên mỗi lần lọc
  const row = (s) => {
    if (!rowOf.has(s)) rowOf.set(s, h('tr', { onclick: () => { location.hash = `#/sheet/${s.x.id}`; } },
      h('td', { class: 'name' }, nameCanvas(s.x, false, formOf(e))),
      h('td', { class: 'num' }, h('b', {}, fmt(s.total))),
      S.parts.map((p) => h('td', { class: 'num' + (s.weak.includes(p) ? ' bad' : '') }, pc(s.pct[p])))));
    return rowOf.get(s);
  };
  let sel = '';
  const render = () => {
    const rows = S.students.filter((s) => !sel || s.weak.includes(sel)).sort((a, b) => (sel ? a.pct[sel] - b.pct[sel] : 0) || a.total - b.total || a.stt - b.stt);
    const chip = (p, t) => h('button', { class: sel === p ? 'on' : '', onclick: () => { sel = p; render(); } }, t);
    wrap.replaceChildren(
      h('h3', {}, 'Em yếu phần nào'),
      h('div', { class: 'chips' }, chip('', `Cả lớp · ${S.students.length}`), S.parts.map((p) => chip(p, `Yếu ${PNAME[p]} · ${S.part[p].weak}`))),
      h('p', { class: 'muted small' }, `Yếu là được dưới ${WEAK}% điểm của phần đó.`),
      rows.length ? h('table', { class: 'results anst' },
        h('thead', {}, h('tr', {}, ['Họ tên (ảnh)', 'Điểm', ...S.parts.map((p) => PNAME[p].replace('Phần ', 'P.'))].map((t, i) => h('th', { class: i ? 'num' : '' }, t)))),
        h('tbody', {}, rows.map(row))) : h('p', { class: 'muted' }, 'Không có em nào.'));
  };
  render();
  return wrap;
}

// ------------------------------------------------------------------ một phiếu: xem lại và sửa

// rv: đang soát bài vừa chụp (tắt tự động quét), xem ui.review ở thẻ Chấm.
async function sheetPage(id, app, mount = () => true, rv = null) {
  const shot = rv && rv.shot;
  const x = shot ? shot.x : await sheets.get(id);
  if (!x) { mount(); location.hash = '#/'; return; }
  const e = rv ? rv.e : await exams.get(x.examId);
  let bmp = shot ? shot.bmp : null;
  if (!shot) try { if (x.img) bmp = await createImageBitmap(x.img); } catch {}
  const s = e.settings;
  const n = counts(s);
  const PART = { p1: 'Phần 1', p2: 'Phần 2', p3: 'Phần 3' };
  const LT = ['a', 'b', 'c', 'd'];

  // Các phiếu của cả lớp (cùng thứ tự như thẻ Kết quả), để vuốt qua lại giữa các em.
  const ids = shot ? [] : (await (rv ? sheets.heads(e.id) : sheets.byExam(e.id)).catch(() => [])).map((y) => y.id);
  const idx = shot ? shot.idx : ids.indexOf(x.id);
  if (mount.peek && !mount.peek()) { if (bmp && bmp.close) bmp.close(); return; } // thầy đã sang em khác trong lúc đang tải
  const view = { zoom: 1, sx: 0, sy: 0 }; // độ phóng ảnh cả phiếu, giữ nguyên khi sang em khác
  if (!rv) try { Object.assign(view, JSON.parse(sess.get('dtm-sheet-view') || '{}')); } catch {}
  sess.del('dtm-sheet-view');
  const anchor = sess.get('dtm-sheet-anchor'); sess.del('dtm-sheet-anchor');
  const slide = sess.get('dtm-slide'); sess.del('dtm-slide');
  const go = (d) => {
    const j = idx + d;
    if (idx < 0 || j < 0 || j >= ids.length) { toast(d > 0 ? 'Đây là phiếu cuối' : 'Đây là phiếu đầu', 1500); return; }
    const cv = $('canvas.sheetimg', app), wrap = $('.sheetwrap', app);
    if (cv) {
      const r = cv.getBoundingClientRect();
      if (r.bottom > 0 && r.top < innerHeight) sess.set('dtm-sheet-anchor', String(wrap.getBoundingClientRect().top));
      sess.set('dtm-sheet-view', JSON.stringify({ zoom: view.zoom, sx: wrap.scrollLeft, sy: wrap.scrollTop }));
    }
    sess.set('dtm-slide', d > 0 ? 'next' : 'prev');
    location.replace(`#/sheet/${ids[j]}`);
  };
  const navRow = () => rv || idx < 0 || ids.length < 2 ? null : h('div', { class: 'sheetnav' },
    h('button', { onclick: () => go(-1), disabled: idx === 0 }, '‹ Em trước'),
    h('span', { class: 'muted' }, `${idx + 1}/${ids.length}`),
    h('button', { onclick: () => go(1), disabled: idx === ids.length - 1 }, 'Em sau ›'));

  // Ảnh ô của một câu, chỉ vẽ khi thầy bấm "Xem ảnh".
  const crop = (k) => {
    const r = x.regions[k];
    const c = h('canvas', { class: 'crop' });
    if (!r || !bmp) return c;
    const sc = Math.min(2, 520 / r.w);
    c.width = Math.round(r.w * sc); c.height = Math.round(r.h * sc);
    c.getContext('2d').drawImage(bmp, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
    return c;
  };
  const photoToggle = (k) => {
    const slot = h('div');
    const btn = h('button', { class: 'link', onclick: () => {
      if (slot.firstChild) { slot.replaceChildren(); btn.textContent = 'Xem ảnh'; } else { slot.replaceChildren(crop(k)); btn.textContent = 'Ẩn ảnh'; }
    } }, 'Xem ảnh');
    return [btn, slot];
  };
  const said = (part, v) => {
    if (v === '*') return 'tô nhiều ô';
    if (!v) return part === 'p3' ? 'chưa đọc được số nào' : 'không thấy ô nào tô';
    if (part === 'p2') return v === 'D' ? 'Đúng' : 'Sai';
    return v;
  };
  const save = async () => { applyScore(x, e); await sheets.put(x); render(); };
  const open = new Set(); // các câu bỏ trống thầy đang mở để chọn

  const head = h('div');
  const main = h('div');
  if (rv) {
    put(app, head, main, h('div', { class: 'rvbar' },
      h('button', { onclick: () => rv.retake(idx + 1) }, 'Chụp lại'),
      h('button', { class: 'primary', onclick: async (ev) => {
        ev.currentTarget.disabled = true;
        // Thầy đã nhìn các chỗ cần xem lại ngay trên màn hình này, nên sang bài sau là xác nhận điểm.
        if (x.status === 'review') { x.reviewed = true; applyScore(x, e); await sheets.put(x); }
        rv.next();
      } }, rv.fromFile ? 'Xong bài này' : 'Chụp bài tiếp theo')));
  } else put(app, h('header', { class: 'bar' }, h('a', { href: `#/exam/${e.id}/${sess.get('dtm-list-tab') === 'phantich' ? 'phantich' : 'ketqua'}`, class: 'back' }, '‹'), h('h2', {}, 'Phiếu chấm')), navRow(), head, main);
  if (slide) app.classList.add(slide === 'next' ? 'slide-next' : 'slide-prev');

  // Vuốt ngang để sang em trước, em sau. Khi ảnh cả phiếu đang phóng to thì vuốt trên ảnh là kéo ảnh.
  let t0 = null;
  app.addEventListener('touchstart', (ev) => {
    if (rv) return; // đang soát bài vừa chụp thì không lướt sang bài khác
    const el = ev.target;
    if (ev.touches.length > 1 || el.closest('input,select,textarea') || (view.zoom > 1 && el.closest('.sheetwrap'))) { t0 = null; return; }
    t0 = { x: ev.touches[0].clientX, y: ev.touches[0].clientY, t: Date.now() };
  }, { passive: true });
  app.addEventListener('touchmove', (ev) => { if (ev.touches.length > 1) t0 = null; }, { passive: true });
  app.addEventListener('touchend', (ev) => {
    if (!t0) return;
    const tt = ev.changedTouches[0], dx = tt.clientX - t0.x, dy = tt.clientY - t0.y, dt = Date.now() - t0.t;
    t0 = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > 1.8 * Math.abs(dy) && dt < 800) go(dx < 0 ? 1 : -1);
  }, { passive: true });
  const onKey = (ev) => { if (rv) return; if (ev.target.closest && ev.target.closest('input,select,textarea')) return; if (ev.key === 'ArrowRight') go(1); else if (ev.key === 'ArrowLeft') go(-1); };
  document.addEventListener('keydown', onKey);
  const dispose = () => { window.removeEventListener('hashchange', dispose); document.removeEventListener('keydown', onKey); if (bmp && bmp.close) bmp.close(); };
  window.addEventListener('hashchange', dispose);
  if (rv) rv.dispose = dispose;
  let allOpen = false; // "Xem và sửa mọi câu" đang mở: sửa xong một câu vẫn để mở

  function render() {
    head.innerHTML = ''; main.innerHTML = '';
    const key = e.keys[x.made];
    if (!bmp) put(head, h('div', { class: 'warn' }, 'Ảnh của phiếu này bị lỗi khi lưu nên không xem được. Điểm và các câu trả lời vẫn còn. Muốn có lại ảnh, thầy chụp lại phiếu này. Nếu máy hỏi thì bấm "Lưu đè lần này"; nếu máy lưu thành dòng mới thì xoá phiếu này bằng nút Xoá phiếu ở cuối trang.'));
    if (rv) put(head, h('div', { class: `rvhead ${x.status}` },
      h('button', { class: 'link', 'aria-label': 'Về camera', onclick: () => rv.back() }, '‹'),
      h('div', { class: 'who' }, h('b', {}, `Bài số ${idx + 1}`), h('span', {}, e.name),
        h('span', {}, `Mã đề ${x.made}` + (/^-*$/.test(x.sbd) ? '' : ` · SBD ${x.sbd}`)),
        x.score ? h('span', {}, `P1 ${fmt(x.score.p1)} · P2 ${fmt(x.score.p2)} · P3 ${fmt(x.score.p3)}`) : null,
        x.status === 'ok' ? null : h('span', { class: 'warnText' }, statusText(x))),
      h('div', { class: 'score' }, x.score ? fmt(x.score.total) : '?')));
    else put(head, h('div', { class: `result ${x.status}` },
      nameCanvas(x, true, formOf(e), bmp),
      h('div', {}, h('span', {}, 'SBD ', h('b', {}, x.sbd)), h('span', {}, 'Mã đề ', h('b', {}, x.made))),
      h('div', { class: 'score' }, x.score ? fmt(x.score.total) : '?'),
      h('div', { class: 'st' }, statusText(x)),
      x.score ? h('div', { class: 'muted' }, `P1 ${fmt(x.score.p1)} · P2 ${fmt(x.score.p2)} · P3 ${fmt(x.score.p3)}`) : null));

    if (rv && rv.alt && !key) put(head, formTip(e, rv.alt));
    // Mã đề và SBD: một dòng mỗi thứ, ảnh chỉ hiện khi bấm.
    const codes = Object.keys(e.keys).sort();
    const [mBtn, mSlot] = photoToggle('made');
    // Soát bài vừa chụp: ảnh phiếu lên trước, mã đề và SBD xuống dưới (trừ khi mã đề chưa đúng nên chưa có điểm).
    const ids2 = rv && key ? h('div') : main;
    put(ids2, h('div', { class: 'item' + (!key ? ' bad' : '') },
      h('div', { class: 'row' }, h('span', {}, h('b', {}, 'Mã đề '),
        !key ? h('span', { class: 'warnText' }, statusText(x)) : h('span', { class: 'muted' }, 'máy đọc ' + x.readMade)), mBtn),
      h('div', { class: 'row left' },
        h('input', { value: x.made, inputmode: 'numeric', maxlength: 4, class: 'code', onchange: (ev) => { x.made = ev.target.value.trim(); save(); } }),
        codes.length ? h('select', { class: 'short', onchange: (ev) => { if (ev.target.value) { x.made = ev.target.value; save(); } } },
          h('option', { value: '' }, 'Chọn mã đề…'), codes.map((c) => h('option', { value: c, selected: c === x.made }, c))) : null),
      mSlot));
    const [sBtn, sSlot] = photoToggle('sbd');
    put(ids2, h('div', { class: 'item' },
      h('div', { class: 'row' }, h('b', {}, 'Số báo danh'), sBtn),
      h('input', { value: x.sbd, inputmode: 'numeric', class: 'code', onchange: (ev) => { x.sbd = ev.target.value.trim(); save(); } }),
      sSlot));

    if (x.flags.some((f) => f.part === 'photo')) put(main, h('div', { class: 'warn' }, 'Ảnh hơi mờ. Nếu thấy nhiều chỗ đọc sai, thầy chụp lại phiếu này.'));

    // Những chỗ máy chưa chắc, mỗi câu một dòng bằng lời.
    const act = activeFlags(x, s).filter((f) => f.q != null);
    const byQ = new Map();
    for (const f of act) { const k = `${f.part}:${f.q}`; if (!byQ.has(k)) byQ.set(k, []); byQ.get(k).push(f); }
    if (byQ.size) {
      const names = [...byQ.values()].map((fs) => `câu ${fs[0].q + 1} ${PART[fs[0].part].toLowerCase()}`);
      put(main, h('h3', {}, x.reviewed ? 'Các chỗ đã xem lại' : `Cần xem lại ${byQ.size} câu`),
        x.reviewed ? null : h('p', { class: 'muted' }, `Máy chưa chắc ở ${names.join(', ')}. Thầy bấm vào đáp án học sinh đã tô; nếu máy đọc đúng thì để nguyên.`));
      for (const fs of byQ.values()) {
        const { part, q } = fs[0];
        let text;
        if (part === 'p2') {
          text = fs.map((f) => `ý ${LT[f.item]}: ${f.reason.toLowerCase()}, máy đọc là ${said('p2', (x.read.p2[q] || [])[f.item])}`).join('; ');
        } else {
          text = `${fs[0].reason}, máy đọc là ${said(part, x.read[part][q])}`;
        }
        put(main, editor(part, q, text, true));
      }
      if (!x.reviewed && !rv) put(main, h('button', { class: 'primary big', onclick: () => { x.reviewed = true; save(); toast('Đã xác nhận phiếu'); } }, 'Đã xem xong, xác nhận điểm'));
    }

    if (rv && bmp) put(main, fullSheet());

    // Câu bỏ trống: liệt kê gọn, bấm vào câu nào thì mở chỗ chọn câu đó.
    const blanks = [];
    for (const p of ['p1', 'p2', 'p3']) for (let q = 0; q < n[p]; q++) {
      if (byQ.has(`${p}:${q}`)) continue;
      const v = x.answers[p][q];
      const empty = p === 'p2' ? !(v || []).some((t) => t === 'D' || t === 'S') : !v;
      if (empty) blanks.push([p, q]);
    }
    if (blanks.length) {
      put(main, h('h3', {}, `Bỏ trống ${blanks.length} câu`),
        h('p', { class: 'muted' }, 'Bấm vào câu để chọn đáp án nếu học sinh có tô mà máy không thấy.'),
        h('div', { class: 'chips' }, blanks.map(([p, q]) => h('button', {
          class: open.has(`${p}:${q}`) ? 'on' : '',
          onclick: () => { const k = `${p}:${q}`; if (open.has(k)) open.delete(k); else open.add(k); render(); },
        }, `${PART[p]} câu ${q + 1}`))));
      for (const [p, q] of blanks) if (open.has(`${p}:${q}`)) put(main, editor(p, q, 'Máy không thấy ô nào tô', false));
    }

    put(main, h('details', { open: allOpen, ontoggle: (ev) => { if (ev.target.isConnected) allOpen = ev.target.open; } }, h('summary', {}, 'Xem và sửa mọi câu'),
      ...['p1', 'p2', 'p3'].flatMap((p) => Array.from({ length: n[p] }, (_, q) => editor(p, q, null, false)))));
    if (ids2 !== main) put(main, ids2);
    if (bmp && !rv) put(main, fullSheet());
    put(main, h('button', { class: 'danger', onclick: async () => {
      if (!confirm('Xoá phiếu này?')) return;
      await sheets.del(x.id); e.count = Math.max(0, (e.count || 1) - 1); await exams.put(e);
      if (rv) { rv.gone(); return; }
      location.hash = `#/exam/${e.id}/ketqua`;
    } }, 'Xoá phiếu'));
  }

  // Ảnh cả phiếu có khoanh màu: xanh tô đúng, đỏ tô sai, vàng đáp án câu bỏ trống, vàng nét đứt đáp án câu làm sai.
  function fullSheet() {
    const cv = h('canvas', { class: 'sheetimg' });
    cv.width = bmp.width; cv.height = bmp.height;
    const key = e.keys[x.made];
    const pos = sheetPositions(e, bmp, n, shot && shot.rect);
    let showMarks = true;
    const paint = () => paintSheet(cv.getContext('2d'), e, x, bmp, pos, showMarks);
    paint();
    const wrap = h('div', { class: 'sheetwrap' }, cv);
    const setZoom = (z) => { view.zoom = z; cv.style.width = `${z * 100}%`; zoomBtn.textContent = z > 1 ? 'Thu nhỏ' : 'Phóng to'; };
    const toggleBtn = h('button', { onclick: () => { showMarks = !showMarks; paint(); toggleBtn.textContent = showMarks ? 'Ẩn khoanh' : 'Hiện khoanh'; } }, 'Ẩn khoanh');
    const zoomBtn = h('button', { onclick: () => setZoom(view.zoom > 1 ? 1 : 2.5) }, 'Phóng to');
    cv.addEventListener('dblclick', () => setZoom(view.zoom > 1 ? 1 : 2.5));
    if (view.zoom > 1) { setZoom(view.zoom); requestAnimationFrame(() => { wrap.scrollLeft = view.sx; wrap.scrollTop = view.sy; }); }
    const dot = (c, t, dashed) => h('span', { class: 'lg' }, h('i', { style: `border-color:${c};${dashed ? 'border-style:dashed;' : ''}` }), t);
    const legend = key ? h('div', { class: 'legend' }, x.score ? h('span', { class: 'lg' }, h('b', { style: 'color:#dc2626' }, fmt(x.score.total)), 'điểm máy chấm, ghi ở ô Điểm') : null, dot(MARK.ok, 'Tô đúng'), dot(MARK.bad, 'Tô sai'), dot(MARK.blank, 'Đáp án câu (chữ số) bỏ trống hoặc tô sai'), dot(MARK.blank, 'Đáp án đúng của câu sai (Phần I, II)', true))
        : h('div', { class: 'muted' }, `Chưa có đáp án mã đề ${x.made} nên chưa khoanh được.`);
    return h('details', { open: true }, h('summary', {}, 'Ảnh cả phiếu'),
      rv ? null : legend,
      h('div', { class: 'row left' }, key || x.score ? toggleBtn : null, zoomBtn),
      wrap, rv ? legend : null, navRow());
  }

  // Một câu gọn trên một khối: tên câu, lời báo, các nút chọn, ảnh khi cần.
  function editor(part, q, text, flagged) {
    const key = e.keys[x.made];
    const k = `${part}:${q}`;
    const changed = JSON.stringify(x.answers[part][q]) !== JSON.stringify(x.read[part][q]);
    const [pBtn, pSlot] = photoToggle(k);
    const box = h('div', { class: 'item q' + (flagged ? ' flag' : '') },
      h('div', { class: 'row' },
        h('span', {}, h('b', {}, `${PART[part]}, câu ${q + 1}`), changed ? h('span', { class: 'muted' }, ' · đã sửa') : null),
        pBtn),
      text ? h('div', { class: flagged ? 'warnText' : 'muted' }, text) : null);
    if (part === 'p1') {
      const cur = x.answers.p1[q];
      put(box, h('div', { class: 'choices' }, ['A', 'B', 'C', 'D', ''].map((v) => h('button', {
        class: (cur === v ? 'on' : '') + (key && v && normKeyP1(key.p1[q]).includes(v) ? ' key' : ''),
        onclick: () => { x.answers.p1[q] = v; save(); },
      }, v || 'Trống'))));
    } else if (part === 'p2') {
      const cur = x.answers.p2[q] || [];
      put(box, h('div', { class: 'tf' }, LT.map((lt, j) => h('div', {}, h('span', {}, lt),
        ['D', 'S'].map((v) => h('button', {
          class: (cur[j] === v ? 'on' : '') + (key && key.p2[q] && key.p2[q][j] === v ? ' key' : ''),
          onclick: () => { const a = [...(x.answers.p2[q] || ['', '', '', ''])]; a[j] = a[j] === v ? '' : v; x.answers.p2[q] = a; save(); },
        }, v === 'D' ? 'Đ' : 'S'))))));
    } else {
      put(box, h('div', { class: 'row left' },
        h('input', { value: x.answers.p3[q] || '', inputmode: 'decimal', class: 'code', placeholder: 'Trống', onchange: (ev) => { x.answers.p3[q] = ev.target.value.trim().replace('.', ','); save(); } }),
        key ? h('span', { class: 'muted' }, 'Đáp án: ', key.p3[q] || '') : null));
    }
    put(box, pSlot);
    return box;
  }

  render();
  if (!mount()) return;
  // Sang em khác thì giữ ảnh cả phiếu ở đúng chỗ trên màn hình như em trước.
  // Cuộn ngay khi vừa thay trang (trước khi máy vẽ lên màn hình), nên ảnh không nhảy lên xuống.
  const wrap = anchor != null && $('.sheetwrap', app);
  if (wrap) window.scrollBy(0, wrap.getBoundingClientRect().top - Number(anchor));
  else if (slide) window.scrollTo(0, 0);
}
