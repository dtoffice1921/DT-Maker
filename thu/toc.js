// Trang đo tốc độ (chỉ ở nhánh thử, không lên main): camera giả chiếu phiếu giả, bấm như thầy, ghi mốc thời gian từng khâu.
// ?k=<số luồng chiếm máy cho mỗi nhân> giả lập máy chậm; ?lan=<số lần đo>; ?cu=<số bài đã chấm sẵn>
import tpl from '../js/phieu/tnmaker2025/template.js';
import { defaultSettings, score } from '../js/scoring.js';
const Q = new URLSearchParams(location.search), K = +(Q.get('k') || 0), LAN = +(Q.get('lan') || 3), CU = +(Q.get('cu') || 45), CO = (Q.get('chi') || '').split(',').filter(Boolean);
const f = document.getElementById('f'), logEl = document.getElementById('log');
const log = (s) => { logEl.textContent += s + '\n'; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const med = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
const W = 1440, H = 1920, LT = 'ABCD', DG = '0123456789';
const cam = document.createElement('canvas'); cam.width = W; cam.height = H; const cg = cam.getContext('2d');
let show = null, tick = 0;
setInterval(() => { tick++; if (show) cg.drawImage(show[tick % show.length], 0, 0); else { cg.fillStyle = '#8b7b69'; cg.fillRect(0, 0, W, H); } }, 70);
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const NZ = Float32Array.from({ length: 1 << 20 }, () => Math.sqrt(-2 * Math.log(rnd() || 1e-9)) * Math.cos(2 * Math.PI * rnd()));
function frames(a, sd, count) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.fillStyle = '#8b7b69'; g.fillRect(0, 0, W, H);
  const SW = 1080, SH = SW / tpl.aspect, ox = 175, oy = 115, P = (x, y) => [ox + x * SW, oy + y * SH], R = tpl.bubbleR * SW;
  g.fillStyle = '#e4e3df'; g.fillRect(ox - 45, oy - 45, SW + 90, SH + 90);
  g.fillStyle = '#222'; for (const k of tpl.markers) { const [x, y] = P(k.x, k.y), s = k.s * SW; g.fillRect(x - s / 2, y - s / 2, s, s); }
  const dot = (x, y, on, faint) => { const [u, v] = P(x, y); g.beginPath(); g.arc(u, v, R, 0, 7); g.lineWidth = 1.4; g.strokeStyle = '#666'; g.stroke(); if (on) { g.fillStyle = faint ? '#a5a4a0' : '#4a4a4e'; g.beginPath(); g.arc(u, v, R * 0.95, 0, 7); g.fill(); } };
  tpl.sbd.x.forEach((x) => tpl.sbd.y.forEach((y) => dot(x, y)));
  tpl.made.x.forEach((x, i) => tpl.made.y.forEach((y, d) => dot(x, y, a.made[i] === DG[d])));
  tpl.p1.forEach((q, i) => q.x.forEach((x, j) => dot(x, q.y, a.p1[i] === LT[j], (a.faint || []).includes(i))));
  tpl.p2.forEach((q, i) => q.forEach((it, k) => it.x.forEach((x, j) => dot(x, it.y, (a.p2[i] || '')[k] === 'DS'[j]))));
  tpl.p3.forEach((q, i) => { const v = a.p3[i] || ''; dot(q.minus.x, q.minus.y, v[0] === '-'); q.comma.x.forEach((x, j) => dot(x, q.comma.y, v[j + 1] === ',')); q.x.forEach((x, j) => q.digitsY.forEach((y, d) => dot(x, y, v[j] === DG[d]))); });
  if (!sd) return [c];
  const src = g.getImageData(0, 0, W, H);
  return Array.from({ length: count }, (_, k) => { const o = document.createElement('canvas'); o.width = W; o.height = H; const d = new ImageData(new Uint8ClampedArray(src.data), W, H); let p = k * 77777 + 13;
    for (let i = 0; i < d.data.length; i += 4) { const z = NZ[(p++ * 7) & 1048575] * sd; d.data[i] += z; d.data[i + 1] += z; d.data[i + 2] += z; } const og = o.getContext('2d'); og.putImageData(d, 0, 0); return o; });
}
const K0 = { p1: 'ABCDABCDABCDABCDAB', p2: ['DSDS', 'DDSS', 'SSDD', 'DSSD'], p3: ['12', '2,5', '-3', '0,75', '198', '40'] };
const key = { p1: [...K0.p1], p2: K0.p2.map((s) => [...s]), p3: K0.p3 };
const variant = (i) => { const p = [...K0.p1].map((_, k) => LT[(i * 3 + k * (i % 3 + 1) + (i >> 2)) % 4]); return { made: '1201', ...K0, p1: p.join(''), p3: ['12', '2,5', '-3', String(10 + i), '198', String(50 - i)] }; };
const want = (a) => String(score({ p1: [...a.p1], p2: a.p2.map((s) => [...s]), p3: a.p3 }, key, defaultSettings()).total).replace('.', ',');
let w, d, ev = [], t0 = 0;
const q = (s) => d.querySelector(s);
const btn = (t) => [...d.querySelectorAll('button,a')].find((b) => b.textContent.trim() === t);
async function until(fn, what, ms = 90000) { const t = Date.now(); for (;;) { let v; try { v = fn(); } catch {} if (v) return v; if (Date.now() - t > ms) throw new Error('chờ quá lâu: ' + what); await new Promise((r) => setTimeout(r, 8)); } }
const click = async (t) => (await until(() => { const b = btn(t); return b && !b.disabled && b; }, 'nút ' + t)).click();
const mark = (s, a, b) => ev.push([s, a, b]);
function hook() {
  const now = () => performance.now(), wp = w.Worker.prototype, pm = wp.postMessage;
  wp.postMessage = function (m, t) { const a = now(); if (m && m.id) { const l = (e) => { if (e.data.id === m.id) { this.removeEventListener('message', l); mark(m.type + (m.loc ? '+loc' : ''), a, now()); } }; this.addEventListener('message', l); } return pm.call(this, m, t); };
  const wrap = (o, n, s) => { const x = o[n]; o[n] = function (...r) { const a = now(), p = x.apply(this, r); Promise.resolve(p).then(() => mark(s, a, now()), () => {}); return p; }; };
  wrap(w.OffscreenCanvas.prototype, 'convertToBlob', 'nén ảnh'); wrap(w, 'createImageBitmap', 'mở ảnh');
  for (const [o, n, s] of [[w.IDBIndex.prototype, 'getAll', 'nạp mọi bài'], [w.IDBObjectStore.prototype, 'put', 'ghi'], [w.IDBObjectStore.prototype, 'get', 'đọc một bài']]) { const x = o[n]; o[n] = function (...r) { const a = now(), p = x.apply(this, r); p.addEventListener('success', () => mark(s, a, now())); return p; }; }
  w.AudioContext = w.webkitAudioContext = undefined;
  w.navigator.mediaDevices.getUserMedia = async () => cam.captureStream(12);
  w.addEventListener('unhandledrejection', (e) => log('LỖI TRANG ' + (e.reason && e.reason.message)));
}
const open = () => new Promise((r) => { const x = w.indexedDB.open('dt-maker'); x.onsuccess = () => r(x.result); });
async function load(hash) { const NH = +Q.get('nhan'); const iv = setInterval(() => { try { const nw = f.contentWindow; if (NH && nw.location.search && !nw.__nh) { nw.__nh = 1; Object.defineProperty(nw.navigator, 'hardwareConcurrency', { value: NH }); } } catch {} }, 1); f.src = '../index.html?t=' + Math.random() + (hash || ''); await new Promise((r) => { f.onload = r; }); clearInterval(iv); w = f.contentWindow; d = f.contentDocument; hook(); await until(() => q('#app').children.length, 'trang mở'); }
async function setup(manual, cu) {
  sessionStorage.clear(); show = null; await load(); const D = await open();
  await new Promise((r) => { const t = D.transaction(['exams', 'sheets'], 'readwrite'), E = t.objectStore('exams'), S = t.objectStore('sheets'); E.clear(); S.clear();
    E.put({ id: 'do1', name: 'Đo tốc độ', created: 1, rule: 2, form: 'tnmaker2025', settings: defaultSettings(), keys: { 1201: key }, count: cu, manual });
    const reg = {}; for (let i = 0; i < 60; i++) reg['p1:' + i] = { x: 1, y: 2, w: 3, h: 4 };
    for (let i = 0; i < cu; i++) { const b = new Uint8Array(380000); for (let j = 0; j < b.length; j += 64) b[j] = i + j; const a = { p1: Array(40).fill('A'), p2: Array(8).fill(['D', 'S', 'D', 'S']), p3: ['1', '2', '3', '4', '5', String(i)] }; S.put({ id: 'a' + String(i).padStart(4, '0'), examId: 'do1', time: i, made: '1201', readMade: '1201', sbd: '--------', readSbd: '--------', answers: a, read: a, flags: [], regions: reg, status: 'ok', score: { total: 1, p1: 1, p2: 0, p3: 0 }, img: b.buffer, imgType: 'image/jpeg' }); }
    t.oncomplete = () => { D.close(); r(); }; });
  await load('#/exam/do1/cham'); await until(() => q('.stage'), 'thẻ Chấm'); await sleep(700);
}
let vn = 0;
const newSheet = (sd) => { const a = variant(vn++); return { a, fr: frames(a, sd, 6) }; };
function parts(a, b) { // tổng thời gian có việc loại đó đang chạy, tính từ lúc bấm
  const by = {}; for (const [s, x, y] of ev) { if (y < a || x > b) continue; const o = by[s] || (by[s] = { n: 0, l: [] }); o.n++; o.l.push([Math.max(a, x), Math.min(b, y)]); }
  return Object.entries(by).map(([s, o]) => { o.l.sort((x, y) => x[0] - y[0]); let u = 0, e = a; for (const [x, y] of o.l) { if (y > e) { u += y - Math.max(x, e); e = y; } } return `${s}×${o.n} ${u.toFixed(0)}`; }).join(', ');
}
let burners = [];
const burn = (on) => { burners.forEach((x) => x.terminate()); burners = []; if (on) for (let i = 0; i < K * navigator.hardwareConcurrency; i++) burners.push(new Worker(URL.createObjectURL(new Blob(['let x=1.1;for(;;){for(let i=0;i<1e6;i++)x=Math.sqrt(x*x+i);}'], { type: 'text/javascript' })))); };
const res = {};
const add = (n, t, s, okk) => { (res[n] = res[n] || []).push(t); log(`${n}: ${t.toFixed(0)} ms ${okk ? '' : 'ĐIỂM SAI '}[${s}]`); };
const seen = () => until(() => q('.soat .rvhead') || q('.modal'), 'bài vừa chấm');
const good = (a) => !q('.modal') && q('.rvhead .score').textContent === want(a);
async function manual(name, sd, cu) {
  await setup(true, cu); let s = newSheet(sd); show = s.fr; await click('Mở camera'); await until(() => /Bấm "Chụp ngay"/.test(q('.hint').textContent), 'thấy phiếu'); burn(true); await sleep(1500);
  for (let i = 0; i < LAN; i++) { // Chụp ngay
    if (i) { btn('‹') && d.querySelector('.soat .link').click(); await until(() => !q('.soat'), 'đóng'); s = newSheet(sd); show = s.fr; await sleep(2500); }
    ev = []; const a = performance.now(); await click('Chụp ngay'); await seen(); const b = performance.now(); await sleep(150); add(`${name}, Chụp ngay`, b - a, parts(a, b), good(s.a)); await sleep(500);
  }
  for (let i = 0; i < LAN; i++) { // tờ mới đã nằm sẵn rồi mới bấm Chụp bài tiếp theo
    s = newSheet(sd); show = s.fr; await sleep(2500); ev = []; const a = performance.now(); await click('Chụp bài tiếp theo'); await until(() => !q('.soat'), 'đóng'); const c = performance.now(); await seen(); const b = performance.now(); await sleep(150); add(`${name}, Chụp bài tiếp theo (tờ mới nằm sẵn)`, b - a, `về camera ${(c - a).toFixed(0)}, ` + parts(a, b), good(s.a)); await sleep(500);
  }
  for (let i = 0; i < LAN; i++) { // bấm trước, đổi tờ sau
    await click('Chụp bài tiếp theo'); await until(() => /vừa chấm/.test(q('.hint') && q('.hint').textContent), 'thấy tờ cũ'); s = newSheet(sd); await sleep(300); show = null; await sleep(500); ev = []; const a = performance.now(); show = s.fr; await seen(); const b = performance.now(); await sleep(150); add(`${name}, đổi tờ sau khi bấm`, b - a, parts(a, b), good(s.a)); await sleep(500);
  }
  burn(false);
}
async function auto(name, sd, cu) {
  await setup(false, cu); show = null; await click('Mở camera'); await sleep(800); burn(true); await sleep(800);
  for (let i = 0; i < LAN + 1; i++) {
    const s = newSheet(sd); await until(() => q('.banner').hidden, 'bảng tắt'); await sleep(900); ev = []; const a = performance.now(); show = s.fr; await until(() => !q('.banner').hidden, 'bảng'); const b = performance.now(); await sleep(150);
    if (i) add(`${name}, Tự động quét (đổi tờ)`, b - a, parts(a, b), q('.bTitle').textContent.startsWith(want(s.a)));
  }
  burn(false);
}
async function run() {
  const { VERSION } = await import('../js/version.js'); log(`Bản ${VERSION}, ${navigator.hardwareConcurrency} nhân, chiếm máy k=${K}, giả ${Q.get('nhan') || 'không'} nhân, ${CU} bài có sẵn. ${navigator.userAgent}`);
  const all = { ro0: () => manual('Ảnh rõ, 0 bài', 0, 0), ro: () => manual(`Ảnh rõ, ${CU} bài`, 0, CU), nhieu: () => manual(`Ảnh nhiễu, ${CU} bài`, 14, CU), tdro: () => auto(`Ảnh rõ, ${CU} bài`, 0, CU), tdnhieu: () => auto(`Ảnh nhiễu, ${CU} bài`, 14, CU) };
  for (const n of CO.length ? CO : Object.keys(all)) { try { await all[n](); } catch (e) { log('LỖI ' + n + ' ' + e.message + ' màn hình: ' + d.body.innerText.slice(0, 300)); burn(false); } }
  log('--- trung vị'); for (const [n, a] of Object.entries(res)) log(`${n}: ${med(a).toFixed(0)}`); log('XONG');
}
const go = document.createElement('button'); go.textContent = 'Bắt đầu đo'; logEl.append(go); go.onclick = () => { go.remove(); run(); };
