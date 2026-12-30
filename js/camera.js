// Camera điện thoại: xem trước, tìm 4 dấu góc liên tục và tự chụp khi phiếu đứng yên.
import { formById } from './phieu/index.js';

export class SheetCamera {
  constructor(video, overlay, ask, { form, auto = true, onCapture, onHint }) {
    this.form = formById(form);
    this.video = video;
    this.overlay = overlay;
    this.ask = ask;        // gửi việc cho các luồng đọc phiếu (js/luongdoc.js)
    this.onCapture = onCapture;
    this.onHint = onHint || (() => {});
    this.small = document.createElement('canvas');
    this.full = document.createElement('canvas');
    this.running = false;
    this.busy = false;
    this.auto = auto;      // false: không tự chụp, chỉ chụp khi thầy bấm "Chụp ngay"
    this.hold = false;     // đang xem bài vừa chấm: giữ camera mở nhưng không tìm phiếu
    this.once = false;     // không tự động quét, nhưng tự chụp đúng một bài kế tiếp rồi thôi
    this.fresh = true;     // từ lúc chờ bài kế tiếp (hay từ lần thấy tờ cũ gần nhất) phiếu có rời khung chưa
    this.sameAt = 0;       // lần gần nhất đọc ra đúng tờ vừa chấm còn nằm đó
    this.history = [];     // các lần thấy phiếu gần nhất: { c: 4 góc, t: lúc thấy, print: dấu vân }
    this.armed = true; // chỉ chụp lại sau khi phiếu cũ đã rời khung
    this.lostSince = 0;
    this.pauseUntil = 0;
    this.fails = 0;
    this.askedAt = 0;      // lúc bắt đầu chờ bài kế tiếp
    this.watchTo = 0;      // đang xem bài vừa chấm: tới lúc này thì thôi ngó chừng phiếu trong khung
    this.lostFrames = 0;   // số khung hình liền nhau không thấy phiếu
    this.newFrames = 0;    // số khung hình liền nhau thấy phiếu khác phiếu vừa chấm
    this.lastPrint = null; // dấu vân phiếu vừa chấm
    this.seen = null;      // phiếu thấy gần nhất trong khung xem trước
  }

  async start() {
    // Dùng lại camera vừa tắt khi chuyển thẻ (nếu còn), để iPhone không hỏi quyền camera lần nữa.
    const kept = takeKept();
    this.stream = kept || await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1920 } },
    });
    this.video.srcObject = this.stream;
    await this.video.play();
    this.running = true;
    this.loop();
  }

  // keep: giữ camera mở thêm một lúc (khi chỉ chuyển thẻ), quay lại thẻ Chấm thì dùng tiếp không phải hỏi quyền.
  stop(keep = false) {
    this.running = false;
    if (this.stream) {
      if (keep) keepStream(this.stream); else this.stream.getTracks().forEach((t) => t.stop());
    }
    this.video.srcObject = null;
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

  async loop() {
    while (this.running) {
      const vw = this.video.videoWidth, vh = this.video.videoHeight;
      const peek = this.hold && Date.now() < this.watchTo;
      if (!vw || this.busy || (this.hold && !peek) || Date.now() < this.pauseUntil) { await sleep(120); continue; }
      const s = 640 / Math.max(vw, vh);
      const w = Math.round(vw * s), h = Math.round(vh * s);
      const data = this.grayOf(this.small, w, h);
      const r = await this.ask({ type: 'detect', form: this.form.id, w, h, data }, [data.buffer]);
      if (!this.running) break;
      if (this.hold && peek && !this.busy) {
        // Thầy đang soát bài: chỉ nhớ phiếu trong khung có nằm yên không, để bấm "Chụp bài tiếp theo" là chụp được liền.
        if (r.found) this.note(r.found.corners, r.print); else this.history = [];
        for (let i = 0; i < 6 && this.hold; i++) await sleep(100);
        continue;
      }
      if (this.busy || this.hold || Date.now() < this.pauseUntil) continue;
      this.draw(r.found ? r.found.corners : null, w, h);
      if (!r.found) {
        this.history = [];
        // Phiếu rời khung (hay bị tay che khi rút phiếu) chừng nửa giây là coi như sẽ có phiếu mới.
        if (++this.lostFrames >= 3) this.armed = true;
        this.newFrames = 0;
        if (!this.auto && this.lostFrames >= 3) { this.seen = null; this.fresh = true; } // không dùng 4 góc của phiếu vừa lấy ra cho phiếu sau
        this.onHint(this.once ? 'Đang chờ bài tiếp theo. Đưa cả phiếu vào khung, máy tự chụp' : this.armed || !this.auto ? 'Đưa cả phiếu vào khung, thấy đủ 4 ô vuông đen ở góc' : 'Đã chấm phiếu này. Lấy phiếu ra, đặt phiếu tiếp theo vào');
        await sleep(60);
        continue;
      }
      this.lostFrames = 0;
      const c = r.found.corners;
      this.seen = { corners: c.map(([x, y]) => [x / w, y / h]), print: r.print, t: Date.now() };
      if (!this.auto && !this.once) { this.history = []; this.onHint('Đã thấy đủ 4 góc. Bấm "Chụp ngay"'); await sleep(60); continue; }
      const once = this.once;
      if (once) this.note(c, r.print);
      if (!this.armed) {
        // Rút phiếu khỏi chồng thì phiếu bên dưới hiện ra ngay chỗ cũ: nhận ra phiếu mới nhờ dấu vân
        // (vết tô, họ tên) khác phiếu vừa chấm, không cần đưa phiếu ra khỏi khung.
        // Đang chờ bài kế tiếp mà tờ cũ còn đó: hai bài cắt phách nhìn rất giống nhau nên cứ 2 giây đọc lại một lần cho chắc.
        if (this.once && Date.now() - this.sameAt > 2000) this.newFrames = 2;
        else if (this.form.printDiff(r.print, this.lastPrint) > OTHER) {
          // Chờ bài kế tiếp: các lần đã thấy tờ mới được tính luôn vào lúc xét đứng yên, không đếm lại từ đầu.
          if (++this.newFrames === 1 && once) this.history = this.history.slice(-1);
        } else this.newFrames = 0;
        if (this.newFrames >= 2) { this.armed = true; this.newFrames = 0; if (!once) this.history = []; }
        else { this.onHint(this.once ? SAME : 'Đã chấm phiếu này. Lấy phiếu ra, đặt phiếu tiếp theo vào'); continue; }
      }
      if (!once) this.note(c, r.print);
      // Vừa bấm nút trên máy thì máy còn rung, chờ một chút.
      if ((once && Date.now() - this.askedAt < SETTLE_MS) || !this.steady(0.015 * Math.max(w, h), once)) { if (!this.sameAt || this.fresh) this.onHint('Giữ yên điện thoại…'); continue; }
      this.history = [];
      const print = r.print;
      const ok = await this.capture(this.seen.corners);
      if (ok === 'retry') {
        // Chưa đọc được: thử lại ngay ở lần phiếu đứng yên kế tiếp, tối đa 3 lần rồi mới báo lỗi.
        this.fails = (this.fails || 0) + 1;
        if (this.fails < 3) { this.onHint('Chưa rõ, đang thử lại… giữ yên'); continue; }
      }
      this.fails = 0;
      if (ok === 'again') continue; // còn ngờ là tay che lên tờ vừa chấm: đọc lại lần nữa cho chắc
      if (ok === 'same' && !this.once) continue; // thầy vừa bấm Chụp ngay hay đổi chế độ
      if (ok === 'same') { // vẫn là tờ vừa chấm: không lưu, chờ tờ khác
        this.fresh = false; this.sameAt = Date.now(); this.done(print); this.onHint(SAME); continue;
      }
      // Lỗi thì vẫn chờ để tự chụp lại phiếu đó sau khi thầy đọc thông báo; chấm xong thì chờ phiếu mới.
      if (ok !== 'error') { this.once = false; this.done(print); }
    }
  }

  note(c, print) { this.history.push({ c, t: Date.now(), print }); if (this.history.length > (this.once ? 5 : 3)) this.history.shift(); }

  // Phiếu đã nằm yên chưa. Tự động quét: 3 lần thấy liền nhau 4 góc không xê dịch.
  // Chờ bài kế tiếp: máy chậm mỗi lần dò mất cả nửa giây, nên 2 lần thấy cách nhau đủ lâu cũng được; đổi lại hai lần
  // cuối phải giống nhau cả vết tô, để không chụp lúc tay còn đang rút ra khỏi phiếu.
  steady(tol, once) {
    const l = this.history, z = l[l.length - 1];
    if (!once) return l.length === 3 && l.every((p) => moved(p.c, z.c) < tol);
    const near = l.slice(-3).filter((p) => moved(p.c, z.c) < tol);
    if (near.length < Math.min(3, l.length) || l.length < 2) return false;
    const still = this.form.printDiff(l[l.length - 2].print, z.print) < STILL;
    if (l.length === 5 && l.every((p) => moved(p.c, z.c) < tol)) return true; // đèn nhấp nháy, vết tô nhìn mỗi lúc một khác: không chờ mãi
    return still && (l.length >= 3 || z.t - near[0].t >= STEADY_MS);
  }

  // Đã chấm (hay đã biết là trùng) phiếu đang trong khung: chờ phiếu mới.
  done(print) { this.armed = false; this.lastPrint = print || (this.seen && this.seen.print) || null; this.newFrames = 0; }

  // Bấm "Chụp ngay": dùng 4 góc vừa thấy ở khung xem trước (nếu có) để đọc phiếu dù nền rối.
  async snap() {
    const recent = this.seen && Date.now() - this.seen.t < 1500 ? this.seen : null;
    const ok = await this.capture(recent ? recent.corners : null, true);
    if (ok !== 'error') this.done(recent && recent.print);
    return ok;
  }

  setAuto(on) { this.auto = on; this.once = false; this.history = []; }

  // Chờ và tự chụp đúng một bài kế tiếp.
  // Trong lúc thầy soát bài máy đã thấy phiếu nằm yên thì tính luôn các lần thấy đó.
  waitNext() {
    const l = this.history, seen = l.length && Date.now() - l[l.length - 1].t < 1800 ? l : [];
    this.once = true; this.fresh = true; this.sameAt = 0; this.armed = true; this.fails = 0; this.history = seen; this.newFrames = 0; this.lostFrames = 0; this.askedAt = Date.now();
  }

  // Mở bài vừa chấm lên soát: giữ camera, thôi chụp; ngó chừng phiếu trong khung thêm vài phút.
  rest(watch) { this.hold = true; this.history = []; this.watchTo = watch ? Date.now() + 180000 : 0; }

  // Chờ lần đọc đang dở xong (khi thầy bấm "Chụp ngay" đúng lúc máy đang tự đọc).
  async idle() { while (this.busy) await sleep(40); }

  // Camera còn chạy thật không (iPhone có thể tự ngắt khi có cuộc gọi, khoá máy).
  alive() { return this.running && !!this.stream && this.stream.getVideoTracks().some((t) => t.readyState === 'live' && !t.muted) && !this.video.paused; }

  // Tạm dừng tự chụp (để thầy kịp đọc kết quả).
  pause(ms) { this.pauseUntil = Date.now() + ms; this.history = []; }

  // Chụp khung hình ở độ phân giải đầy đủ và gửi đi nhận diện.
  async capture(hint, manual = false) {
    this.busy = true;
    try {
      const vw = this.video.videoWidth, vh = this.video.videoHeight;
      const s = Math.min(1, 2400 / Math.max(vw, vh));
      const w = Math.round(vw * s), h = Math.round(vh * s);
      const data = this.grayOf(this.full, w, h);
      const quiet = this.once && !manual && !!this.sameAt && !this.fresh; // dò lại tờ cũ thì không đổi dòng báo
      if (!quiet) this.onHint('Đang đọc phiếu…');
      const corners = hint ? hint.map(([x, y]) => [x * w, y * h]) : null;
      return await this.onCapture({
        w, h, data, corners, final: manual || !hint || (this.fails || 0) >= 2,
        cam: `${vw}x${vh}`,
        // Tự chụp bài kế tiếp: trang so với tờ vừa chấm. strict: tờ đó chưa hề rời khung.
        next: this.once && !manual ? { strict: !this.fresh } : null,
        // Chụp thêm một khung của cùng phiếu, phòng khi khung đầu còn chỗ nghi ngờ (xem js/dockhung.js).
        more: () => (this.running && this.video.videoWidth === vw ? this.grayOf(this.full, w, h) : null),
        slow: () => this.onHint('Ảnh chưa rõ, đang đọc kĩ hơn… giữ yên'),
      });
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
    g.strokeStyle = this.armed || !this.auto ? '#22c55e' : '#94a3b8';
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
const OTHER = 0.035;    // hai lần thấy khác nhau từ mức này là phiếu khác
const STILL = 0.02;     // dưới mức này là phiếu nằm yên, không có tay che thay đổi (đo: cùng tờ gần 0, khác tờ từ 0,05)
const STEADY_MS = 450;  // máy chậm: hai lần thấy cách nhau chừng này là đủ
const SETTLE_MS = 300;
const SAME = 'Đây là bài vừa chấm. Đặt bài tiếp theo vào. Nếu là bài khác thì bấm "Chụp ngay"';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let kept = null, keptTimer = 0;
const KEEP_MS = 10000;
function keepStream(st) {
  dropKept();
  kept = st;
  keptTimer = setTimeout(dropKept, KEEP_MS);
}
function takeKept() {
  const st = kept && kept.getVideoTracks().some((t) => t.readyState === 'live') ? kept : null;
  clearTimeout(keptTimer); kept = null;
  return st;
}
// Tắt hẳn camera đang giữ (rời ứng dụng hay hết thời gian chờ).
export function dropKept() {
  clearTimeout(keptTimer);
  if (kept) kept.getTracks().forEach((t) => t.stop());
  kept = null;
}
export const hasKept = () => !!kept && kept.getVideoTracks().some((t) => t.readyState === 'live');
