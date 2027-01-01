// Chạy các kiểm thử nhanh. Kiểm thử nhận diện trên phiếu giả lập chạy riêng:
//   python3 tools/synth.py <phieu-trang.pdf> <thu-muc>  rồi  node tests/synth.test.mjs <thu-muc>
await import('./keys.test.mjs');
await import('./scoring.test.mjs');
await import('./phantich.test.mjs');
await import('./chupthem.test.mjs');
await import('./dockhung.test.mjs');
await import('./camera.test.mjs');
await import('./saochep.test.mjs');
await import('./tobai.test.mjs');
await import('./version.test.mjs');
await import('./bend.test.mjs');
await import('./khoa-phieu.test.mjs');
await import('./mauso.test.mjs');
