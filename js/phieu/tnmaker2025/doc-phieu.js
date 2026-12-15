// Bộ đọc phiếu TNMaker "Phiếu TLTN 2025 mã đề 4 số": đường đi từ ảnh tới kết quả.
// Chép nguyên từ js/worker.js của bản 2026-12-15-25. ĐÃ KHOÁ cùng omr.js và template.js (xem README, mục
// "Loại phiếu và bộ phiếu kiểm tra"): không sửa tệp nào trong thư mục này.
import tpl from './template.js';
import { findCorners, downscale, sharpness, readSheet, regionOf, sheetPrint } from './omr.js';

const BLUR = 12; // dưới mức này ảnh phiếu đã nắn bị xem là mờ (đo trên phiếu giả lập; chỉnh lại khi có ảnh thật)

// Khung hình xem trước: chỉ tìm 4 góc và đo độ nét.
export function detect(img) {
  const found = findCorners(img, tpl, 640);
  const ok = found && found.corners;
  // Dấu vân của phiếu trong khung, để biết đã thay phiếu mới chưa.
  const print = ok ? sheetPrint(img, found.corners, tpl) : null;
  return { found: ok ? found : null, print, sharp: sharpness(downscale(img, 640).img) };
}

// Đọc cả phiếu. hintCorners: góc camera vừa thấy ở khung xem trước (có thể null).
export function read(img, hintCorners) {
  // Tìm góc ở vài cỡ ảnh; nếu vẫn không thấy thì dùng góc camera vừa thấy ở khung xem trước.
  let found = null;
  for (const side of [900, 1200, 640]) {
    const f = findCorners(img, tpl, side);
    if (f && f.corners && (!found || f.score > found.score)) found = f;
    if (found && found.score >= 0.85) break;
  }
  if (!found && hintCorners) found = { corners: hintCorners, score: 0 };
  if (!found) return { ok: false, code: 'corners', error: 'Không thấy đủ 4 ô vuông đen ở góc phiếu' };
  // Luôn đọc đủ mọi câu trên phiếu, để đổi số câu trong Cài đặt không phải chụp lại.
  const ALL = { p1: tpl.p1.length, p2: tpl.p2.length, p3: tpl.p3.length };
  const res = readSheet(img, found.corners, tpl, ALL);
  const q = res.quality;
  if (q.markersFound < q.markersTotal * (found.score ? 0.5 : 0.7)) {
    return { ok: false, code: 'markers', error: 'Phiếu bị che, cong hoặc chụp lệch nên không khớp được các ô' };
  }
  const regions = {};
  const want = [{ part: 'made' }, { part: 'sbd' }, ...res.flags.filter((f) => f.part !== 'photo')];
  for (const f of want) {
    const k = keyOf(f);
    if (!regions[k]) regions[k] = regionOf(tpl, res.rect, f.part, f.q, f.part === 'p2' ? null : f.item, res.corr);
  }
  // Vùng cho mọi câu, để thầy có thể bấm sửa bất kỳ câu nào sau này.
  for (const p of ['p1', 'p2', 'p3']) for (let i = 0; i < ALL[p]; i++) {
    const k = keyOf({ part: p, q: i });
    if (!regions[k]) regions[k] = regionOf(tpl, res.rect, p, i, null, res.corr);
  }
  const rect = res.rect.img;
  const sharp = sharpness(rect);
  if (sharp < BLUR) res.flags.unshift({ part: 'photo', reason: 'Ảnh mờ, nên chụp lại' });
  return {
    ok: true,
    sbd: res.sbd, made: res.made, answers: res.answers, p3cols: res.p3cols, flags: res.flags, quality: res.quality,
    cornerScore: found.score, regions, sharp,
    rect: { w: rect.w, h: rect.h, data: rect.data },
  };
}

function keyOf(f) {
  return f.part === 'made' || f.part === 'sbd' ? f.part : `${f.part}:${f.q}`;
}
