// Trang thử (chỉ ở nhánh thử, không lên main): chạy DT Maker trong khung cỡ điện thoại với camera giả
// chiếu phiếu giả vẽ từ khuôn, bấm hết các bước rồi ghi kết quả. ?dung=<tên bước> dừng lại để xem màn hình.
import tpl from '../js/phieu/tnmaker2025/template.js';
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
  tpl.sbd.x.forEach((x, i) => tpl.sbd.y.forEach((y, d) => dot(x, y, a.sbd && a.sbd[i] === DG[d])));
  tpl.made.x.forEach((x, i) => tpl.made.y.forEach((y, d) => dot(x, y, a.made[i] === DG[d])));
  tpl.p1.forEach((q, i) => q.x.forEach((x, j) => dot(x, q.y, a.p1[i] === LT[j], (a.faint || []).includes(i))));
  tpl.p2.forEach((q, i) => q.forEach((it, k) => it.x.forEach((x, j) => dot(x, it.y, (a.p2[i] || '')[k] === 'DS'[j]))));
  tpl.p3.forEach((q, i) => { const v = a.p3[i] || ''; dot(q.minus.x, q.minus.y, v[0] === '-'); q.comma.x.forEach((x, j) => dot(x, q.comma.y, v[j + 1] === ',')); q.x.forEach((x, j) => q.digitsY.forEach((y, d) => dot(x, y, v[j] === DG[d]))); });
  g.fillStyle = '#333'; g.font = '30px serif'; g.fillText('PHIẾU GIẢ ĐỂ THỬ', m + 170, m + 40);
  return c;
}
const K = { p1: 'ABCDABCDABCDABCDAB', p2: ['DSDS', 'DDSS', 'SSDD', 'DSSD'], p3: ['12', '2,5', '-3', '0,75', '198', '40'] };
const key = { p1: [...K.p1], p2: K.p2.map((s) => [...s]), p3: K.p3 };
const S = [
  { made: '1201', ...K },
  { made: '1201', ...K, p1: 'BBCDABCDABCDABCDAB' },
  { made: '1202', ...K, p1: 'BBCDABCDABCDABCDAB', p2: ['DSDS', 'DDSS', 'SSDD', 'SSSD'] },
  { made: '1202', ...K, faint: [4, 9] },
  { made: '9999', ...K },
  { made: '1201', sbd: '12345678', ...K, p3: ['12', '2,5', '-3', '0,75', '198', '41'] },
  { made: '1201', sbd: '12345678', ...K, p1: 'CCCDABCDABCDABCDAB' },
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
const shoot = async (i) => { sheet = S[i].img; }; // sau "Chụp bài tiếp theo" máy phải tự chụp
const seen = () => until(() => q('.soat .rvhead'), 'màn hình bài vừa chấm');
const next = async () => { await click('Chụp bài tiếp theo'); await until(() => !q('.soat'), 'về camera'); };

async function run() {
  await load(); await new Promise((r) => { const x = w.indexedDB.open('dt-maker'); x.onsuccess = () => { const t = x.result.transaction(['exams', 'sheets'], 'readwrite'); t.objectStore('exams').clear(); t.objectStore('sheets').clear(); t.oncomplete = () => { x.result.close(); r(); }; }; });
  await load(); await click('+ Tạo bài kiểm tra'); await until(() => q('.version'), 'cấu hình');
  const nm = q('.field input'); nm.value = 'Cuối kì 1 Vật lí 12 - Phòng 1'; nm.dispatchEvent(new w.Event('input')); await click('Lưu'); await sleep(200);
  const id1 = w.location.hash.split('/')[2];
  await new Promise((r) => { const x = w.indexedDB.open('dt-maker'); x.onsuccess = () => { const t = x.result.transaction('exams', 'readwrite'), s = t.objectStore('exams'), g = s.get(id1); g.onsuccess = () => { const e = g.result; e.keys = { 1201: key, 1202: structuredClone(key) }; e.map = { v: 2, codes: { 1201: { p1: [], p2: [], p3: [] } } }; s.put(e); }; t.oncomplete = () => { x.result.close(); r(); }; }; });
  // 1. Tự động quét như cũ
  w.location.hash = `#/exam/${id1}/cham`; await until(() => q('.stage'), 'thẻ Chấm');
  ok(q('.autosw input').checked, 'mặc định Tự động quét bật'); await step('tu-dong-0');
  sheet = S[0].img; await click('Mở camera');
  await until(() => q('.banner:not([hidden]) .bTitle'), 'tự chụp bài 1'); ok(q('.bTitle').textContent === `${vi(want(S[0].a))} điểm`, 'tự chụp bài 1: ' + q('.bTitle').textContent);
  ok(!q('.soat'), 'tự động: không mở màn hình soát'); await step('tu-dong-1');
  await until(() => q('.banner').hidden, 'tắt bảng'); await sleep(1500); ok((await db()).sheets.length === 1, 'để yên phiếu cũ: không chấm lại');
  sheet = null; await sleep(1500); sheet = S[1].img; await until(() => /2 phiếu/.test(q('.tally').textContent), 'đổi phiếu tự chụp bài 2');
  let z = await db(); ok(z.sheets.length === 2 && z.exams[0].count === 2 && z.sheets[1].score.total === want(S[1].a), 'tự động: 2 bài, bài 2 ' + z.sheets[1].score.total); ok(!!q('.last .result'), 'tự động: thẻ bài vừa chấm như cũ');
  // 2. Sao chép
  sheet = null; await sleep(500); btn('‹').click(); await until(() => q('button.copy'), 'trang đầu'); await step('trang-dau');
  q('button.copy').click(); await until(() => q('.modal input'), 'hộp sao chép'); ok(q('.modal input').value === 'Cuối kì 1 Vật lí 12 - Phòng 2', 'tên gợi ý: ' + q('.modal input').value); await step('sao-chep');
  q('.modal input').value = 'cuối kì 1 vật lí 12 -  phòng 1'; await click('Sao chép', q('.modal')); ok(/Đã có bài tên này/.test(q('.modal .err').textContent), 'không cho trùng tên');
  q('.modal input').value = 'Cuối kì 1 Vật lí 12 - Phòng 2'; await click('Sao chép', q('.modal')); await until(() => q('.stage') && /Phòng 2/.test(q('.bar h2').textContent), 'mở bản sao');
  z = await db(); const c = z.exams[1], id2 = c.id; ok(c.count === 0 && !z.sheets.some((x) => x.examId === id2) && Object.keys(c.keys).length === 2 && !!c.map, 'bản sao: 2 mã đề, có tệp Đề gộp, chưa có bài chấm');
  // 3. Tắt tự động quét
  q('.autosw input').click(); await sleep(200); ok(!!btn('Mở camera'), 'camera phòng cũ không tự mở ở bản sao'); sheet = S[0].img; await click('Mở camera'); await sleep(4000);
  ok((await db()).sheets.length === 2 && /Bấm "Chụp ngay"/.test(q('.hint').textContent), 'tắt tự động: để yên 4 giây không tự chụp. ' + q('.hint').textContent); await step('tat-tu-dong');
  const g0 = gum; await click('Chụp ngay'); btn('Chụp ngay') && btn('Chụp ngay').click(); await seen(); ok(pts() === vi(want(S[0].a)), 'bài 1: ' + pts()); await step('soat-1');
  z = await db(); ok(z.sheets.filter((x) => x.examId === id2).length === 1 && z.exams[0].count === 2 && z.exams[1].pending, 'bấm hai lần liền chỉ lưu 1 bài, bài gốc không đổi');
  await sleep(11000); await next(); await sleep(1200); ok(gum === g0 && !q('.soat'), 'soát lâu hơn 10 giây, camera không phải xin quyền lại'); ok(!/điểm/.test(q('.body').textContent), 'màn hình camera không còn điểm bài trước');
  await shoot(2); await seen(); ok(pts() === vi(want(S[2].a)) && /Bài số 2/.test(q('.rvhead').textContent), 'bài 2: ' + pts());
  // sửa một câu: câu 1 B thành A
  q('.soat details:not([open]) summary').click(); await sleep(200); const before = pts(); const it = qa('.soat .item.q').find((x) => /Phần 1, câu 1$/.test(x.querySelector('b').textContent)); btn('A', it).click(); await until(() => pts() !== before, 'điểm đổi'); ok(pts() === vi(Math.round((want(S[2].a) + 0.25) * 100) / 100), `sửa câu 1: ${before} thành ${pts()}`);
  ok(qa('.soat details').some((x) => x.open && /mọi câu/.test(x.textContent)), 'danh sách mọi câu vẫn mở sau khi sửa'); await step('soat-sua');
  // tắt trang giữa chừng rồi mở lại
  await load(`#/exam/${id2}/cham`); await seen(); ok(/Bài số 2/.test(q('.rvhead').textContent) && !q('.autosw input').checked, 'mở lại trang: vẫn bài số 2, vẫn tắt tự động quét, điểm ' + pts());
  await next(); await until(() => /vừa chấm|Đang chờ bài/.test(q('.hint').textContent), 'camera mở lại');
  await shoot(3); await seen(); log('     bài tô nhạt: ' + q('.rvhead').innerText.replace(/\n/g, ' / ')); await step('soat-can-xem'); await next();
  z = await db(); { const l = z.sheets.filter((x) => x.examId === id2); ok(l.length === 3 && l[2].status === 'ok', 'bài cần xem lại: bấm Chụp bài tiếp theo là xác nhận, trạng thái ' + l[2].status + ', cờ ' + l[2].flags.length); }
  await shoot(4); await seen(); ok(pts() === '?', 'mã đề lạ: ' + q('.rvhead').innerText.replace(/\n/g, ' / ')); await step('soat-ma-la');
  { const s = q('.soat .item.bad select'); s.value = '1201'; s.dispatchEvent(new w.Event('change')); await until(() => pts() !== '?', 'chọn mã'); ok(pts() === vi(want(S[4].a)), 'chọn mã đề 1201: ' + pts()); } await next();
  // chụp hỏng
  cover = (g) => { g.fillStyle = '#8b7b69'; g.fillRect(100, 40, 160, 160); }; sheet = S[0].img; await sleep(1800); await click('Chụp ngay'); await until(() => q('.banner.err:not([hidden])'), 'báo lỗi'); ok(!q('.soat'), 'che góc: ' + q('.banner').innerText.replace(/\n/g, ' / ')); await step('chup-hong');
  // cùng phiếu bài 1, không có SBD
  const n0 = (await db()).sheets.length; cover = null; await until(() => q('.modal'), 'hỏi trùng'); ok(true, 'hỏi trùng: ' + q('.modal').innerText.replace(/\n+/g, ' / ')); await step('hoi-trung');
  await click('Mở bài số 1'); await seen(); ok(/Bài số 1/.test(q('.rvhead').textContent) && (await db()).sheets.length === n0, 'mở bài cũ, không thêm bài'); await next();
  await click('Chụp ngay'); await until(() => q('.modal'), 'hỏi trùng 2'); await click('Là bài khác, lưu bài số 5'); await seen(); ok(/Bài số 5/.test(q('.rvhead').textContent) && (await db()).sheets.length === n0 + 1, 'lưu thành bài mới'); await next();
  // trùng SBD
  await shoot(5); await seen(); const p6 = pts(); await next(); await shoot(6); await until(() => q('.modal'), 'hỏi trùng SBD'); log('     ' + q('.modal').innerText.replace(/\n+/g, ' / ')); await click('Là bài khác, lưu bài số 7'); await seen(); ok(p6 === vi(want(S[5].a)) && pts() === vi(want(S[6].a)), `trùng SBD: hai bài riêng ${p6} và ${pts()}`);
  // chụp lại
  sheet = S[1].img; await click('Chụp lại'); await until(() => q('.redo:not([hidden])'), 'thanh chụp lại'); await sleep(3500); ok(!q('.soat') && !q('.modal'), 'Chụp lại: chờ thầy bấm, không tự chụp'); await step('chup-lai'); const n1 = (await db()).sheets.length; await click('Chụp ngay'); await seen(); ok(/Bài số 7/.test(q('.rvhead').textContent) && pts() === vi(want(S[1].a)) && (await db()).sheets.length === n1, 'chụp lại bài số 7: thay đúng bài đó, ' + pts());
  btn('‹', q('.soat')).click(); await until(() => !q('.soat'), 'đóng'); ok(q('.tally').textContent === 'Đã chấm 7 bài.', q('.tally').textContent); await click('Mở lại bài vừa chấm'); await seen(); await click('Xoá phiếu', q('.soat')); await until(() => !q('.soat'), 'xoá'); ok(q('.tally').textContent === 'Đã chấm 6 bài.', 'xoá phiếu: ' + q('.tally').textContent);
  // bài gốc
  z = await db(); ok(z.exams[0].count === 2 && z.sheets.filter((x) => x.examId === id1).length === 2 && !z.exams[0].manual, 'Phòng 1 vẫn 2 bài, vẫn tự động quét');
  btn('Kết quả').click(); await until(() => q('table.results'), 'kết quả'); ok(qa('.results tbody tr').length === 6, 'thẻ Kết quả Phòng 2: 6 bài'); await step('ket-qua');
  // bật lại tự động
  btn('Chấm').click(); await until(() => q('.stage'), 'chấm'); q('.autosw input').click(); await sleep(200); if (btn('Mở camera')) btn('Mở camera').click(); sheet = null; await sleep(1500); sheet = S[3].img; await until(() => q('.banner:not([hidden])'), 'bật lại tự động'); ok(!q('.soat'), 'bật lại: tự chụp, không mở màn hình soát');
  log(bad ? `XONG, ${bad} chỗ SAI` : 'XONG, ĐẠT HẾT');
}
async function runKe() {
  await load(); const id = 'ke1';
  await new Promise((r) => { const x = w.indexedDB.open('dt-maker'); x.onsuccess = () => { const t = x.result.transaction(['exams', 'sheets'], 'readwrite'), E = t.objectStore('exams'); E.clear(); t.objectStore('sheets').clear();
    E.put({ id, name: 'Cuối kì 1 Vật lí 12 - Phòng 1', created: 1, rule: 2, form: 'tnmaker2025', settings: defaultSettings(), keys: { 1201: key, 1202: structuredClone(key) }, count: 0, manual: true }); t.oncomplete = () => { x.result.close(); r(); }; }; });
  const N = async () => (await db()).sheets.length, hint = () => q('.hint').textContent;
  const auto = async (i, s, ms) => { const t = Date.now(); await until(() => q('.soat .rvhead') || q('.modal'), s, ms); ok(!q('.modal') && pts() === vi(want(S[i].a)), `${s}: tự chụp sau ${((Date.now() - t) / 1000).toFixed(1)} giây, ${q('.soat') ? pts() : 'có hộp hỏi'}`); };
  const still = async (ms, s, k) => { const n0 = await N(); const hs = new Set(); for (let t = Date.now(); Date.now() - t < ms;) { hs.add(hint()); if (q('.soat') || q('.modal') || !q('.banner').hidden) break; await sleep(100); } ok(!q('.soat') && !q('.modal') && q('.banner').hidden && await N() === n0 && (!k || k.test(hint())), `${s}. Dòng báo: ${[...hs].join(' | ')}`); };
  await load(`#/exam/${id}/cham`); await until(() => q('.stage'), 'thẻ Chấm');
  sheet = S[0].img; await click('Mở camera'); await still(3500, 'bài đầu: chưa bấm thì không tự chụp', /Bấm "Chụp ngay"/);
  await click('Chụp ngay'); await auto(0, 'bài 1 bấm tay');
  // tờ cũ còn đó, thầy đã ghi điểm lên
  cover = (g) => { g.fillStyle = '#c1121f'; g.font = 'bold 90px serif'; g.fillText('8,75', 900, 160); }; await sleep(300); await next();
  await still(7000, 'tờ cũ còn trong khung, có ghi điểm: không chụp lại', /vừa chấm/); await step('to-cu');
  cover = (g) => { g.fillStyle = '#c9a07a'; g.fillRect(260, 900, 300, 420); }; await still(5000, 'tay che lên tờ cũ: không chụp', /vừa chấm/); cover = null;
  sheet = S[1].img; await auto(1, 'đổi tờ khác một câu, đặt đúng chỗ cũ');
  // đang soát thì đổi tờ: không chụp; bấm là chụp ngay
  sheet = S[2].img; let n = await N(); await sleep(4000); ok(await N() === n && /Bài số 2/.test(q('.rvhead').textContent), 'đang soát mà đổi tờ: không tự chụp'); await step('soat');
  await click('Chụp bài tiếp theo'); await until(() => !q('.soat'), 'về camera'); await auto(2, 'tờ mới đã nằm sẵn'); ok(await N() === n + 1, 'mỗi lần bấm chỉ chụp một bài');
  // chưa có tờ nào
  sheet = null; await sleep(300); await next(); await still(3500, 'chưa có tờ nào', /Đang chờ bài tiếp theo/); await step('cho'); sheet = S[5].img; await auto(5, 'đưa tờ mới vào');
  // hai em làm giống hệt nhau
  await next(); await sleep(1500); sheet = null; await sleep(1200); sheet = S[5].img; await still(5000, 'tờ đọc ra giống hệt: chờ', /vừa chấm/); await click('Chụp ngay'); await until(() => q('.modal'), 'hỏi trùng'); await click('Là bài khác, lưu bài số 5'); await seen(); ok(await N() === 5, 'Chụp ngay lưu được tờ giống hệt');
  // bấm Chụp ngay khi đang chờ, đúng lúc máy cũng đang tự chụp
  sheet = null; await sleep(300); await next(); await sleep(600); sheet = S[1].img; await sleep(250); await click('Chụp ngay'); await until(() => q('.modal') || q('.soat .rvhead'), 'chụp ngay khi chờ'); if (q('.modal')) await click(btn('Là bài khác, lưu bài số 6') ? 'Là bài khác, lưu bài số 6' : 'Mở bài số 2'); await seen(); ok(await N() === 6, 'Chụp ngay lúc đang chờ: một bài, ' + pts());
  // khoá máy, thoát ra
  await next(); await sleep(800); await load(`#/exam/${id}/cham`); await until(() => q('.stage'), 'mở lại'); await click('Mở camera'); await still(5000, 'đang chờ thì tắt trang, mở lại: tờ cũ vẫn không chụp', /vừa chấm/);
  streams.forEach((s) => s.getTracks().forEach((t) => t.stop())); await sleep(500); btn('Kết quả').click(); await until(() => q('table.results'), 'kết quả'); btn('Chấm').click(); await until(() => q('.stage'), 'chấm'); if (btn('Mở camera')) btn('Mở camera').click(); await still(3500, 'camera bị ngắt, mở lại: vẫn chờ', /vừa chấm/);
  sheet = S[3].img; await until(() => q('.soat .rvhead') || q('.modal'), 'tờ kế sau khi mở lại'); ok(!q('.modal') && await N() === 7, 'mở lại xong vẫn tự chụp tờ kế: ' + pts());
  // mở lại bài vừa chấm trong lúc chờ
  await next(); await sleep(500); await click('Mở lại bài vừa chấm'); await seen(); ok(/Bài số 7/.test(q('.rvhead').textContent), 'đang chờ, mở lại bài vừa chấm'); btn('‹', q('.soat')).click(); await until(() => !q('.soat'), 'đóng'); sheet = S[6].img; await still(3500, 'đã thôi chờ: phải bấm mới chụp', /Bấm "Chụp ngay"/);
  // chụp lại
  await click('Chụp ngay'); await click('Là bài khác, lưu bài số 8'); await seen(); // cùng số báo danh với bài 4
  sheet = S[4].img; await click('Chụp lại'); await until(() => q('.redo:not([hidden])'), 'thanh chụp lại'); await still(3500, 'Chụp lại: chờ thầy bấm'); await click('Chụp ngay'); await seen(); ok(await N() === 8, 'chụp lại thay đúng bài số 8');
  // tự động quét như cũ
  await next(); q('.autosw input').click(); sheet = null; await sleep(1500); sheet = S[2].img; await until(() => q('.banner:not([hidden])') || q('.modal'), 'tự động'); ok(!q('.soat'), 'bật Tự động quét: chấm liên tục như cũ');
  log(bad ? `XONG, ${bad} chỗ SAI` : 'XONG, ĐẠT HẾT');
}
async function runXoa() {
  await load();
  await new Promise((r) => { const x = w.indexedDB.open('dt-maker'); x.onsuccess = () => { const t = x.result.transaction(['exams', 'sheets'], 'readwrite'), E = t.objectStore('exams'), H = t.objectStore('sheets'); E.clear(); H.clear();
    ['Cuối kì 1 Vật lí 12 - Phòng 1', 'Cuối kì 1 Vật lí 12 - Phòng 2', 'Kiểm tra cuối học kì 1 môn Vật lí khối 12 năm học 2026-2027 - Phòng thi số 03'].forEach((name, i) => { E.put({ id: 'x' + i, name, created: 10 - i, rule: 2, form: 'tnmaker2025', settings: defaultSettings(), keys: { 1201: key }, count: [2, 3, 0][i] }); for (let k = 0; k < [2, 3, 0][i]; k++) H.put({ id: `s${i}${k}`, examId: 'x' + i, time: k, flags: [], made: '1201', sbd: '--------', status: 'ok' }); });
    t.oncomplete = () => { x.result.close(); r(); }; }; });
  await load(); await until(() => qa('.cards li').length === 3, 'ba bài'); await step('ds');
  const li = (n) => qa('.cards li').find((x) => x.textContent.includes(n));
  btn('Xoá', li('Phòng 2')).click(); await until(() => q('.modal'), 'hỏi lại'); ok(/Phòng 2/.test(q('.modal').textContent) && /3 bài đã chấm/.test(q('.modal').textContent), q('.modal').innerText.replace(/\n+/g, ' / ')); await step('hoi');
  btn('Huỷ', q('.modal')).click(); await sleep(200); ok(!q('.modal') && (await db()).exams.length === 3 && qa('.cards li').length === 3, 'Huỷ: không mất gì');
  btn('Xoá', li('Phòng 2')).click(); await until(() => q('.modal'), 'hỏi lại'); const xb = btn('Xoá', q('.modal')); xb.click(); xb.click(); await until(() => qa('.cards li').length === 2, 'danh sách');
  let z = await db(); ok(z.exams.length === 2 && z.sheets.length === 2 && z.sheets.every((x) => x.examId === 'x0') && w.location.hash.length < 3, 'Xoá Phòng 2: Phòng 1 còn 2 bài, ở lại trang đầu'); await step('sau');
  btn('Sao chép', li('Phòng 1')).click(); await until(() => q('.modal input'), 'sao chép'); ok(/Phòng 2$/.test(q('.modal input').value), 'Phòng 2 đã xoá nên tên đó dùng lại được'); await click('Sao chép', q('.modal')); await until(() => q('.stage'), 'bản sao'); btn('‹').click(); await until(() => qa('.cards li').length === 3, 'về đầu');
  btn('Xoá', li('Phòng 1')).click(); await until(() => q('.modal'), 'hỏi'); btn('Xoá', q('.modal')).click(); await until(() => qa('.cards li').length === 2, 'xoá gốc'); z = await db(); ok(z.exams.some((e) => /Phòng 2$/.test(e.name) && Object.keys(e.keys).length === 1) && !z.sheets.length, 'xoá bài gốc: bản sao còn nguyên đáp án');
  btn('Xoá', li('số 03')).click(); await until(() => q('.modal'), 'hỏi'); ok(/chưa có bài chấm/.test(q('.modal').textContent), q('.modal').innerText.replace(/\n+/g, ' / ')); btn('Xoá', q('.modal')).click(); await sleep(400); btn('Xoá', li('Phòng 2')).click(); await until(() => q('.modal'), 'hỏi'); btn('Xoá', q('.modal')).click(); await until(() => /Chưa có bài kiểm tra nào/.test(d.body.textContent), 'hết bài'); ok(true, 'hết bài: trang đầu báo chưa có bài nào');
  log(bad ? `XONG, ${bad} chỗ SAI` : 'XONG, ĐẠT HẾT');
}
const go = document.createElement('button'); go.textContent = 'Bắt đầu thử'; logEl.append(go); go.onclick = () => { go.remove(); (new URLSearchParams(location.search).has('xoa') ? runXoa() : new URLSearchParams(location.search).has('ke') ? runKe() : run()).catch((e) => { if (e instanceof Stop) log('DỪNG để xem'); else { log('SAI  ' + e.message + ' ' + (e.stack || '').split('\n')[1]); log('màn hình: ' + (d && d.body.innerText.slice(0, 600))); } }); };
