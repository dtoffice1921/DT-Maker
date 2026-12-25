# Bàn giao: DTMaker.apk, máy Android cũ và trang cài đặt

Ngày ghi: 2026-12-25. Nhánh: `claude/practical-mendel-r6bbk4`.

**Trạng thái: để đó. Người dùng đã nói rõ là chưa đưa lên `main`.** Chỉ đưa lên khi người dùng đồng ý.

## Đang chạy thật và đang chờ

| | `main` (trang chạy thật) | Nhánh này |
|---|---|---|
| Phiên bản | 2026-12-24-37 | 2026-12-25-2 |
| `cai-dat.html`, `tai/DTMaker.apk` | chưa có, mở link ra 404 | có |
| Sửa cho máy Android cũ | chưa có | có |

Người dùng đã nhận trực tiếp tệp DTMaker.apk bản 2026-12-25-1 (có đủ phần sửa cho máy cũ). Bản 2026-12-25-2 chỉ thêm trang cài đặt và một dòng trong `sw.js`.

## Đã làm trong nhánh

1. **Ứng dụng Android** (`android/`): vỏ WebView mở trang DT Maker, gói sẵn tệp của trang; dùng bản gói sẵn khi nó mới hơn bản trên mạng (`BanTrang.java`).
2. **Chấm trên máy Android cũ**, ba nguyên nhân tìm được:
   - WebView 85 đến 97 thiếu `structuredClone`, phiếu nào cũng lỗi: `js/tuong-thich.js`. Dưới 85 thì trang báo cần cập nhật.
   - Camera nhiễu, mờ, độ phân giải thấp: chụp thêm vài khung rồi gộp ảnh trước khi đọc (`js/chupthem.js`, `readFrame()` trong `js/app.js`).
   - WebView cũ (chừng dưới 96) làm APK đầu tiên tự thoát vì `BarcodeDetector`: `js/tuong-thich.js` bỏ nó khi chạy trong ứng dụng.
   - Ngoài ra, nhập đáp án Excel trên trình duyệt dưới 103: `js/xlsx.js` có bộ giải nén dự phòng.
3. **Trang cài đặt** `cai-dat.html`: Android tải APK, iPhone hướng dẫn Thêm vào MH chính, máy tính hiện mã QR, mở trong Zalo hay Facebook thì nhắc mở bằng trình duyệt.

Bộ đọc phiếu đã khoá `js/phieu/tnmaker2025/` không bị sửa.

## Đã kiểm tra

- `npm test`: đạt.
- `npm run phat-hanh` với bộ tạm 46 phiếu thật: 46/46 đọc giống hệt trước khi sửa.
- Chromium 91, chọn ảnh có sẵn: đúng điểm 46/46 (mã cũ: 5 phiếu thử đều lỗi).
- Camera 720p giả lập nhiễu vừa: mã cũ đúng 4/14, mã mới 14/14. Nhiễu rất nặng: lần thử tốt 12/13, có lần chỉ 4/6.
- Máy ảo Android 12, WebView 91: APK bản thử (2026-12-25-1) chấm 10 phiếu, đúng cả 10; bản phát hành mở được. Máy đang giữ trang bản 37 thì ứng dụng vẫn chạy bản gói sẵn mới hơn.
- Trang cài đặt, bằng Chromium giả lập: nhận đúng loại máy, mã QR đọc ra đúng địa chỉ, tải đúng tệp APK. Máy đang giữ bản 37 thì lần mở đầu tiên hiện trang chấm, lần sau mới ra trang cài đặt.

## Chưa kiểm tra

- **Bộ phiếu kiểm tra gốc** (`/mnt/project-files/kiem-tra-phieu`) không có trong phiên này, nên `npm run kiem-tra` theo đúng CLAUDE.md chưa chạy. Đã hỏi dùng 46 phiếu thay thế được không, người dùng chưa trả lời.
- Điện thoại Android cũ của người dùng: chưa biết bản WebView, chưa biết vướng nguyên nhân nào, chưa có phản hồi về APK mới.
- Camera trên điện thoại thật; Safari trên iPhone thật.
- `tai/DTMaker.apk` (2026-12-25-2) đã kiểm chữ ký và nội dung nhưng chưa mở trên máy ảo.

## Việc còn lại

1. Khi người dùng đồng ý đưa lên `main`:
   - `git fetch origin main`, gộp `main` vào nhánh nếu `main` đã có bản mới.
   - Chạy `npm run kiem-tra` với bộ gốc, hoặc bộ người dùng chấp nhận thay. Không đạt thì không đẩy.
   - Nếu trang đã đổi thì lên phiên bản mới, dựng lại APK rồi chép vào `tai/DTMaker.apk`.
   - Đẩy lên `main`, rồi mở thử trang chấm, `cai-dat.html` và nút tải APK trên địa chỉ thật.
   - Mọi máy đang dùng, kể cả iPhone, sẽ tự lên bản mới.
2. Nếu máy Android cũ vẫn chấm lỗi: xin người dùng tệp PDF từ **Kết quả → Xuất bộ kiểm tra** chụp trên chính máy đó. Tệp ghi cả cỡ ảnh camera và bản WebView.
3. Chờ người dùng quyết: ở Phần III, học sinh tô hai chữ số cách nhau bằng cột trống thì máy đang ghép lại (3 _ _ 6 thành 36) và báo cần xem lại; giáo viên chấm tay là sai. Muốn đổi thì phải sửa bộ đọc đã khoá, cần người dùng yêu cầu đích danh.

## Đã trao đổi về iPhone

iPhone không cài tệp như Android được nếu không có chứng chỉ của Apple. VGCA dùng liên kết `itms-services://` (cài thẳng, gần như chắc bằng chứng chỉ doanh nghiệp: 299 USD/năm, tổ chức từ 100 nhân viên, chỉ dùng nội bộ). DT Maker có thể đi TestFlight hoặc App Store (99 USD/năm). Đã khuyên giữ cách Thêm vào MH chính; người dùng chưa quyết.

## Khoá ký APK

Hai tệp `dtmaker.jks` và `khoa-ky.properties` không có trong kho mã. Người dùng đã nhận trong `DTMaker-khoa-ky-GIU-RIENG.zip` và là người giữ. Phiên mới muốn dựng APK cài đè được thì phải xin lại tệp này. Không đưa khoá hay mật khẩu vào kho mã.

Cách dựng: xem README, mục "Ứng dụng Android (DTMaker.apk)".
