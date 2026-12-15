// Bộ đọc phiếu đã khoá: mọi tệp trong thư mục của loại phiếu phải giữ đúng nội dung đã khoá.
// Phiếu TNMaker (tnmaker2025) khoá theo bản 2026-12-15-25, khi thầy đã xác nhận đọc đúng cả phiếu tẩy
// xoá nhiều và phiếu giấy cong. Sửa cách đọc loại phiếu này chỉ khi chính thầy yêu cầu, rồi phải chạy
// bộ phiếu kiểm tra (node tools/kiem-tra-phieu.mjs) và cập nhật tests/khoa-phieu.json.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = new URL('..', import.meta.url).pathname;
const lock = JSON.parse(fs.readFileSync(path.join(root, 'tests/khoa-phieu.json'), 'utf8'));
for (const [form, files] of Object.entries(lock.phieu)) {
  const dir = path.join(root, 'js/phieu', form);
  const have = fs.readdirSync(dir).sort();
  assert.deepEqual(have, Object.keys(files).sort(), `Bộ đọc phiếu ${form} đã khoá: không thêm hay bớt tệp trong js/phieu/${form}`);
  for (const [f, sha] of Object.entries(files)) {
    const got = crypto.createHash('sha256').update(fs.readFileSync(path.join(dir, f))).digest('hex');
    assert.equal(got, sha, `Bộ đọc phiếu ${form} đã khoá (${lock.ghiChu[form]}): js/phieu/${form}/${f} đã bị sửa`);
  }
}
console.log('khoá bộ đọc phiếu: OK', Object.keys(lock.phieu).join(', '));
