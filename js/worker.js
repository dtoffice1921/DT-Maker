// Luồng phụ: nhận diện phiếu để màn hình không bị đứng. Mỗi loại phiếu có bộ đọc riêng trong js/phieu/.
import { formById } from './phieu/index.js';

self.onmessage = (e) => {
  const m = e.data;
  try {
    const form = formById(m.form);
    const img = { w: m.w, h: m.h, data: m.data };
    if (m.type === 'detect') {
      self.postMessage({ id: m.id, type: 'detect', ...form.detect(img) });
    } else if (m.type === 'process') {
      const r = form.read(img, m.corners || null);
      if (!r.ok) { self.postMessage({ id: m.id, type: 'process', ...r }); return; }
      self.postMessage({ id: m.id, type: 'process', ...r }, [r.rect.data.buffer]);
    }
  } catch (err) {
    self.postMessage({ id: m.id, type: m.type, ok: false, error: String(err && err.message || err) });
  }
};
