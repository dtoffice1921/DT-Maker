// Các luồng đọc phiếu. Luồng chính vừa dò phiếu trong khung xem trước vừa đọc phiếu; khi mở camera thì mở thêm vài
// luồng nữa, để lúc thầy bấm chụp không phải chờ lần dò đang dở, và khi phải đọc vài khung của cùng phiếu
// (ảnh nhiễu, ảnh mờ) thì đọc cùng lúc. Luồng thêm nào chưa nạp xong hay bị lỗi thì không dùng tới, máy chạy như cũ.

// Số luồng mở thêm theo số nhân của máy. memory: GB bộ nhớ (chỉ Chrome cho biết).
export function extraReaders(cores, memory) {
  if (memory && memory <= 2) return 1;
  return cores >= 8 ? 3 : cores >= 4 ? 2 : 1;
}

export class Readers {
  constructor(main, make, extra) {
    this.main = { w: main, load: 0.5, wait: new Map() }; // 0,5: bằng việc thì chọn luồng thêm trước, vì luồng chính còn dò phiếu
    this.make = make;
    this.extra = extra;
    this.more = [];
    this.warmed = false;
    this.seq = 1e6;
  }

  // Số khung đọc được cùng lúc.
  get lanes() { return 1 + this.more.length; }

  warm() {
    if (this.warmed) return;
    this.warmed = true;
    for (let i = 0; i < this.extra; i++) {
      try {
        const l = { w: this.make(), load: 0, wait: new Map() };
        const drop = () => {
          this.more = this.more.filter((x) => x !== l);
          for (const rej of l.wait.values()) rej(new Error('Bộ đọc phiếu bị dừng giữa chừng, thầy chụp lại phiếu này.'));
          l.wait.clear();
          l.w.terminate();
        };
        l.w.addEventListener('error', drop);
        this.send(l, { type: 'ping' }).then(() => { this.more.push(l); }, () => {});
      } catch { return; }
    }
  }

  send(l, msg, transfer) {
    return new Promise((res, rej) => {
      const id = ++this.seq;
      const done = () => { l.w.removeEventListener('message', h); l.wait.delete(id); l.load--; };
      const h = (e) => { if (e.data.id === id) { done(); res(e.data); } };
      l.w.addEventListener('message', h);
      l.wait.set(id, rej);
      l.load++;
      l.w.postMessage({ ...msg, id }, transfer);
    });
  }

  // Giao cho luồng đang ít việc nhất.
  ask(msg, transfer) {
    return this.send([this.main, ...this.more].reduce((a, b) => (b.load < a.load ? b : a)), msg, transfer);
  }
}
