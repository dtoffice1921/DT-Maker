// Đọc mã QR đáp án từ ảnh hoặc khung hình camera.
// Ưu tiên BarcodeDetector của trình duyệt (nhanh), không có thì dùng jsQR (vendor/jsQR.js).

let detector = null;
if ('BarcodeDetector' in self) {
  try { detector = new self.BarcodeDetector({ formats: ['qr_code'] }); } catch { detector = null; }
}

// source: canvas, ImageBitmap, video hoặc img. Trả về chuỗi hoặc null.
export async function readQr(source, ctxCanvas) {
  if (detector) {
    try {
      const r = await detector.detect(source);
      if (r.length) return r[0].rawValue;
    } catch { /* thử jsQR */ }
  }
  if (!self.jsQR) return null;
  const c = ctxCanvas || document.createElement('canvas');
  const w = source.videoWidth || source.naturalWidth || source.width, h = source.videoHeight || source.naturalHeight || source.height;
  const s = Math.min(1, 1600 / Math.max(w, h));
  c.width = Math.round(w * s); c.height = Math.round(h * s);
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(source, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, c.height);
  const r = self.jsQR(d.data, d.width, d.height, { inversionAttempts: 'dontInvert' });
  if (!r) return null;
  // Giải mã UTF-8 từ byte gốc để giữ đúng chữ Đ.
  try { return new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(r.binaryData)); } catch { return r.data; }
}
