"""Tạo ảnh phiếu giả lập để kiểm thử lõi nhận diện.

Cách dùng:
    python3 tools/synth.py <phieu-trang.pdf> <thu-muc-ra> [so-phieu]

Đọc phiếu trắng (PDF), tô ngẫu nhiên các ô theo toạ độ trong js/phieu/tnmaker2025/template.js, rồi làm méo ảnh như
khi chụp bằng điện thoại: nghiêng, phối cảnh, mờ, ánh sáng không đều, nhiễu, nén JPEG, nền bàn tối.
Một số ô được tô lệch tâm, tô nhạt hoặc có vết tẩy để thử đúng các lỗi đã thấy ở TNMaker.

Mỗi phiếu ra hai tệp: NNN.gray (ảnh xám thô, 8 bit) kèm NNN.json (kích thước ảnh và đáp án thật).
Cần: pymupdf, numpy, opencv-python-headless.
"""
import json, os, random, re, sys

import cv2
import numpy as np
import pymupdf

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def load_template():
    src = open(os.path.join(ROOT, 'js', 'phieu', 'tnmaker2025', 'template.js'), encoding='utf-8').read()
    return json.loads(re.search(r'export default (\{.*\});', src, re.S).group(1))


def render_blank(pdf, zoom=3):
    d = pymupdf.open(pdf)
    pix = d[0].get_pixmap(matrix=pymupdf.Matrix(zoom, zoom), colorspace=pymupdf.csGRAY)
    g = np.frombuffer(pix.samples, np.uint8).reshape(pix.h, pix.w).copy()
    # tìm tâm 4 dấu góc lớn
    _, b = cv2.threshold(g, 80, 255, cv2.THRESH_BINARY_INV)
    n, _, st, cen = cv2.connectedComponentsWithStats(b)
    big = [cen[i] for i in range(1, n) if st[i][2] > 10 * zoom and st[i][3] > 10 * zoom
           and st[i][4] > 0.85 * st[i][2] * st[i][3]]
    big = np.array(big)
    tl = big[np.argmin(big[:, 0] + big[:, 1])]
    br = big[np.argmax(big[:, 0] + big[:, 1])]
    tr = big[np.argmax(big[:, 0] - big[:, 1])]
    bl = big[np.argmin(big[:, 0] - big[:, 1])]
    return g, (tl, tr, br, bl)


def main():
    pdf, out = sys.argv[1], sys.argv[2]
    count = int(sys.argv[3]) if len(sys.argv) > 3 else 20
    os.makedirs(out, exist_ok=True)
    T = load_template()
    base, (tl, tr, br, bl) = render_blank(pdf)
    W = tr[0] - tl[0]
    H = bl[1] - tl[1]
    R = T['bubbleR'] * W
    P = lambda u, v: (tl[0] + u * W, tl[1] + v * H)
    rnd = random.Random(7)

    for k in range(count):
        g = base.copy().astype(np.float32)
        hard = k % 2 == 1  # nửa số phiếu khó: tô lệch, tô nhạt, vết tẩy
        truth = {'p1': [], 'p2': [], 'p3': [], 'sbd': '', 'made': ''}

        def fill(u, v, kind='normal'):
            x, y = P(u, v)
            dx = dy = 0
            level = rnd.uniform(25, 70)
            rr = R * rnd.uniform(0.8, 1.0)
            if kind == 'offset':
                dx, dy = R * rnd.uniform(-0.1, 0.35), R * rnd.uniform(0.25, 0.45)
                rr = R * 0.8
            elif kind == 'light':
                level = rnd.uniform(110, 135)
            elif kind == 'erase':
                level = rnd.uniform(205, 225)
            mask = np.zeros(g.shape, np.uint8)
            cv2.circle(mask, (int(x + dx), int(y + dy)), int(rr), 255, -1)
            g[mask > 0] = np.minimum(g[mask > 0], level)

        def kind():
            if not hard:
                return 'normal'
            r = rnd.random()
            return 'offset' if r < 0.15 else ('light' if r < 0.25 else 'normal')

        sbd = ''.join(str(rnd.randint(0, 9)) for _ in range(8))
        made = '%04d' % rnd.choice([1201, 1202, 1001, 1008, 901])
        for c, ch in enumerate(sbd):
            fill(T['sbd']['x'][c], T['sbd']['y'][int(ch)])
        for c, ch in enumerate(made):
            fill(T['made']['x'][c], T['made']['y'][int(ch)])
        truth['sbd'], truth['made'] = sbd, made
        for q in T['p1']:
            r = rnd.random()
            if r < 0.06:
                truth['p1'].append('')
                continue
            a = rnd.randint(0, 3)
            fill(q['x'][a], q['y'], kind())
            truth['p1'].append('ABCD'[a])
            if hard and rnd.random() < 0.08:  # vết tẩy ở ô khác
                fill(q['x'][(a + 1) % 4], q['y'], 'erase')
        for q in T['p2']:
            row = []
            for it in q:
                a = rnd.randint(0, 1)
                fill(it['x'][a], it['y'], kind())
                row.append('DS'[a])
            truth['p2'].append(row)
        for q in T['p3']:
            val = rnd.choice(['12', '2,5', '-3,1', '0,25', '1234', '7', '-15', '9,9'])
            chars = list(val)
            for c, ch in enumerate(chars):
                if ch == '-':
                    fill(q['minus']['x'], q['minus']['y'], kind())
                elif ch == ',':
                    fill(q['comma']['x'][c - 1], q['comma']['y'], kind())
                else:
                    fill(q['x'][c], q['digitsY'][int(ch)], kind())
            truth['p3'].append(val)

        img = np.clip(g, 0, 255).astype(np.uint8)
        # đặt lên nền bàn, làm phối cảnh như ảnh chụp
        h0, w0 = img.shape
        canvas_w, canvas_h = int(w0 * 1.35), int(h0 * 1.3)
        bg = np.full((canvas_h, canvas_w), rnd.choice([40, 90, 150]), np.uint8)
        src = np.float32([[0, 0], [w0, 0], [w0, h0], [0, h0]])
        j = lambda s: rnd.uniform(-s, s)
        s = 0.06 * w0 if hard else 0.03 * w0
        ox, oy = (canvas_w - w0) / 2, (canvas_h - h0) / 2
        dst = np.float32([[ox + j(s), oy + j(s)], [ox + w0 + j(s), oy + j(s)],
                          [ox + w0 + j(s), oy + h0 + j(s)], [ox + j(s), oy + h0 + j(s)]])
        M = cv2.getPerspectiveTransform(src, dst)
        warped = cv2.warpPerspective(img, M, (canvas_w, canvas_h), borderValue=255)
        sheet_mask = cv2.warpPerspective(np.full_like(img, 255), M, (canvas_w, canvas_h))
        photo = np.where(sheet_mask > 0, warped, bg).astype(np.float32)
        # ánh sáng không đều
        yy, xx = np.mgrid[0:canvas_h, 0:canvas_w]
        grad = 1 - (0.35 if hard else 0.15) * (xx / canvas_w) * rnd.uniform(0.5, 1) - 0.1 * (yy / canvas_h)
        photo *= grad
        # thu nhỏ về cỡ ảnh điện thoại
        target = rnd.choice([1600, 2000, 3000])
        sc = target / max(canvas_w, canvas_h)
        photo = cv2.resize(photo, None, fx=sc, fy=sc, interpolation=cv2.INTER_AREA)
        if hard:
            photo = cv2.GaussianBlur(photo, (0, 0), rnd.uniform(0.8, 1.6))
        photo += np.random.default_rng(k).normal(0, 4 if hard else 2, photo.shape)
        photo = np.clip(photo, 0, 255).astype(np.uint8)
        ok, enc = cv2.imencode('.jpg', photo, [cv2.IMWRITE_JPEG_QUALITY, 70 if hard else 88])
        photo = cv2.imdecode(enc, cv2.IMREAD_GRAYSCALE)
        if k % 5 == 4:  # xoay ngược phiếu
            photo = cv2.rotate(photo, cv2.ROTATE_180)
        name = '%03d' % k
        photo.tofile(os.path.join(out, name + '.gray'))
        cv2.imwrite(os.path.join(out, name + '.jpg'), photo)
        json.dump({'w': photo.shape[1], 'h': photo.shape[0], 'hard': hard, 'truth': truth},
                  open(os.path.join(out, name + '.json'), 'w'))
    print('đã tạo', count, 'phiếu tại', out)


if __name__ == '__main__':
    main()
