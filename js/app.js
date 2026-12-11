// Giao diện DT Maker.
import { exams, sheets, uid, persist } from './store.js';
import { defaultSettings, validateSettings, maxScore, counts, score, fmt, LIMITS } from './scoring.js';
import { parseQrText, parseKeySheet, checkKeys, keyToString } from './keys.js';
import { readXlsx, writeXlsx } from './xlsx.js';
import { readQr } from './qr.js';
import { SheetCamera } from './camera.js';

const $ = (sel, el = document) => el.querySelector(sel);
const root = $('#app');
const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
let seq = 0;
function ask(msg, transfer) {
  return new Promise((res) => {
    const id = ++seq + 1e6;
    const h = (e) => { if (e.data.id === id) { worker.removeEventListener('message', h); res(e.data); } };
    worker.addEventListener('message', h);
    worker.postMessage({ ...msg, id }, transfer);
  });
}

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
function stopCamera() { if (camera) { camera.stop(); camera = null; } }

// ------------------------------------------------------------------ điều hướng

window.addEventListener('hashchange', route);
window.addEventListener('load', () => { persist(); route(); });
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');

// Mỗi lần chuyển trang vẽ vào một khung mới, để hai lần chuyển nhanh liên tiếp không vẽ chồng lên nhau.
async function route() {
  stopCamera();
  const [, page, id, tab] = (location.hash.slice(1) || '/').split('/');
  const view = document.createElement('div');
  root.replaceChildren(view);
  if (page === 'exam' && id) return examPage(id, tab || 'cham', view);
  if (page === 'sheet' && id) return sheetPage(id, view);
  return homePage(view);
}

// ------------------------------------------------------------------ trang đầu

async function homePage(app) {
  const list = await exams.all();
  put(app, 
    h('header', {}, h('h1', {}, 'DT Maker'), h('p', { class: 'sub' }, 'Chấm trắc nghiệm bằng camera, phiếu TNMaker mã đề 4 số')),
    h('button', { class: 'primary big', onclick: newExam }, '+ Tạo bài kiểm tra'),
    list.length ? h('ul', { class: 'cards' }, list.map((e) => h('li', {},
      h('a', { href: `#/exam/${e.id}` }, h('b', {}, e.name), h('span', {}, `${Object.keys(e.keys || {}).length} mã đề · ${e.count || 0} bài đã chấm`)),
    ))) : h('p', { class: 'muted' }, 'Chưa có bài kiểm tra nào.'),
  );
}

async function newExam() {
  const e = { id: uid(), name: 'Bài kiểm tra ' + new Date().toLocaleDateString('vi-VN'), created: Date.now(), settings: defaultSettings(), keys: {}, count: 0 };
  await exams.put(e);
  location.hash = `#/exam/${e.id}/caidat`;
}

// ------------------------------------------------------------------ trang bài kiểm tra

async function examPage(id, tab, app) {
  const e = await exams.get(id);
  if (!e) { location.hash = '#/'; return; }
  const tabs = [['cham', 'Chấm'], ['ketqua', 'Kết quả'], ['dapan', 'Đáp án'], ['caidat', 'Cài đặt']];
  put(app, 
    h('header', { class: 'bar' }, h('a', { href: '#/', class: 'back' }, '‹'), h('h2', {}, e.name)),
    h('nav', { class: 'tabs' }, tabs.map(([k, t]) => h('a', { href: `#/exam/${id}/${k}`, class: k === tab ? 'on' : '' }, t))),
  );
  const body = h('section', { class: 'body' });
  put(app, body);
  if (tab === 'caidat') return settingsTab(e, body);
  if (tab === 'dapan') return keysTab(e, body);
  if (tab === 'ketqua') return resultsTab(e, body);
  return gradeTab(e, body);
}

// ---------- Cài đặt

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
    const errs = validateSettings(s);
    errEl.textContent = errs.join('. ');
  }
  put(body, 
    h('label', { class: 'field' }, 'Tên bài', h('input', { value: e.name, oninput: (ev) => { e.name = ev.target.value; } })),
    h('div', { class: 'part' },
      h('div', { class: 'row' }, h('b', {}, 'Phần 1 (A, B, C, D)'), sw(s.p1.on, (v) => { s.p1.on = v; })),
      h('div', { class: 'grid2' },
        h('label', {}, `Số câu (tối đa ${LIMITS.p1})`, num(s.p1.n, (v) => { s.p1.n = Math.round(v); }, 1, 1, LIMITS.p1)),
        h('label', {}, 'Tổng điểm', num(s.p1.total, (v) => { s.p1.total = v; }, 0.25))),
      per1),
    h('div', { class: 'part' },
      h('div', { class: 'row' }, h('b', {}, 'Phần 2 (Đúng/Sai)'), sw(s.p2.on, (v) => { s.p2.on = v; })),
      h('label', {}, `Số câu (tối đa ${LIMITS.p2})`, num(s.p2.n, (v) => { s.p2.n = Math.round(v); }, 1, 1, LIMITS.p2)),
      h('div', { class: 'grid4' }, [0, 1, 2, 3].map((i) => h('label', {}, `Đúng ${i + 1} ý`, num(s.p2.pts[i], (v) => { s.p2.pts[i] = v; }, 0.05))))),
    h('div', { class: 'part' },
      h('div', { class: 'row' }, h('b', {}, 'Phần 3 (Trả lời ngắn)'), sw(s.p3.on, (v) => { s.p3.on = v; })),
      h('div', { class: 'grid2' },
        h('label', {}, `Số câu (tối đa ${LIMITS.p3})`, num(s.p3.n, (v) => { s.p3.n = Math.round(v); }, 1, 1, LIMITS.p3)),
        h('label', {}, 'Tổng điểm', num(s.p3.total, (v) => { s.p3.total = v; }, 0.25))),
      per3,
      h('label', { class: 'row' }, 'So đáp số theo giá trị số (2,5 = 2,50)', h('input', { type: 'checkbox', class: 'switch', checked: s.p3Compare === 'number', onchange: (ev) => { s.p3Compare = ev.target.checked ? 'number' : 'text'; } }))),
    h('p', {}, 'Điểm tối đa: ', maxEl),
    errEl,
    h('div', { class: 'actions' },
      h('button', { class: 'primary', onclick: async () => {
        if (validateSettings(s).length) return toast('Cài đặt chưa hợp lệ');
        e.settings = s;
        await exams.put(e);
        await rescoreAll(e);
        toast('Đã lưu cài đặt');
      } }, 'Lưu'),
      h('button', { onclick: () => { Object.assign(s, defaultSettings()); body.innerHTML = ''; e.settings = s; settingsTab(e, body); } }, 'Về mặc định'),
      h('button', { class: 'danger', onclick: async () => {
        if (!confirm(`Xoá bài "${e.name}" và mọi bài đã chấm của nó? Không lấy lại được.`)) return;
        await exams.del(e.id); location.hash = '#/';
      } }, 'Xoá bài kiểm tra')),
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
  put(body, 
    h('p', { class: 'muted' }, 'Nhập đáp án theo đúng dạng TNMaker (DT Mix xuất ra). Có thể quét nhiều mã QR, các mã đề sẽ được gộp lại.'),
    h('div', { class: 'actions' },
      h('button', { class: 'primary', onclick: () => scanQr(e, body) }, 'Quét QR bằng camera'),
      h('button', { onclick: () => imgIn.click() }, 'Chọn ảnh QR'),
      h('button', { onclick: () => fileIn.click() }, 'Nhập tệp Excel'),
      fileIn, imgIn),
    h('div', { id: 'qrbox' }),
    h('h3', {}, `${codes.length} mã đề`),
    warns.length ? h('div', { class: 'warn' }, h('b', {}, 'Đáp án thiếu câu so với cài đặt:'), h('ul', {}, warns.slice(0, 8).map((w) => h('li', {}, w)))) : null,
    codes.length ? h('table', { class: 'keys' }, h('tbody', {}, codes.map((c) => h('tr', {}, h('td', {}, h('b', {}, c)), h('td', { class: 'mono' }, keyToString(e.keys[c])))))) : h('p', { class: 'muted' }, 'Chưa có đáp án.'),
    codes.length ? h('button', { class: 'danger', onclick: async () => {
      if (!confirm('Xoá toàn bộ đáp án của bài này?')) return;
      e.keys = {}; await exams.put(e); await rescoreAll(e); route();
    } }, 'Xoá đáp án') : null,
  );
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
  const last = h('div', { class: 'last' });
  const video = h('video', { playsinline: true, muted: true });
  const overlay = h('canvas', { class: 'overlay' });
  const stage = h('div', { class: 'stage' }, video, overlay, hint);
  const filesIn = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: async (ev) => {
    const fs = [...ev.target.files]; ev.target.value = '';
    let i = 0;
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
        await handleFrame(e, { w, h: hh, data: gray }, last, f.name);
      } catch (err) { toast(`${f.name}: ${err.message || err}`, 4000); }
    }
    hint.textContent = `Xong ${fs.length} ảnh`;
  } });
  const camBtn = h('button', { class: 'primary', onclick: async () => {
    if (camera) { stopCamera(); camBtn.textContent = 'Mở camera'; hint.textContent = 'Đã tắt camera'; return; }
    camera = new SheetCamera(video, overlay, worker, {
      onHint: (t) => { hint.textContent = t; },
      onCapture: (frame) => handleFrame(e, frame, last),
    });
    try { await camera.start(); camBtn.textContent = 'Tắt camera'; } catch { camera = null; toast('Không mở được camera. Trang cần chạy qua https và được cho phép dùng camera.', 5000); }
  } }, 'Mở camera');
  put(body, 
    nk ? null : h('div', { class: 'warn' }, 'Chưa có đáp án. Vẫn chấm được, nhưng điểm sẽ tính khi thầy nhập đáp án ở thẻ Đáp án.'),
    stage,
    h('div', { class: 'actions' }, camBtn,
      h('button', { onclick: () => camera && camera.capture() }, 'Chụp ngay'),
      h('button', { onclick: () => filesIn.click() }, 'Chọn ảnh có sẵn'), filesIn),
    last,
  );
}

async function handleFrame(e, frame, lastBox, label) {
  const r = await ask({ type: 'process', w: frame.w, h: frame.h, data: frame.data }, [frame.data.buffer]);
  if (!r.ok) { toast((label ? label + ': ' : '') + r.error, 3500); return null; }
  const img = await grayToJpeg(r.rect);
  const x = {
    id: uid(), examId: e.id, time: Date.now(), label: label || '',
    sbd: r.sbd, made: r.made, answers: r.answers, read: structuredClone(r.answers), readMade: r.made, readSbd: r.sbd,
    flags: r.flags, regions: r.regions, sharp: r.sharp, img, reviewed: false,
  };
  applyScore(x, e);
  await sheets.put(x);
  e.count = (e.count || 0) + 1; await exams.put(e);
  showLast(x, lastBox);
  return x;
}

function grayToJpeg({ w, h: hh, data }) {
  const c = new OffscreenCanvas(w, hh);
  const g = c.getContext('2d');
  const id = g.createImageData(w, hh);
  for (let i = 0, j = 0; i < data.length; i++, j += 4) { id.data[j] = id.data[j + 1] = id.data[j + 2] = data[i]; id.data[j + 3] = 255; }
  g.putImageData(id, 0, 0);
  return c.convertToBlob({ type: 'image/jpeg', quality: 0.75 });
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

// Chỉ tính các chỗ cần xem thuộc những câu đang dùng trong Cài đặt.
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
  put(body, 
    h('div', { class: 'row' }, h('span', {}, `${list.length} bài`, nReview ? h('b', { class: 'warnText' }, ` · ${nReview} bài cần xem lại`) : ''),
      h('button', { class: 'primary', onclick: () => exportXlsx(e, list), disabled: !list.length }, 'Xuất Excel')),
    Object.values(seen).some((v) => v > 1) ? h('div', { class: 'warn' }, 'Có số báo danh bị trùng. Có thể một phiếu được chụp hai lần, hoặc học sinh tô nhầm số báo danh.') : null,
    list.length ? h('table', { class: 'results' },
      h('thead', {}, h('tr', {}, ['#', 'SBD', 'Mã đề', 'P1', 'P2', 'P3', 'Tổng', ''].map((t) => h('th', {}, t)))),
      h('tbody', {}, list.map((x, i) => h('tr', { class: x.status, onclick: () => { location.hash = `#/sheet/${x.id}`; } },
        h('td', {}, i + 1), h('td', {}, x.sbd, dup(x) ? h('span', { class: 'warnText' }, ' trùng') : null), h('td', {}, x.made),
        h('td', {}, x.score ? fmt(x.score.p1) : ''), h('td', {}, x.score ? fmt(x.score.p2) : ''), h('td', {}, x.score ? fmt(x.score.p3) : ''),
        h('td', {}, h('b', {}, x.score ? fmt(x.score.total) : '?')),
        h('td', { class: 'st' }, x.status === 'ok' ? '✓' : '!'))))) : h('p', { class: 'muted' }, 'Chưa chấm bài nào.'),
  );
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

// ------------------------------------------------------------------ một phiếu: xem lại và sửa

async function sheetPage(id, app) {
  const x = await sheets.get(id);
  if (!x) { location.hash = '#/'; return; }
  const e = await exams.get(x.examId);
  const bmp = await createImageBitmap(x.img);
  const s = e.settings;
  const n = counts(s);
  const crop = (k) => {
    const r = x.regions[k];
    const c = h('canvas', { class: 'crop' });
    if (!r) return c;
    const sc = Math.min(2, 560 / r.w);
    c.width = Math.round(r.w * sc); c.height = Math.round(r.h * sc);
    c.getContext('2d').drawImage(bmp, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
    return c;
  };
  const save = async () => { applyScore(x, e); await sheets.put(x); render(); };

  const head = h('div');
  const main = h('div');
  put(app, h('header', { class: 'bar' }, h('a', { href: `#/exam/${e.id}/ketqua`, class: 'back' }, '‹'), h('h2', {}, `Phiếu SBD ${x.sbd}`)), head, main);

  function render() {
    head.innerHTML = ''; main.innerHTML = '';
    const key = e.keys[x.made];
    put(head, h('div', { class: `result ${x.status}` },
      h('div', {}, h('span', {}, 'SBD ', h('b', {}, x.sbd)), h('span', {}, 'Mã đề ', h('b', {}, x.made))),
      h('div', { class: 'score' }, x.score ? fmt(x.score.total) : '?'),
      h('div', { class: 'st' }, statusText(x)),
      x.score ? h('div', { class: 'muted' }, `P1 ${fmt(x.score.p1)} · P2 ${fmt(x.score.p2)} · P3 ${fmt(x.score.p3)}`) : null));

    // Mã đề và SBD luôn hiện kèm ảnh để thầy đối chiếu.
    const codes = Object.keys(e.keys).sort();
    put(main, h('div', { class: 'item' + (!key ? ' bad' : '') },
      h('div', { class: 'row' }, h('b', {}, 'Mã đề'), !key ? h('span', { class: 'warnText' }, statusText(x)) : null),
      crop('made'),
      h('div', { class: 'row' },
        h('input', { value: x.made, inputmode: 'numeric', maxlength: 4, class: 'code', onchange: (ev) => { x.made = ev.target.value.trim(); save(); } }),
        codes.length ? h('select', { onchange: (ev) => { if (ev.target.value) { x.made = ev.target.value; save(); } } },
          h('option', { value: '' }, 'Chọn mã đề…'), codes.map((c) => h('option', { value: c, selected: c === x.made }, c))) : null)));
    put(main, h('div', { class: 'item' },
      h('b', {}, 'Số báo danh'), crop('sbd'),
      h('input', { value: x.sbd, inputmode: 'numeric', class: 'code', onchange: (ev) => { x.sbd = ev.target.value.trim(); save(); } })));

    const act = activeFlags(x, s);
    const flagged = new Set(act.filter((f) => f.q != null).map((f) => `${f.part}:${f.q}`));
    if (x.flags.some((f) => f.part === 'photo')) put(main, h('div', { class: 'warn' }, 'Ảnh mờ, nên chụp lại phiếu này cho chắc.'));
    const list = act.filter((f) => f.q != null);
    if (list.length) {
      put(main, h('h3', {}, x.reviewed ? 'Các chỗ đã xem lại' : `Cần xem lại ${list.length} chỗ`));
      const done = new Set();
      for (const f of list) {
        const k = `${f.part}:${f.q}`;
        if (done.has(k)) continue; done.add(k);
        put(main, questionEditor(f.part, f.q, list.filter((g) => `${g.part}:${g.q}` === k).map((g) => g.reason)));
      }
      if (!x.reviewed) put(main, h('button', { class: 'primary big', onclick: () => { x.reviewed = true; save(); toast('Đã xác nhận phiếu'); } }, 'Đã xem, xác nhận điểm'));
    }

    put(main, h('details', {}, h('summary', {}, 'Xem và sửa mọi câu'),
      ...['p1', 'p2', 'p3'].flatMap((p) => Array.from({ length: n[p] }, (_, q) => (flagged.has(`${p}:${q}`) ? null : questionEditor(p, q, []))))));
    put(main, h('details', {}, h('summary', {}, 'Ảnh phiếu đã nắn'), h('img', { src: URL.createObjectURL(x.img), class: 'full' })));
    put(main, h('button', { class: 'danger', onclick: async () => {
      if (!confirm('Xoá phiếu này?')) return;
      await sheets.del(x.id); e.count = Math.max(0, (e.count || 1) - 1); await exams.put(e);
      location.hash = `#/exam/${e.id}/ketqua`;
    } }, 'Xoá phiếu'));
  }

  function questionEditor(part, q, reasons) {
    const key = e.keys[x.made];
    const box = h('div', { class: 'item' + (reasons.length ? ' flag' : '') });
    const label = part === 'p1' ? `Phần 1, câu ${q + 1}` : part === 'p2' ? `Phần 2, câu ${q + 1}` : `Phần 3, câu ${q + 1}`;
    const changed = JSON.stringify(x.answers[part][q]) !== JSON.stringify(x.read[part][q]);
    put(box, h('div', { class: 'row' }, h('b', {}, label), reasons.length ? h('span', { class: 'warnText' }, reasons[0]) : null, changed ? h('span', { class: 'muted' }, 'đã sửa') : null));
    put(box, crop(`${part}:${q}`));
    if (part === 'p1') {
      const cur = x.answers.p1[q];
      put(box, h('div', { class: 'choices' }, ['A', 'B', 'C', 'D', ''].map((v) => h('button', {
        class: (cur === v ? 'on' : '') + (key && key.p1[q] === v && v ? ' key' : ''),
        onclick: () => { x.answers.p1[q] = v; save(); },
      }, v || 'Bỏ trống'))));
    } else if (part === 'p2') {
      const cur = x.answers.p2[q] || [];
      put(box, h('div', { class: 'tf' }, ['a', 'b', 'c', 'd'].map((lt, j) => h('div', {}, h('span', {}, lt),
        ['D', 'S'].map((v) => h('button', {
          class: (cur[j] === v ? 'on' : '') + (key && key.p2[q] && key.p2[q][j] === v ? ' key' : ''),
          onclick: () => { const a = [...(x.answers.p2[q] || ['', '', '', ''])]; a[j] = a[j] === v ? '' : v; x.answers.p2[q] = a; save(); },
        }, v === 'D' ? 'Đ' : 'S'))))));
    } else {
      put(box, h('div', { class: 'row' },
        h('input', { value: x.answers.p3[q] || '', inputmode: 'decimal', class: 'code', onchange: (ev) => { x.answers.p3[q] = ev.target.value.trim().replace('.', ','); save(); } }),
        key ? h('span', { class: 'muted' }, 'Đáp án: ', key.p3[q] || '') : null));
    }
    return box;
  }

  render();
}
