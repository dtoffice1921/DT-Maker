// Cho trang chạy được trên điện thoại Android cũ, nơi WebView/Chrome chưa có vài lệnh mới.
// Tệp này nạp trước mọi tệp khác, viết bằng cú pháp cũ. Máy mới đã có sẵn các lệnh này thì không đổi gì.
(function () {
  // Trong ứng dụng DTMaker.apk: BarcodeDetector của WebView gọi Google Play Services và làm cả ứng dụng tự thoát.
  // Bỏ đi để js/qr.js dùng jsQR.
  if (window.DTMakerAndroid) delete window.BarcodeDetector;
  // Dưới Chrome 85 không đọc nổi cú pháp của trang: báo rõ thay vì để màn hình trắng.
  try { new Function('var a = null; a ||= 1; return a?.b;'); } catch (e) {
    document.addEventListener('DOMContentLoaded', function () {
      var m = /Chrome\/(\d+)/.exec(navigator.userAgent);
      document.getElementById('app').textContent = 'Máy đang dùng trình duyệt' + (m ? ' bản ' + m[1] : '') +
        ' quá cũ nên DT Maker không chạy được. Thầy cô vào CH Play, cập nhật "Android System WebView" và "Google Chrome", rồi mở lại.';
    });
    return;
  }
  // Chrome dưới 98. Trang chỉ chép dữ liệu thường (mảng, đối tượng, chữ, số).
  if (typeof window.structuredClone !== 'function') {
    window.structuredClone = function chep(v) {
      if (Array.isArray(v)) return v.map(chep);
      if (v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) {
        var o = {};
        Object.keys(v).forEach(function (k) { o[k] = chep(v[k]); });
        return o;
      }
      return v;
    };
  }
  // Chrome dưới 86.
  [Element, Document, DocumentFragment].forEach(function (K) {
    if (K.prototype.replaceChildren) return;
    K.prototype.replaceChildren = function () {
      while (this.lastChild) this.removeChild(this.lastChild);
      this.append.apply(this, arguments);
    };
  });
})();
