// Bộ phiếu kiểm tra: đọc lại mọi ảnh phiếu thật đã chấm đúng và so với kết quả đã khoá.
// Chỉ cần một câu, một mã đề, một lời báo hay một vòng khoanh khác kết quả cũ là báo SAI và thoát mã 1:
// bản đó KHÔNG được đưa lên trang.
//
//   node tools/kiem-tra-phieu.mjs [thư-mục]          so với kết quả đã khoá
//   node tools/kiem-tra-phieu.mjs --ghi [thư-mục]    ghi kết quả cho ảnh MỚI thêm (không bao giờ ghi đè ảnh cũ)
//   node tools/kiem-tra-phieu.mjs --ghi-lai=<tiền tố> ghi lại kết quả các ảnh có tên bắt đầu bằng tiền tố,
//        chỉ khi thầy đã duyệt cách đọc mới của loại phiếu đó; không bao giờ ghi lại ảnh phiếu TNMaker (đã khoá).
//
// Thư mục mặc định: biến DTM_BO_KIEM_TRA, nếu không có thì /mnt/project-files/kiem-tra-phieu.
// Trong thư mục: anh/<tên>.png (ảnh xám 8 bit, đúng ảnh máy nhận), ket-qua/<tên>.json (kết quả đã khoá),
// bo-kiem-tra.json (mô tả từng ảnh: loại phiếu, nguồn). Ảnh phiếu có tên học sinh nên KHÔNG để trong kho mã.
//
// Máy đọc đúng đường đi của trang: gửi ảnh vào js/worker.js (như khi chụp và khi bấm "Đọc lại phiếu"),
// rồi đo vòng khoanh trên ảnh đã nắn như thẻ "Ảnh cả phiếu".
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { readGrayPng } from './png-gray.mjs';

const args = process.argv.slice(2);
const write = args.includes('--ghi');
const reArg = args.find((a) => a.startsWith('--ghi-lai='));
const rewrite = reArg ? reArg.slice('--ghi-lai='.length) : null;
if (rewrite === '') { console.error('--ghi-lai cần tiền tố tên ảnh'); process.exit(2); }
const dir = args.find((a) => !a.startsWith('--')) || process.env.DTM_BO_KIEM_TRA || '/mnt/project-files/kiem-tra-phieu';
if (!fs.existsSync(path.join(dir, 'anh'))) {
  console.error(`Không thấy bộ phiếu kiểm tra ở ${dir}. Không được đưa bản mới lên khi chưa chạy bộ này.`);
  process.exit(2);
}
const manifestPath = path.join(dir, 'bo-kiem-tra.json');
const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : { phieu: {} };

// Chạy js/worker.js ngay trong Node.
let reply = null;
globalThis.self = { postMessage: (m) => { reply = m; } };
await import('../js/worker.js');
const { formById, DEFAULT_FORM } = await import('../js/phieu/index.js');

function ask(msg) {
  reply = null;
  self.onmessage({ data: msg });
  return reply;
}

const r4 = (x) => (typeof x === 'number' ? Math.round(x * 1e4) / 1e4 : x);
const round = (v) => JSON.parse(JSON.stringify(v, (k, x) => r4(x)));
const hash = (a) => crypto.createHash('sha256').update(a).digest('hex').slice(0, 24);

function readOne(file, formId) {
  const g = readGrayPng(fs.readFileSync(file));
  const form = formById(formId);
  const out = {};
  const p = ask({ type: 'process', id: 1, form: formId, w: g.w, h: g.h, data: new Uint8Array(g.data) });
  if (p.ok) {
    const { rect, id, type, ...rest } = p;
    out.process = { ...round(rest), rect: { w: rect.w, h: rect.h, sha: hash(rect.data) } };
    // Vòng khoanh và ô Điểm trên ảnh đã nắn (thẻ "Ảnh cả phiếu").
    const corr = form.sheetCorrection(rect);
    const pos = form.bubbleCenters(rect.w, rect.h, form.LIMITS, corr);
    out.khoanh = { sha: hash(JSON.stringify(round(pos))), r: r4(pos.r), name: form.nameRegion(rect.w, rect.h), score: form.scoreRegion(rect.w, rect.h) };
  } else {
    const { id, type, ...rest } = p;
    out.process = rest;
  }
  const d = ask({ type: 'detect', id: 2, form: formId, w: g.w, h: g.h, data: new Uint8Array(g.data) });
  const { id, type, ...det } = d;
  out.detect = round(det);
  return out;
}

// So hai kết quả, trả về danh sách chỗ khác (đường dẫn: cũ -> mới).
function diff(a, b, at = '') {
  if (JSON.stringify(a) === JSON.stringify(b)) return [];
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])];
    return keys.flatMap((k) => diff(a[k], b[k], at ? `${at}.${k}` : k));
  }
  return [`${at}: ${JSON.stringify(a)} -> ${JSON.stringify(b)}`];
}

const files = fs.readdirSync(path.join(dir, 'anh')).filter((f) => f.endsWith('.png')).sort();
if (!files.length) { console.error(`Bộ phiếu kiểm tra ở ${dir} không có ảnh nào.`); process.exit(2); }
fs.mkdirSync(path.join(dir, 'ket-qua'), { recursive: true });
let bad = 0, added = 0, same = 0, missing = 0;
const t0 = Date.now();
for (const f of files) {
  const name = f.replace(/\.png$/, '');
  const info = manifest.phieu[name] || {};
  const formId = info.loai || DEFAULT_FORM;
  const got = readOne(path.join(dir, 'anh', f), formId);
  const kq = path.join(dir, 'ket-qua', name + '.json');
  if (rewrite && name.startsWith(rewrite)) {
    if (formId === 'tnmaker2025') { console.error(`${name}: phiếu TNMaker đã khoá, không ghi lại`); process.exit(2); }
    fs.writeFileSync(kq, JSON.stringify({ loai: formId, ...got }, null, 1) + '\n');
    added++;
    console.log(`${name}: đã ghi lại kết quả (mã đề ${got.process.made ?? '-'})`);
    continue;
  }
  if (!fs.existsSync(kq)) {
    if (write) {
      fs.writeFileSync(kq, JSON.stringify({ loai: formId, ...got }, null, 1) + '\n');
      added++;
      console.log(`${name}: đã ghi kết quả (mã đề ${got.process.made ?? '-'})`);
      // Ảnh gốc xuất từ điện thoại: so với lúc điện thoại đọc và với kết quả thầy đã xác nhận (chỉ để biết).
      const pick = (o) => o && { made: o.made, sbd: o.sbd, answers: o.answers };
      for (const [k, label] of [['dienThoaiDoc', 'khác lúc điện thoại đọc'], ['thayXacNhan', 'khác chỗ thầy đã xác nhận']]) {
        if (!info[k] || !got.process.ok) continue;
        const d = diff(pick(info[k]), pick(got.process));
        if (d.length) console.log(`   ${label}: ${d.slice(0, 8).join('; ')}`);
      }
    } else { missing++; console.log(`${name}: CHƯA CÓ KẾT QUẢ KHOÁ (chạy với --ghi)`); }
    continue;
  }
  const { loai, ...want } = JSON.parse(fs.readFileSync(kq, 'utf8'));
  const d = diff(want, got);
  if (d.length) {
    bad++;
    console.log(`${name}: KHÁC ${d.length} chỗ`);
    for (const x of d.slice(0, 12)) console.log('   ' + x);
  } else same++;
}
console.log('---');
console.log(`Bộ phiếu kiểm tra: ${files.length} ảnh, giống hệt ${same}, KHÁC ${bad}, mới ghi ${added}, chưa khoá ${missing}` +
  ` (${((Date.now() - t0) / Math.max(1, files.length) / 1000).toFixed(1)} giây/ảnh)`);
if (bad || missing) {
  console.log('KHÔNG ĐẠT: không được đưa bản này lên trang.');
  process.exit(1);
}
console.log('ĐẠT: mọi phiếu đọc y hệt kết quả đã khoá.');
