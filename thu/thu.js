// Trang thử (chỉ ở nhánh thử, không lên main): chạy DT Maker trong khung cỡ điện thoại với camera giả
// chiếu phiếu giả vẽ từ khuôn, bấm hết các bước rồi ghi kết quả. ?dung=<tên bước> dừng lại để xem màn hình.
import tpl from '../js/phieu/tnmakerso/template.js';
import { defaultSettings, score } from '../js/scoring.js';
const stopAt = new URLSearchParams(location.search).get('dung');
const f = document.getElementById('f'), logEl = document.getElementById('log');
const log = (s) => { logEl.textContent += s + '\n'; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
const ok = (c, s) => { log((c ? 'ĐẠT  ' : 'SAI  ') + s); if (!c) bad++; };
const cam = document.createElement('canvas'); cam.width = 1440; cam.height = 1920;
const cg = cam.getContext('2d'); let sheet = null, gum = 0, tick = 0, cover = null, streams = [];
setInterval(() => { cg.fillStyle = '#8b7b69'; cg.fillRect(0, 0, 1440, 1920); if (sheet) cg.drawImage(sheet, 130, 70 + (tick = 1 - tick)); if (cover) cover(cg); }, 70);
const LT = 'ABCD', DG = '0123456789';
// Vẽ phiếu: a = { made, sbd, p1:'ABCD..', p2:['DSDS'..], p3:['12','2,5'], faint:[câu P1 tô nhạt] }
function draw(a) {
  const c = document.createElement('canvas'), W = 1080, H = W / tpl.aspect, m = 45; c.width = W + 2 * m; c.height = H + 2 * m;
  const g = c.getContext('2d'); g.fillStyle = '#f4f3ef'; g.fillRect(0, 0, c.width, c.height);
  const P = (x, y) => [m + x * W, m + y * H], R = tpl.bubbleR * W;
  g.fillStyle = '#111'; for (const k of tpl.markers) { const [x, y] = P(k.x, k.y), s = k.s * W; g.fillRect(x - s / 2, y - s / 2, s, s); }
  const dot = (x, y, on, faint) => { const [u, v] = P(x, y); g.beginPath(); g.arc(u, v, R, 0, 7); g.lineWidth = 1.4; g.strokeStyle = '#555'; g.stroke(); if (on) { g.fillStyle = faint ? '#b9b8b4' : '#3a3a3e'; g.beginPath(); g.arc(u, v, R * 0.95, 0, 7); g.fill(); } };
  for (const [t, v] of [[tpl.sbd, a.sbd], [tpl.made, a.made]]) t.x.forEach((x, i) => t.y.forEach((y, d) => {
    dot(x, y, v && v[i] === DG[d]); const [px, py] = P(x, y), cw = tpl.cell[0] * W, ch = tpl.cell[1] * W;
    if (!a.trong) { g.strokeStyle = '#333'; g.lineWidth = 2; g.strokeRect(px - cw, py - ch, 2 * cw, 2 * ch); g.fillStyle = '#222'; g.font = '600 17px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(DG[d], px, py); g.textAlign = 'start'; g.textBaseline = 'alphabetic'; }
  }));
  tpl.p1.forEach((q, i) => q.x.forEach((x, j) => dot(x, q.y, a.p1[i] === LT[j], (a.faint || []).includes(i))));
  tpl.p2.forEach((q, i) => q.forEach((it, k) => it.x.forEach((x, j) => dot(x, it.y, (a.p2[i] || '')[k] === 'DS'[j]))));
  tpl.p3.forEach((q, i) => { const v = a.p3[i] || ''; dot(q.minus.x, q.minus.y, v[0] === '-'); q.comma.x.forEach((x, j) => dot(x, q.comma.y, v[j + 1] === ',')); q.x.forEach((x, j) => q.digitsY.forEach((y, d) => dot(x, y, v[j] === DG[d]))); });
  g.fillStyle = '#333'; g.font = '30px serif'; g.fillText('PHIẾU GIẢ ĐỂ THỬ', m + 170, m + 40);
  return c;
}
const K = { p1: 'ABCDABCDABCDABCDAB', p2: ['DSDS', 'DDSS', 'SSDD', 'DSSD'], p3: ['12', '2,5', '-3', '0,75', '198', '40'] };
const key = { p1: [...K.p1], p2: K.p2.map((s) => [...s]), p3: K.p3 };
const S = [
  { made: '1201', sbd: '12260301', ...K },
  { made: '1202', sbd: '12260302', ...K, p1: 'BBCDABCDABCDABCDAB' },
  { made: '1201', sbd: '12260303', ...K, p1: 'BBCDABCDABCDABCDAB', p2: ['DSDS', 'DDSS', 'SSDD', 'SSSD'] },
  { made: '1202', sbd: '12260304', ...K, p3: ['12', '2,5', '-3', '0,75', '198', '41'] },
  { made: '1202', sbd: '12260305', ...K, trong: true },
].map((a) => ({ a, img: draw(a) }));
const want = (a) => score({ p1: [...a.p1], p2: a.p2.map((s) => [...s]), p3: a.p3 }, key, defaultSettings()).total;
const vi = (x) => String(x).replace('.', ',');

let w, d;
const q = (s) => d.querySelector(s), qa = (s) => [...d.querySelectorAll(s)];
const btn = (t, root = d) => [...root.querySelectorAll('button,a')].find((b) => b.textContent.trim() === t);
async function until(fn, what, ms = 25000) { const t = Date.now(); for (;;) { let v; try { v = fn(); } catch {} if (v) return v; if (Date.now() - t > ms) throw new Error('chờ quá lâu: ' + what); await sleep(60); } }
const click = async (t, root) => (await until(() => { const b = btn(t, root || d); return b && !b.disabled && b; }, 'nút ' + t)).click();
async function load(hash) {
  if (!hash) sessionStorage.clear(); f.src = '../index.html?t=' + Math.random() + (hash || ''); await new Promise((r) => { f.onload = r; });
  w = f.contentWindow; d = f.contentDocument; w.confirm = () => true;
  w.navigator.mediaDevices.getUserMedia = async () => { gum++; const s = cam.captureStream(12); streams.push(s); return s; };
  w.addEventListener('error', (e) => ok(false, 'lỗi trang: ' + e.message)); w.addEventListener('unhandledrejection', (e) => ok(false, 'lỗi trang: ' + (e.reason && e.reason.message || e.reason)));
  await until(() => q('#app').children.length, 'trang mở');
}
const db = () => new Promise((res) => { const r = w.indexedDB.open('dt-maker'); r.onsuccess = () => { const t = r.result.transaction(['exams', 'sheets']), a = t.objectStore('exams').getAll(), b = t.objectStore('sheets').getAll(); t.oncomplete = () => { r.result.close(); res({ exams: a.result.sort((x, y) => x.created - y.created), sheets: b.result.sort((x, y) => x.time - y.time) }); }; }; });
class Stop extends Error {}
const step = async (n) => { log('— ' + n); if ((stopAt || '').split(',').includes(n)) { await sleep(300); const b = document.createElement('button'); b.textContent = 'Tiếp sau ' + n; b.style.cssText = 'position:fixed;left:420px;bottom:20px;font-size:20px'; document.body.append(b); await new Promise((r) => { b.onclick = r; }); b.remove(); } };
const pts = () => q('.rvhead .score').textContent;
const edit = (fn) => new Promise((r) => { const x = w.indexedDB.open('dt-maker'); x.onsuccess = () => { const t = x.result.transaction(['exams', 'sheets'], 'readwrite'); fn(t.objectStore('exams'), t.objectStore('sheets')); t.oncomplete = () => { x.result.close(); r(); }; }; });
const scores = async () => (await db()).sheets.map((x) => `${x.made}/${x.sbd}/${x.score ? x.score.total : '?'}`);
const TIP = 'Đổi loại phiếu và đọc lại';
async function run() {
  const id = 'so1', mk = (o) => ({ id, name: 'Bài kiểm tra 1/1/2027', created: 1, rule: 2, form: 'tnmaker2025', settings: defaultSettings(), keys: { 1201: key, 1202: structuredClone(key) }, count: 0, ...o });
  await load(); await edit((E, X) => { E.clear(); X.clear(); E.put(mk()); });
  // 1. Chọn nhầm mẫu ô trống, tự động quét
  await load(`#/exam/${id}/cham`); await until(() => q('.stage'), 'thẻ Chấm'); sheet = S[0].img; await click('Mở camera');
  await until(() => q('.banner:not([hidden]) .bTitle'), 'tự chụp bài 1'); ok(q('.bTitle').textContent === 'Khác mẫu phiếu đang chọn' && !!btn(TIP), 'chọn nhầm mẫu: ' + q('.banner').innerText.replace(/\n/g, ' / ')); await step('nham-mau');
  sheet = null; await sleep(5500); sheet = S[1].img; await until(() => /2 phiếu/.test(q('.tally').textContent), 'bài 2', 40000);
  log('     trước khi đổi: ' + (await scores()).join('  '));
  await click(TIP); await until(() => !q('.warn button'), 'đổi xong');
  let z = await db(); ok(z.exams[0].form === 'tnmakerso' && z.sheets.length === 2, 'đã đổi loại phiếu'); ok((await scores()).join() === `1201/12260301/${want(S[0].a)},1202/12260302/${want(S[1].a)}`, 'đọc lại 2 bài: ' + (await scores()).join('  '));
  // 2. Tự động quét đúng mẫu
  sheet = null; await sleep(800); await click('Mở camera'); await sleep(1500); sheet = S[2].img; await until(() => q('.banner:not([hidden]) .bTitle'), 'bài 3'); ok(q('.bTitle').textContent === `${vi(want(S[2].a))} điểm` && !q('.warn button'), 'đúng mẫu, tự quét: ' + q('.banner').innerText.replace(/\n/g, ' / ')); await step('dung-mau');
  sheet = null; await sleep(4500); sheet = S[4].img; await until(() => /2 phiếu/.test(q('.tally').textContent), 'bài ô trống', 40000); ok((await scores())[3] === `1202/12260305/${want(S[4].a)}`, 'phiếu mẫu ô trống lẫn vào: ' + (await scores())[3]); sheet = null;
  // 3. Bài cũ đã chấm nhầm mẫu, mở thẻ Kết quả; có một câu thầy sửa tay
  w.location.hash = '#/'; await until(() => q('button.copy'), 'trang đầu');
  await edit((E, X) => { E.put({ ...z.exams[0], form: 'tnmaker2025', count: 4 }); const g = X.getAll(); g.onsuccess = () => g.result.forEach((x, i) => { x.made = x.readMade = '1*0*'; x.sbd = x.readSbd = '********'; x.score = null; x.status = 'nokey'; if (i === 1) x.answers.p1[0] = 'A'; X.put(x); }); });
  await load(`#/exam/${id}/ketqua`); await until(() => btn(TIP), 'lời nhắc ở Kết quả'); ok(true, 'Kết quả: ' + q('.warn').innerText.replace(/\n+/g, ' / ')); await step('ket-qua-nham');
  await click(TIP); await until(() => q('table.results') && !q('.warn button'), 'đọc lại'); await sleep(800); ok((await scores()).join() === `1201/12260301/${want(S[0].a)},1202/12260302/${want(S[0].a)},1201/12260303/${want(S[2].a)},1202/12260305/${want(S[4].a)}`, 'đọc lại 4 bài, giữ câu sửa tay: ' + (await scores()).join('  ')); await step('ket-qua-dung');
  q('.results tbody tr').click(); await until(() => q('canvas.sheetimg'), 'trang phiếu'); await sleep(500); await step('anh-phieu');
  // 4. Cấu hình
  w.location.hash = `#/exam/${id}/caidat`; await until(() => q('.field select'), 'cấu hình'); ok(!q('.field select').disabled && qa('.field select option').map((o) => +o.disabled).join('') === '001', 'đã có bài chấm: chỉ khoá phiếu Bộ. ' + q('.field select').selectedOptions[0].textContent); await step('cau-hinh');
  { const s = q('.field select'); s.value = 'tnmaker2025'; s.dispatchEvent(new w.Event('change')); await until(() => q('.field select') && !q('.field select').disabled && q('.field select') !== s, 'đổi xong'); z = await db(); ok(z.exams[0].form === 'tnmaker2025' && z.sheets[0].made !== '1201', 'đổi ngược trong Cấu hình thì đọc lại theo mẫu kia: ' + z.sheets[0].made); }
  // 5. Tắt tự động quét, chọn nhầm mẫu
  await edit((E, X) => { X.clear(); E.put(mk({ manual: true })); }); await load(`#/exam/${id}/cham`); await until(() => q('.stage'), 'chấm'); sheet = S[3].img; await click('Mở camera'); await sleep(2500); await click('Chụp ngay');
  await until(() => q('.soat .rvhead'), 'màn hình soát'); ok(pts() === '?' && !!btn(TIP, q('.soat')), 'chụp từng bài, nhầm mẫu: có nút đổi'); await step('soat-nham');
  await click(TIP, q('.soat')); await until(() => q('.soat .rvhead') && pts() !== '?', 'mở lại bài đang soát'); ok(pts() === vi(want(S[3].a)), 'đổi xong mở lại đúng bài đang soát: ' + pts()); await step('soat-dung');
  await click('Chụp bài tiếp theo'); await sleep(1500); sheet = S[0].img; if (btn('Mở camera')) await click('Mở camera'); await until(() => q('.soat .rvhead'), 'bài kế', 40000); ok(pts() === vi(want(S[0].a)) && /1201/.test(q('.rvhead').textContent), 'bài kế tiếp: ' + q('.rvhead').innerText.replace(/\n/g, ' / '));
  log(bad ? `XONG, ${bad} chỗ SAI` : 'XONG, ĐẠT HẾT');
}
const go = document.createElement('button'); go.textContent = 'Bắt đầu thử'; logEl.append(go);
go.onclick = () => { go.remove(); run().catch((e) => { log('SAI  DỪNG: ' + e.message + ' | ' + (d && d.body.innerText.slice(0, 400))); }); };
