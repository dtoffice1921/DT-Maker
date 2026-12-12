// Camera điện thoại: xem trước, tìm 4 dấu góc liên tục và tự chụp khi phiếu đứng yên.

export class SheetCamera {
  constructor(video, overlay, worker, { onCapture, onHint }) {
    this.video = video;
    this.overlay = overlay;
    this.worker = worker;
    this.onCapture = onCapture;
    this.onHint = onHint || (() => {});
    this.small = document.createElement('canvas');
    this.full = document.createElement('canvas');
    this.running = false;
    this.busy = false;
    this.history = [];
    this.armed = true; // chỉ chụp lại sau khi phiếu cũ đã rời khung
    this.lostSince = 0;
    this.pauseUntil = 0;
    this.fails = 0;
    this.seq = 0;
  }

  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1920 } },
    });
    this.video.srcObject = this.stream;
    await this.video.play();
    this.running = true;
    this.loop();
  }

  stop() {
    this.running = false;
    if (this.stream) this.stream.getTracks().forEach((t) => t.stop());
    this.stream = null;
  }

  async torch(on) {
    const t = this.stream && this.stream.getVideoTracks()[0];
    if (!t || !t.getCapabilities || !t.getCapabilities().torch) return false;
    await t.applyConstraints({ advanced: [{ torch: on }] });
    return true;
  }

  grayOf(canvas, w, h) {
    const g = canvas.getContext('2d', { willReadFrequently: true });
    canvas.width = w; canvas.height = h;
    g.drawImage(this.video, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data;
    const out = new Uint8Array(w * h);
    for (let i = 0, j = 0; j < out.length; i += 4, j++) out[j] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
    return out;
  }

  ask(msg, transfer) {
    return new Promise((res) => {
      const id = ++this.seq;
      const h = (e) => { if (e.data.id === id) { this.worker.removeEventListener('message', h); res(e.data); } };
      this.worker.addEventListener('message', h);
      this.worker.postMessage({ ...msg, id }, transfer);
    });
  }

  async loop() {
    while (this.running) {
      const vw = this.video.videoWidth, vh = this.video.videoHeight;
      if (!vw || this.busy || Date.now() < this.pauseUntil) { await sleep(120); continue; }
      const s = 640 / Math.max(vw, vh);
      const w = Math.round(vw * s), h = Math.round(vh * s);
      const data = this.grayOf(this.small, w, h);
      const r = await this.ask({ type: 'detect', w, h, data }, [data.buffer]);
      if (!this.running) break;
      if (this.busy || Date.now() < this.pauseUntil) continue;
      this.draw(r.found ? r.found.corners : null, w, h);
      const now = Date.now();
      if (!r.found) {
        this.history = [];
        if (!this.lostSince) this.lostSince = now;
        // Chỉ coi là phiếu mới khi phiếu cũ đã rời khung hơn 1 giây.
        if (now - this.lostSince > 1000) this.armed = true;
        this.onHint(this.armed ? 'Đưa cả phiếu vào khung, thấy đủ 4 ô vuông đen ở góc' : 'Đã chấm phiếu này. Lấy phiếu ra, đặt phiếu tiếp theo vào');
        await sleep(60);
        continue;
      }
      this.lostSince = 0;
      const c = r.found.corners;
      this.history.push(c);
      if (this.history.length > 4) this.history.shift();
      const stable = this.history.length === 4 && this.history.every((p) => moved(p, c) < 0.01 * Math.max(w, h));
      if (!this.armed) { this.onHint('Đã chấm phiếu này. Lấy phiếu ra, đặt phiếu tiếp theo vào'); continue; }
      if (!stable) { this.onHint('Giữ yên điện thoại…'); continue; }
      this.history = [];
      const hint = c.map(([x, y]) => [x / w, y / h]); // góc theo tỉ lệ khung hình, để luồng đọc dùng khi cần
      const ok = await this.capture(hint);
      if (ok === 'retry') {
        // Chưa đọc được: thử lại ngay ở lần phiếu đứng yên kế tiếp, tối đa 3 lần rồi mới báo lỗi.
        this.fails = (this.fails || 0) + 1;
        if (this.fails < 3) { this.onHint('Chưa rõ, đang thử lại… giữ yên'); continue; }
      }
      this.fails = 0;
      // Lỗi thì vẫn chờ để tự chụp lại phiếu đó sau khi thầy đọc thông báo; chấm xong thì chờ phiếu mới.
      if (ok !== 'error') this.armed = false;
    }
  }

  // Tạm dừng tự chụp (để thầy kịp đọc kết quả).
  pause(ms) { this.pauseUntil = Date.now() + ms; this.history = []; }

  // Chụp khung hình ở độ phân giải đầy đủ và gửi đi nhận diện.
  async capture(hint) {
    this.busy = true;
    try {
      const vw = this.video.videoWidth, vh = this.video.videoHeight;
      const s = Math.min(1, 2400 / Math.max(vw, vh));
      const w = Math.round(vw * s), h = Math.round(vh * s);
      const data = this.grayOf(this.full, w, h);
      this.onHint('Đang đọc phiếu…');
      const corners = hint ? hint.map(([x, y]) => [x * w, y * h]) : null;
      return await this.onCapture({ w, h, data, corners, final: !hint || (this.fails || 0) >= 2 });
    } finally {
      this.busy = false;
    }
  }

  draw(corners, w, h) {
    const o = this.overlay;
    const rect = this.video.getBoundingClientRect();
    o.width = rect.width; o.height = rect.height;
    const g = o.getContext('2d');
    g.clearRect(0, 0, o.width, o.height);
    if (!corners) return;
    // video hiển thị kiểu "contain"
    const sc = Math.min(rect.width / w, rect.height / h);
    const ox = (rect.width - w * sc) / 2, oy = (rect.height - h * sc) / 2;
    g.lineWidth = 4;
    g.strokeStyle = this.armed ? '#22c55e' : '#94a3b8';
    g.beginPath();
    corners.forEach(([x, y], i) => (i ? g.lineTo : g.moveTo).call(g, ox + x * sc, oy + y * sc));
    g.closePath();
    g.stroke();
  }
}

function moved(a, b) {
  let m = 0;
  for (let i = 0; i < 4; i++) m = Math.max(m, Math.hypot(a[i][0] - b[i][0], a[i][1] - b[i][1]));
  return m;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
