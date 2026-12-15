// Đặt số phiên bản mới cho cả trang, version.json và sw.js (để máy đã cài tự lên bản mới).
// Chạy: node tools/bump-version.mjs            -> lấy ngày hôm nay và số thứ tự kế tiếp
//       node tools/bump-version.mjs 2027-01-05-1
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';

// Trước khi lên bản mới: kiểm thử nhanh và đọc lại cả bộ phiếu kiểm tra (ảnh phiếu thật).
// Chỉ cần một câu khác kết quả đã khoá là dừng, không đặt số phiên bản mới.
for (const cmd of [['tests/run-all.mjs'], ['tools/kiem-tra-phieu.mjs']]) {
  const r = spawnSync(process.execPath, cmd, { stdio: 'inherit' });
  if (r.status !== 0) { console.error(`\nDỪNG: ${cmd[0]} không đạt, không lên bản mới.`); process.exit(1); }
}
const cur = /VERSION = '([^']+)'/.exec(fs.readFileSync('js/version.js', 'utf8'))[1];
let next = process.argv[2];
if (!next) {
  const d = new Date().toISOString().slice(0, 10);
  const m = new RegExp(`^${d}-(\\d+)$`).exec(cur);
  next = `${d}-${m ? +m[1] + 1 : 1}`;
}
const sub = (f, re, to) => fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(re, to));
sub('js/version.js', /VERSION = '[^']+'/, `VERSION = '${next}'`);
sub('sw.js', /const VERSION = '[^']+'/, `const VERSION = '${next}'`);
fs.writeFileSync('version.json', JSON.stringify({ version: next }) + '\n');
console.log(cur, '->', next);
