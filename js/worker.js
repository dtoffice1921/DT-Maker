// Luồng phụ: nhận diện phiếu để màn hình không bị đứng. Mỗi loại phiếu có bộ đọc riêng trong js/phieu/.
import { formById } from './phieu/index.js';
import { smooth, average } from './chupthem.js';

self.onmessage = (e) => {
  const m = e.data;
  if (m.type === 'ping') { self.postMessage({ id: m.id, type: 'ping' }); return; } // báo đã nạp xong
  try {
    const form = formById(m.form);
    // 'merge': đọc ảnh gộp từ nhiều lần chụp cùng một phiếu; loc: số lượt lọc nhiễu trước khi đọc (mặc định không lọc).
    let img = m.type === 'merge' ? average(m.rects) : { w: m.w, h: m.h, data: m.data };
    if (m.loc) img = smooth(img, m.loc);
    if (m.type === 'detect') {
      self.postMessage({ id: m.id, type: 'detect', ...form.detect(img) });
    } else if (m.type === 'process' || m.type === 'merge') {
      const r = form.read(img, m.corners || null);
      if (!r.ok) { self.postMessage({ id: m.id, type: 'process', ...r }); return; }
      self.postMessage({ id: m.id, type: 'process', ...r }, [r.rect.data.buffer]);
    }
  } catch (err) {
    self.postMessage({ id: m.id, type: m.type, ok: false, error: String(err && err.message || err) });
  }
};
