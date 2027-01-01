# DT Maker

Chấm phiếu trắc nghiệm 3 phần bằng camera điện thoại, chạy ngay trong trình duyệt. Dùng phiếu **TNMaker "Phiếu TLTN 2025 mã đề 4 số"** và đáp án theo đúng dạng TNMaker (tệp Excel hoặc mã QR do DT Mix xuất ra).

Mọi thứ chạy trên máy: ảnh phiếu, bài làm và điểm chỉ lưu trong trình duyệt của người dùng, không gửi lên đâu.

## Làm được gì

- **Cấu hình từng bài:** số câu và điểm của từng phần, bật hoặc tắt từng phần.
  - Mặc định: Phần 1 có 18 câu, tổng 4,5 điểm. Phần 2 có 4 câu, đúng 1/2/3/4 ý được 0,25/0,5/0,75/1 điểm. Phần 3 có 6 câu, tổng 1,5 điểm.
  - Tối đa trên phiếu: 40 câu Phần 1, 8 câu Phần 2, 6 câu Phần 3.
- **Đáp án:** nhập tệp Excel của TNMaker, quét mã QR bằng camera hoặc chọn ảnh QR. Quét nhiều QR thì các mã đề được gộp lại. Phần **Xem và sửa đáp án** hiện đáp án từng mã đề; chạm vào ô để sửa (Phần I chọn A–D, chọn được nhiều chữ hoặc Tất cả cho câu đề sai, học sinh tô một ô bất kì trong số đó đều được điểm, câu đặt Tất cả thì em nào cũng được điểm; Phần III gõ đáp số, dấu chấm hay phẩy đều được, Phần II chọn Đúng/Sai), bấm **Lưu đáp án** thì các bài đã chấm của mã đề đó được chấm lại.
- **Tự nhập mã đề và đáp án (không cần tệp hay QR):** ở thẻ Đáp án bấm **Tự nhập mã đề** (hoặc **+ Thêm mã đề**), gõ mã đề 3–4 chữ số rồi chạm từng ô để nhập đáp án, hoặc bấm **Gõ nhanh cả phần** để gõ cả phần một lần (Phần I: `BBDCA…`, câu nhiều đáp án ghi `[AB]`; Phần II: `ĐĐSS SĐSĐ …`; Phần III: `12 2,5 -3 …`; dấu `-` là câu để trống). Số câu mỗi phần theo thẻ Cấu hình. Có **Đổi mã** và **Xoá mã** cho từng mã đề; đổi hay xoá thì các bài đã chấm của mã đó được chấm lại. Đáp án lưu cùng một dạng cho mọi loại phiếu.
- Xuất đáp án ra tệp Excel cùng dạng tệp nhập vào (thẻ Đáp án, nút Xuất đáp án)
- **Chấm bằng camera:** đưa phiếu vào khung, máy tự chụp khi thấy đủ 4 dấu góc và phiếu đứng yên. Cũng chấm được từ ảnh có sẵn.
- **Tắt Tự động quét (chấm từng bài rồi ghi điểm ngay):** ở thẻ Chấm, gạt tắt **Tự động quét**. Bài đầu bấm **Chụp ngay**, chấm xong mở ngay bài đó: số thứ tự bài, tên bài kiểm tra, điểm to ở đầu màn hình, câu cần xem lại, ảnh phiếu đã khoanh. Sửa câu máy đọc sai thì điểm đổi theo. Ghi điểm xong bấm **Chụp bài tiếp theo** (coi như đã xác nhận các chỗ cần xem lại): tờ mới đã nằm dưới camera thì máy chụp luôn, chưa có thì máy chờ tờ mới rồi tự chụp đúng một bài, không cần bấm thêm. Tờ vừa chấm còn nằm đó thì máy bỏ qua, nhận ra bằng bài làm đọc được chứ không bằng hình, vì bài cắt phách nhìn giống nhau (`js/tobai.js`). Hai em làm giống hệt nhau thì bấm **Chụp ngay**. Ảnh hỏng thì bấm **Chụp lại**, chỉnh phiếu cho ngay rồi bấm **Chụp ngay**; bài chụp lại thay đúng bài đó.
  - Lựa chọn nhớ theo từng bài kiểm tra (`e.manual`), bản sao cũng mang theo. Đang soát mà khoá máy hay thoát ra thì mở lại vẫn đúng bài đang soát (`e.pending`).
  - Bài giống hệt bài đã chấm, hoặc trùng SBD và mã đề, thì máy hỏi là bài cũ hay bài khác, không tự bỏ qua hay ghi đè (bài cắt phách thường không có SBD).
  - Chọn nhiều ảnh có sẵn cùng lúc thì vẫn chấm liền một lượt như cũ; chọn một ảnh thì mở bài đó để soát.
- **Sao chép bài kiểm tra (chấm theo từng phòng thi):** ở trang đầu, bấm **Sao chép** cạnh bài kiểm tra. Bản sao có đủ cấu hình, đáp án và tệp Đề gộp, chưa có bài chấm nào, và đứng riêng hẳn với bài gốc. Máy gợi ý tên theo số phòng kế tiếp và không cho trùng tên (`js/saochep.js`).
- **Xoá bài kiểm tra:** nút **Xoá** cạnh nút Sao chép ở trang đầu (và ở cuối thẻ Cấu hình). Máy hỏi lại một lần, nêu tên bài và số bài đã chấm sẽ mất.
- **Câu chưa chắc thì hỏi lại, không tự cho 0 điểm:**
  - ô tô nhạt, tô lệch, tẩy chưa sạch, tô nhiều ô;
  - mã đề đọc không đủ hoặc không có trong đáp án;
  - ảnh mờ.

  Mỗi chỗ hiện kèm ảnh cắt từ phiếu để thầy cô bấm sửa.
- **Kết quả:** bảng điểm từng phần, báo số báo danh trùng, xuất Excel kèm đáp án từng câu học sinh tô.

- **Phân tích:** điểm trung bình từng phần của cả lớp; các câu cả lớp sai nhiều (chạm vào câu để xem các em chọn phương án nào, sai ý nào, ghi đáp số nào); em nào yếu phần nào (dưới 50% điểm của phần đó), chạm vào em để mở phiếu.
  - Đề trộn nhiều mã thì tệp đáp án không ghi câu nào ứng với câu nào giữa các mã. Bấm **Chọn tệp Đề gộp** và chọn tệp Word "Đề gộp tất cả các mã đề" (hoặc cả gói zip) do DT Mix xuất: máy ghép câu và phương án theo nội dung (`js/dethi.js`), rồi đối chiếu với đáp án; tệp của lần trộn khác thì không nhận. Tệp chỉ đọc trên máy, không gửi đi.
  - Công thức của Word (vectơ, chỉ số, số mũ, phân số, căn...) hiện như trong đề, vẽ bằng HTML/CSS trong `js/congthuc.js` nên không cần mạng hay thư viện ngoài. Hình, và công thức MathType (Word lưu dưới dạng hình), chỉ ghi là [hình]; bảng số liệu ghi thành một dòng chữ.
  - Chưa có tệp đó thì vẫn xem được từng phần, từng em, và Phần III theo câu khi mọi mã có cùng một bộ đáp số không trùng nhau.
  - Số liệu tính trong `js/phantich.js` từ điểm đã chấm, không đụng tới bộ đọc phiếu.

## Cách nhận diện

Lõi nhận diện phiếu TNMaker viết bằng JavaScript thuần, nằm trong `js/phieu/tnmaker2025/omr.js`:

1. Tìm 4 dấu góc rồi nắn phẳng ảnh. Phiếu cầm ngược cũng đọc được.
2. Dùng 31 ô vuông đen trên phiếu để chỉnh lệch cục bộ khi giấy cong. Các dấu được dò dần từ chỗ lệch ít tới chỗ lệch nhiều, nên phiếu cong tới gần một hàng ô vẫn đọc đúng; vòng khoanh trên ảnh cả phiếu và ảnh cắt từng câu cũng theo độ lệch đó.
3. Với mỗi ô tròn, tìm chỗ đậm nhất quanh tâm ô (bắt được vết tô lệch) và so với độ sáng nền giấy ngay cạnh ô (bắt được vết tô nhạt khi ánh sáng không đều).
4. Phần III: học sinh bỏ trống một cột giữa các chữ số (tô 1, trống, 9, 8) thì máy ghép thành 198, không báo lỗi.
5. Tính ngưỡng riêng cho từng phiếu. Chỗ nào nằm giữa "chắc chắn tô" và "chắc chắn trống" thì đánh dấu cần xem lại.

Máy luôn đọc đủ mọi câu trên phiếu, nên đổi số câu trong Cấu hình thì điểm được tính lại mà không phải chụp lại.

Vị trí các ô trong `js/phieu/tnmaker2025/template.js` được đo từ phiếu trắng bằng `tools/make_template.py`.

## Loại phiếu và bộ phiếu kiểm tra

Mỗi loại phiếu có thư mục riêng trong `js/phieu/`, gồm khuôn phiếu và bộ đọc riêng; `js/phieu/index.js` liệt kê các loại phiếu. Mỗi bài kiểm tra ghi loại phiếu của nó (bài cũ chưa ghi là phiếu TNMaker). Sửa hay thêm loại phiếu này không đụng tới mã đọc của loại phiếu kia.

- **Phiếu TNMaker (`js/phieu/tnmaker2025/`) đã khoá** theo bản 2026-12-15-25. `tests/khoa-phieu.test.mjs` báo lỗi nếu bất kỳ tệp nào trong thư mục này bị sửa, thêm hay bớt.
- **Thêm loại phiếu mới:** tạo thư mục mới theo mẫu `tnmaker2025/index.js` (id, name, LIMITS, detect, read, printDiff, nameRegion, scoreRegion, bubbleCenters, sheetCorrection), chép những hàm cần dùng vào thư mục đó (không import từ thư mục phiếu khác), thêm vào `FORMS`, rồi thêm ảnh phiếu thật của loại đó vào bộ phiếu kiểm tra.
- **Phiếu Bộ GD&ĐT (`js/phieu/bgd1239/`)**: Phiếu THPT mã đề 4 số theo CV 1239. Khuôn đo thẳng từ hình vẽ trong tệp PDF phiếu trắng bằng `python3 -I tools/make_template_bgd.py <phiếu-trắng.pdf> js/phieu/bgd1239/template.js`; lõi chép từ bộ đọc TNMaker bản 25 rồi tách riêng (chỉ khác vùng họ tên và chỗ ghi điểm). Chưa có phiếu thật: thử bằng ảnh giả lập `python3 -I tools/synth_bgd.py <phiếu-trắng.pdf> /tmp/bgd 24` rồi `node tools/thu-gia-lap-bgd.mjs /tmp/bgd`. Khi có ảnh phiếu thật đã chấm đúng thì đưa vào bộ phiếu kiểm tra (mục `loai: "bgd1239"`).
- **Phiếu TNMaker in chữ số (`js/phieu/tnmakerso/`)**: cũng là Phiếu TLTN 2025 mã đề 4 số, nhưng bảng số báo danh và mã đề kẻ ô, in chữ số 0..9 trong từng vòng tròn. Bộ đọc của mẫu ô trống (đã khoá) tưởng chữ in là vết tô nên báo "Tô nhiều ô" ở hầu hết các cột. Dấu đen và Phần I, II, III của hai mẫu trùng nhau. Bộ đọc này chép từ `tnmaker2025` rồi tách riêng: ô mã đề, số báo danh đo phần lòng ô bị phủ xám ở giữa các nét chữ, trừ mức mực in của ô trống cùng hàng; Phần III bỏ qua vết tẩy ở cột giữa và đọc được cột tô cả dấu phẩy lẫn chữ số. Kiểm thử bằng phiếu giả vẽ từ khuôn: `tests/mauso.test.mjs`.
- Loại phiếu chọn ở thẻ Cấu hình của từng bài kiểm tra. Bài đã có bài chấm chỉ đổi được giữa các mẫu cùng họ (`family`, ảnh đã lưu dùng lại được); đổi xong máy đọc lại mọi bài từ ảnh đã lưu, giữ chỗ thầy đã sửa tay. Khi mã đề đọc không ra, trang thử xem ảnh có phải mẫu khác cùng họ không (`otherForm` trong `js/phieu/index.js`) và hiện nút **Đổi loại phiếu và đọc lại** ở thẻ Chấm, màn hình soát bài và thẻ Kết quả.
- Phiếu Bộ chỉ có dấu đen ở hai mép, nên bộ đọc dò lại từng ô theo vòng tròn in sẵn (giấy cong khi chụp làm lưới ô giữa phiếu lệch xa chỗ nội suy từ dấu); bảng số báo danh dò theo hình các ô trống của bảng mã đề. Ô mã đề và số báo danh có chữ số in bên trong nên so với mức chung của cùng hàng. Phần III: cột có ô dấu phẩy và một ô chữ số cùng tô thì đọc là dấu phẩy rồi chữ số.
- Sửa bộ đọc phiếu Bộ thì kết quả cũ của ảnh phiếu Bộ trong bộ kiểm tra sẽ khác: soát lại từng phiếu bằng mắt, được thầy đồng ý, rồi `node tools/kiem-tra-phieu.mjs --ghi-lai=<tiền tố>` (không ghi lại được ảnh phiếu TNMaker).
- **Bộ phiếu kiểm tra:** ảnh phiếu thật đã chấm đúng cùng kết quả đọc đã khoá. Ảnh có tên học sinh nên để ngoài kho mã này (mặc định `/mnt/project-files/kiem-tra-phieu`, hoặc biến `DTM_BO_KIEM_TRA`). `node tools/kiem-tra-phieu.mjs` đọc lại từng ảnh đúng theo đường đi của trang (js/worker.js, vòng khoanh, ô Điểm) và so với kết quả đã khoá; một câu khác là không đạt.
- **Phát hành:** `npm run phat-hanh` (tools/bump-version.mjs) chạy kiểm thử và bộ phiếu kiểm tra trước, không đạt thì không lên số phiên bản. Bật thêm chốt trước khi đẩy lên GitHub: `git config core.hooksPath .githooks`.
- **Thêm ảnh gốc:** ở thẻ Kết quả bấm **Xuất bộ kiểm tra**, máy tải về một tệp PDF có đúng ảnh phiếu đã lưu (không nén lại) và kết quả máy đọc. Đưa vào bộ: `python3 -I tools/nhap_bo_kiem_tra.py <tệp.pdf> <tên-ngắn>` rồi `node tools/kiem-tra-phieu.mjs --ghi` (chỉ ghi kết quả cho ảnh mới, không ghi đè ảnh cũ).

## Chạy thử trên máy tính

```
npx serve .
```

Mở địa chỉ mà lệnh in ra. Camera chỉ chạy trên `https` hoặc `localhost`.

## Tốc độ chụp và đọc

- `js/luongdoc.js`: khi mở camera, trang mở thêm 1 tới 3 luồng đọc (tuỳ số nhân của máy). Lúc bấm chụp không phải chờ lần dò phiếu đang dở; khi phải đọc nhiều khung của cùng phiếu thì đọc cùng lúc. Sau bài đầu tiên, các luồng mới đọc thử ảnh vừa chấm để quen việc (trình duyệt chạy mã lần đầu rất chậm).
- `js/dockhung.js`: đường đi từ một khung camera tới bài làm (đọc, chụp thêm, gộp). Camera hay nhiễu thì chụp sẵn và đọc trước các khung thêm; camera chụp rõ thì chỉ chụp thêm khi cần. Máy chậm gộp 3 khung là đủ (113 phiếu thật thêm nhiễu: gộp 4 khung đúng hẳn 103 phiếu, 3 khung 102, 2 khung 99).
- Tắt Tự động quét: trong lúc thầy soát bài, máy vẫn ngó chừng tờ trong khung (tối đa 3 phút), nên bấm **Chụp bài tiếp theo** khi tờ mới đã nằm yên là chụp gần như ngay. Hai lần thấy cuối phải giống nhau cả vết tô mới chụp, để tay còn che thì chưa chụp.
- Dò trùng dùng bản tóm tắt các bài đã chấm trong bộ nhớ (`sheets.heads` trong `js/store.js`), không nạp lại ảnh của mọi bài. Bài vừa đọc mở ra soát bằng ảnh còn trong bộ nhớ.
- Mỗi bài ghi thêm `ms` (thời gian đọc phiếu, nén ảnh, số luồng), có trong tệp "Xuất bộ kiểm tra".

## Điện thoại cũ

- `js/tuong-thich.js` nạp trước mọi tệp khác, bù các lệnh mà WebView/Chrome từ 85 tới 97 chưa có (`structuredClone`, `replaceChildren`). Dưới 85 thì báo cần cập nhật thay vì màn hình trắng. `js/xlsx.js` tự giải nén khi trình duyệt chưa có `deflate-raw` (dưới 103).
- `js/chupthem.js`: khung hình camera đầu tiên còn chỗ cần xem lại mà ảnh nhiễu hạt, mờ hoặc camera quá thấp thì chụp thêm tới 3 khung, lọc nhiễu, gộp trung bình rồi cho bộ đọc đọc ảnh đã gộp. Ảnh rõ thì giữ nguyên kết quả và lời báo của khung đầu. Bộ đọc phiếu không bị sửa.
- Tệp "Xuất bộ kiểm tra" có ghi thêm cỡ khung hình camera (`cam`), số khung đã gộp (`shots`), thời gian đọc (`ms`) và bản trình duyệt (`may`) để dò lỗi theo từng máy.

## Ứng dụng Android (DTMaker.apk)

Thư mục `android/` là vỏ Android mở trang DT Maker trong WebView, không có mã chấm riêng.

- **Tệp của trang** (theo danh sách trong `sw.js`) được gói sẵn vào APK lúc dựng, nên lần mở đầu tiên không cần mạng. Ứng dụng chạy ở đúng địa chỉ `https://dtoffice1921.github.io/DT-Maker/`, nên khi có mạng trang tự lên bản mới như khi mở bằng trình duyệt. Ứng dụng so số phiên bản gói sẵn với `version.json` trên mạng và dùng bản nào mới hơn (`BanTrang.java`). Sửa trang thì **không phải dựng lại APK**; chỉ dựng lại khi sửa thư mục `android/`.
- **Dữ liệu** nằm trong bộ nhớ riêng của ứng dụng, tách với dữ liệu của trang mở bằng Chrome. Gỡ ứng dụng là mất dữ liệu.
- **Tệp xuất ra** (Excel, PDF) lưu vào `Tải xuống/DT Maker`, lưu xong có nút Mở và Chia sẻ.
- Cần Android 7 trở lên và Android System WebView (hay Chrome) bản 85 trở lên. Bản cũ hơn thì ứng dụng báo cập nhật.

Dựng (cần JDK 17 trở lên, Android SDK, Gradle 8.13 trở lên trong dòng 8.x):

```
cd android
gradle assembleRelease      # ra app/build/outputs/apk/release/app-release.apk
```

**Khoá ký:** APK chỉ cài đè lên bản cũ được khi ký bằng cùng một khoá. Chép tệp khoá `dtmaker.jks` và `khoa-ky.properties` (storeFile, storePassword, keyAlias, keyPassword) vào `android/` trước khi dựng; thiếu hai tệp này thì APK dựng ra chưa ký, không cài được. Hai tệp đó giữ riêng, không đưa vào kho mã này. Mất khoá thì phải gỡ ứng dụng cũ (mất dữ liệu) mới cài được bản mới.

## Trang cài đặt (cai-dat.html)

Địa chỉ `https://dtoffice1921.github.io/DT-Maker/cai-dat.html`, gửi cho người dùng hay in mã QR. Trang tự nhận loại máy: Android thì có nút tải `tai/DTMaker.apk`, iPhone thì hướng dẫn Thêm vào MH chính, máy tính thì hiện mã QR.

- Trang đứng riêng, không dùng css và js của trang chấm, và `sw.js` không lưu trang này cùng tệp APK.
- Dựng lại APK thì chép `app-release.apk` (đã ký) đè lên `tai/DTMaker.apk`.
- Đổi địa chỉ trang thì phải làm lại mã QR trong `cai-dat.html`.

## Kiểm thử

```
npm test
```

Kiểm thử nhận diện trên phiếu giả lập (cần Python với pymupdf, opencv-python, numpy và tệp PDF phiếu trắng):

```
python3 tools/synth.py <phieu-trang.pdf> tmp-synth
node tests/synth.test.mjs tmp-synth
```

Không đưa ảnh phiếu, bài làm hay tên học sinh vào kho mã này.

## Thư viện ngoài

- [jsQR](https://github.com/cozmo/jsQR) 1.4.0 (giấy phép Apache 2.0, xem `vendor/jsQR.LICENSE`) để đọc mã QR khi trình duyệt không có sẵn BarcodeDetector.
