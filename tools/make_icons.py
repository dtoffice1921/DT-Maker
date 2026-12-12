# Vẽ biểu tượng DT Maker (giống icons/icon.svg) ở các cỡ cho điện thoại.
# Chạy: python3 tools/make_icons.py
from PIL import Image, ImageDraw

TEAL, WHITE, GREEN = (15, 118, 110), (255, 255, 255), (22, 163, 74)

def draw(size, rounded, content=1.0):
    S = 4  # vẽ to rồi thu nhỏ cho mịn
    W = size * S
    im = Image.new('RGBA' if rounded else 'RGB', (W, W), (0, 0, 0, 0) if rounded else TEAL)
    d = ImageDraw.Draw(im)
    if rounded:
        d.rounded_rectangle([0, 0, W - 1, W - 1], radius=W * 96 / 512, fill=TEAL)
    k = W / 512 * content
    o = (W - 512 * k) / 2
    P = lambda x, y: (o + x * k, o + y * k)
    d.rounded_rectangle([*P(120, 96), *P(392, 416)], radius=20 * k, fill=WHITE)
    for (cx, cy, full) in [(186, 176, 1), (256, 176, 0), (326, 176, 0), (186, 256, 0), (256, 256, 1), (326, 256, 0)]:
        x, y = P(cx, cy); r = 22 * k
        if full: d.ellipse([x - r, y - r, x + r, y + r], fill=TEAL)
        else: d.ellipse([x - r, y - r, x + r, y + r], outline=TEAL, width=round(8 * k))
    pts = [P(178, 340), P(222, 380), P(334, 284)]
    w = round(28 * k)
    d.line(pts, fill=GREEN, width=w, joint='curve')
    for x, y in (pts[0], pts[-1]):
        d.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=GREEN)
    return im.resize((size, size), Image.LANCZOS)

draw(192, True).save('icons/icon-192.png')
draw(512, True).save('icons/icon-512.png')
draw(180, False).save('icons/apple-touch-icon.png')          # iPhone: nền kín, iOS tự bo góc
draw(512, False, 0.8).save('icons/icon-maskable-512.png')    # Android: chừa lề để máy cắt tròn
draw(192, False, 0.8).save('icons/icon-maskable-192.png')
