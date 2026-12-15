// Chạy lõi nhận diện trên các phiếu giả lập do tools/synth.py tạo ra và so với đáp án thật.
// Cách dùng: node tests/synth.test.mjs <thu-muc-anh-gia-lap>
import fs from 'node:fs';
import path from 'node:path';
import tpl from '../js/phieu/tnmaker2025/template.js';
import { processImage } from '../js/phieu/tnmaker2025/omr.js';

const dir = process.argv[2];
if (!dir) { console.error('Thiếu thư mục ảnh giả lập'); process.exit(2); }
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
let qTotal = 0, qWrongUnflagged = 0, qFlagged = 0, qWrongFlagged = 0, sheetFail = 0, idWrong = 0;
const t0 = Date.now();
for (const f of files) {
  const meta = JSON.parse(fs.readFileSync(path.join(dir, f)));
  const data = new Uint8Array(fs.readFileSync(path.join(dir, f.replace('.json', '.gray'))));
  const t = Date.now();
  const res = processImage({ w: meta.w, h: meta.h, data }, tpl, { p1: 40, p2: 8, p3: 6 });
  const ms = Date.now() - t;
  if (!res.ok) { sheetFail++; console.log(f, 'LỖI:', res.error, res.detail && res.detail.score); continue; }
  const T = meta.truth;
  const flagged = new Set(res.flags.map((x) => `${x.part}:${x.q ?? ''}:${x.item ?? ''}`));
  const isFlag = (part, q, item) => flagged.has(`${part}:${q}:${item ?? ''}`) || (part === 'p2' && flagged.has(`p2:${q}:`));
  const errs = [];
  const check = (part, q, item, got, want) => {
    qTotal++;
    const fl = isFlag(part, q, item);
    if (fl) qFlagged++;
    if (got !== want) {
      if (fl) qWrongFlagged++; else { qWrongUnflagged++; errs.push(`${part} câu ${q + 1}${item != null ? 'abcd'[item] : ''}: đọc "${got}", đúng "${want}"`); }
    }
  };
  T.p1.forEach((w, q) => check('p1', q, null, res.answers.p1[q], w));
  T.p2.forEach((row, q) => row.forEach((w, k) => check('p2', q, k, res.answers.p2[q][k], w)));
  T.p3.forEach((w, q) => check('p3', q, null, res.answers.p3[q], w));
  if (res.sbd !== T.sbd || res.made !== T.made) { idWrong++; errs.push(`SBD ${res.sbd}/${T.sbd} mã đề ${res.made}/${T.made}`); }
  console.log(`${f} ${meta.hard ? 'khó ' : 'dễ  '} ${ms}ms dấu ${res.quality.markersFound}/${res.quality.markersTotal} cờ ${res.flags.length}` +
    (errs.length ? '  SAI: ' + errs.join('; ') : '  đúng hết'));
}
console.log('---');
console.log(`Phiếu: ${files.length}, không nhận được phiếu: ${sheetFail}, sai SBD/mã đề: ${idWrong}`);
console.log(`Câu/ý: ${qTotal}, cần xem lại: ${qFlagged} (${(100 * qFlagged / qTotal).toFixed(1)}%), sai nhưng đã gắn cờ: ${qWrongFlagged}, SAI KHÔNG GẮN CỜ: ${qWrongUnflagged}`);
console.log(`Thời gian: ${((Date.now() - t0) / files.length).toFixed(0)} ms/phiếu`);
process.exit(qWrongUnflagged || sheetFail || idWrong ? 1 : 0);
