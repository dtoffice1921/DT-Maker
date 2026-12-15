// Chạy bộ đọc phiếu Bộ GD&ĐT (js/phieu/bgd1239) trên ảnh giả lập của tools/synth_bgd.py và so với đáp án thật.
// Cách dùng: node tools/thu-gia-lap-bgd.mjs <thu-muc-anh-gia-lap>
import fs from 'node:fs';
import path from 'node:path';
import { readGrayPng } from './png-gray.mjs';
import * as form from '../js/phieu/bgd1239/index.js';

const dir = process.argv[2];
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.png')).sort();
let qTotal = 0, qWrong = 0, qFlag = 0, fail = 0;
for (const f of files) {
  const { truth, hard } = JSON.parse(fs.readFileSync(path.join(dir, f.replace('.png', '.json')), 'utf8'));
  const r = form.read(readGrayPng(fs.readFileSync(path.join(dir, f))));
  if (!r.ok) { fail++; console.log(`${f}: KHÔNG ĐỌC ĐƯỢC (${r.error})`); continue; }
  const flagged = new Set(r.flags.map((x) => `${x.part}:${x.q}`));
  const wrong = [];
  const cmp = (key, got, want) => {
    qTotal++;
    if (got !== want) { if (flagged.has(key)) qFlag++; else { qWrong++; wrong.push(`${key} ${JSON.stringify(got)}≠${JSON.stringify(want)}`); } }
  };
  truth.p1.forEach((w, i) => cmp(`p1:${i}`, r.answers.p1[i], w));
  truth.p2.forEach((w, i) => cmp(`p2:${i}`, r.answers.p2[i].join(''), w.join('')));
  truth.p3.forEach((w, i) => cmp(`p3:${i}`, r.answers.p3[i], w));
  cmp('made:undefined', r.made, truth.made);
  cmp('sbd:undefined', r.sbd, truth.sbd);
  console.log(`${f}${hard ? ' (khó)' : ''}: góc ${r.cornerScore.toFixed(2)}, dấu ${r.quality.markersFound}/${r.quality.markersTotal}, cờ ${r.flags.length}` +
    (wrong.length ? `, SAI KHÔNG BÁO: ${wrong.join('; ')}` : ''));
}
console.log(`---\n${files.length} phiếu, ${fail} không đọc được; ${qTotal} câu: sai mà không báo ${qWrong}, sai có báo để xem lại ${qFlag}`);
process.exit(fail || qWrong ? 1 : 0);
