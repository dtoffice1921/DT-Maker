// Đọc một khung hình thành bài làm. Khung từ camera (có frame.more) còn chỗ cần xem lại thì xem vì sao:
//  - ảnh rõ: giữ nguyên kết quả và lời báo, vì chỗ nghi ngờ nằm ở bài làm (tô nhạt, tẩy, gạch bỏ);
//  - ảnh mờ (camera chưa kịp lấy nét): chụp lại vài lần, lấy khung nét nhất;
//  - ảnh nhiễu hạt, camera quá thấp, hoặc thử mãi chưa đọc được: chụp thêm rồi gộp (xem js/chupthem.js).
//
// Để thầy không phải chờ: camera hay nhiễu thì các khung chụp thêm được chụp sẵn trong lúc máy đang đọc khung đầu, rồi đọc cùng lúc trên
// các luồng đang rảnh (js/luongdoc.js). Camera lần trước đã nhiễu thì đọc luôn các khung đó, không đợi khung đầu
// đọc xong. Cách gộp và cách quyết định vẫn như khi đọc lần lượt.
import { sameSheet, doubts, noise, NOISY, keepP3Flags } from './chupthem.js';

const STEP = 250;   // giãn các lần chụp thêm một chút cho camera kịp lấy nét
const MORE = 3;     // số khung chụp thêm
// Máy chậm thì không bắt thầy chờ đọc đủ 4 khung: quá 1,2 giây mà đã có 3 khung, hay quá 6 giây mà có 2 khung, thì gộp
// luôn. Đo trên 113 phiếu thật thêm nhiễu: gộp 4 khung đúng hẳn 103 phiếu, 3 khung 102, 2 khung 99, một khung 16.
const enough = (done, ms) => (done >= 3 && ms > 1200) || (done >= 2 && ms > 6000);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// readers: { ask, lanes }. form: mã loại phiếu. n: số câu từng phần. open(r): số chỗ cần xem lại.
// p3Right(m): đúng/sai từng câu Phần III theo đáp án. isOld(r): tờ vừa chấm còn nằm trong khung thì thôi, không đọc thêm.
// memo: nhớ camera đang nhiễu hay không giữa các lần chụp.
export async function readFrame(readers, frame, { form, n, open, p3Right = () => [], isOld = null, memo = {} }) {
  const base = { type: 'process', form, w: frame.w, h: frame.h, corners: frame.corners || null };
  let stop = false, begin;
  const first = frame.more ? frame.data.slice() : null;
  let last = new Promise((r) => { begin = r; });
  if (memo.noisy !== false) begin(true); // camera xưa nay chụp rõ thì chỉ chụp thêm khi thật cần
  const shots = first ? Array.from({ length: MORE }, () => (last = last.then(async (ok) => {
    if (!ok || stop) return null;
    await sleep(STEP);
    return stop ? null : frame.more();
  }))) : [];
  // Đọc các khung, mỗi lúc không quá lanes khung; go(): còn cần đọc tiếp không. Khung thứ 4 đợi 3 khung đầu đọc xong
  // rồi mới xét có cần tới nó không.
  const readAll = (list, opt, lanes, go) => {
    const jobs = [];
    list.forEach((p, k) => {
      jobs[k] = Promise.all([p, ...(k >= 3 ? jobs.slice(0, k) : [jobs[k - lanes]])]).then(([d]) => (d && !stop && go() ? readers.ask({ ...base, ...opt, data: d }, [d.buffer]) : null));
      jobs[k].catch(() => {});
    });
    return jobs;
  };
  let early = false;
  const readClean = (lanes) => {
    const t0 = Date.now(), ahead = early; let done = 0;
    // Đọc trước khi biết chắc ảnh nhiễu thì đọc bản chép, khung gốc còn để dùng nếu hoá ra ảnh chỉ mờ.
    const list = [first, ...shots].map((p) => (ahead ? Promise.resolve(p).then((d) => d && d.slice()) : p));
    const jobs = readAll(list, { loc: 4 }, lanes, () => early === ahead && !enough(done, Date.now() - t0));
    jobs.forEach((j) => j.then((x) => { if (x) done++; }, () => {}));
    return jobs;
  };

  try {
    const one = readers.ask({ ...base, data: frame.data }, [frame.data.buffer]);
    early = !!first && !!memo.noisy && readers.lanes > 1 && !(frame.next && frame.next.strict);
    let clean = early ? readClean(readers.lanes - 1) : null;
    const r = await one;
    if (isOld && r.ok && isOld(r)) return { ...r, old: true };
    const clear = r.ok && Math.min(frame.w, frame.h) >= 700 && noise(r.rect) < NOISY;
    if (first && r.ok) memo.noisy = !clear;
    if (!first || (r.ok ? !open(r) : !frame.final)) return r;
    begin(true);
    if (frame.slow) frame.slow();
    if (clear) {
      early = false; // đoán sai: thôi các khung đang chờ đọc trước
      const blurry = (x) => x.flags.some((f) => f.part === 'photo');
      if (!blurry(r)) return r;
      let best = r;
      for (const job of readAll(shots, {}, readers.lanes, () => true)) {
        const x = await job;
        if (!x) break;
        if (x.ok && x.made === r.made && x.sharp > best.sharp) best = x;
        if (!blurry(best)) break;
      }
      return best;
    }
    if (!clean) clean = readClean(readers.lanes);
    const reads = (await Promise.all(clean)).filter(Boolean);
    const same = sameSheet(reads, n);
    if (same.length < 2) return r.ok || !same.length || open(same[0]) ? r : same[0];
    const m = await readers.ask({ type: 'merge', form, rects: same.map((x) => x.rect) });
    if (!m.ok) return r;
    if (r.ok && r.made !== m.made && !/[-*]/.test(r.made)) return r;
    m.flags.push(...doubts(m, same, n), ...(r.ok ? keepP3Flags(m, r, p3Right(m)) : []));
    m.shots = same.length;
    return r.ok && open(m) > open(r) ? r : m;
  } finally { stop = true; begin(false); }
}
