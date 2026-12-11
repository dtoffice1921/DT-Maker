// Luồng phụ: nhận diện phiếu để màn hình không bị đứng.
import tpl from './template.js';
import { findCorners, downscale, sharpness, readSheet, regionOf } from './omr.js';

const BLUR = 12; // dưới mức này ảnh phiếu đã nắn bị xem là mờ (đo trên phiếu giả lập; chỉnh lại khi có ảnh thật)

self.onmessage = (e) => {
  const m = e.data;
  try {
    if (m.type === 'detect') {
      // Khung hình xem trước: chỉ tìm 4 góc và đo độ nét.
      const img = { w: m.w, h: m.h, data: m.data };
      const found = findCorners(img, tpl, 640);
      self.postMessage({ id: m.id, type: 'detect', found: found && found.corners ? found : null, sharp: sharpness(downscale(img, 640).img) });
    } else if (m.type === 'process') {
      const img = { w: m.w, h: m.h, data: m.data };
      const found = findCorners(img, tpl, 900);
      if (!found || !found.corners) {
        self.postMessage({ id: m.id, type: 'process', ok: false, error: 'Không thấy đủ 4 dấu góc của phiếu' });
        return;
      }
      // Luôn đọc đủ mọi câu trên phiếu, để đổi số câu trong Cài đặt không phải chụp lại.
      const ALL = { p1: tpl.p1.length, p2: tpl.p2.length, p3: tpl.p3.length };
      const res = readSheet(img, found.corners, tpl, ALL);
      const regions = {};
      const want = [{ part: 'made' }, { part: 'sbd' }, ...res.flags.filter((f) => f.part !== 'photo')];
      for (const f of want) {
        const k = keyOf(f);
        if (!regions[k]) regions[k] = regionOf(tpl, res.rect, f.part, f.q, f.part === 'p2' ? null : f.item);
      }
      // Vùng cho mọi câu, để thầy có thể bấm sửa bất kỳ câu nào sau này.
      for (const p of ['p1', 'p2', 'p3']) for (let i = 0; i < ALL[p]; i++) {
        const k = keyOf({ part: p, q: i });
        if (!regions[k]) regions[k] = regionOf(tpl, res.rect, p, i, null);
      }
      const rect = res.rect.img;
      const sharp = sharpness(rect);
      if (sharp < BLUR) res.flags.unshift({ part: 'photo', reason: 'Ảnh mờ, nên chụp lại' });
      self.postMessage({
        id: m.id, type: 'process', ok: true,
        sbd: res.sbd, made: res.made, answers: res.answers, flags: res.flags, quality: res.quality,
        cornerScore: found.score, regions, sharp,
        rect: { w: rect.w, h: rect.h, data: rect.data },
      }, [rect.data.buffer]);
    }
  } catch (err) {
    self.postMessage({ id: m.id, type: m.type, ok: false, error: String(err && err.message || err) });
  }
};

function keyOf(f) {
  return f.part === 'made' || f.part === 'sbd' ? f.part : `${f.part}:${f.q}`;
}
