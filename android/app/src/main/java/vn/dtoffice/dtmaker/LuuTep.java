package vn.dtoffice.dtmaker;

import android.Manifest;
import android.annotation.TargetApi;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.widget.Toast;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

/**
 * Lưu tệp trang xuất ra (Excel, PDF) vào thư mục Tải xuống/DT Maker.
 *
 * Trang tải tệp bằng thẻ a có thuộc tính download trỏ tới blob:, WebView không tự lưu được kiểu này.
 * MA_TRANG đón cú bấm đó, đọc blob rồi chuyển từng đoạn sang đây.
 */
class LuuTep {
    static final String MA_TRANG = "(() => {\n"
            + "  if (window.__dtmLuuTep) return; window.__dtmLuuTep = true;\n"
            + "  const A = window.DTMakerAndroid, DOAN = 3 * 131072;\n"
            + "  let cho = Promise.resolve();\n"
            + "  const luu = async (url, ten) => {\n"
            + "    try {\n"
            + "      const b = await (await fetch(url)).blob();\n"
            + "      if (!A.batDau(ten, b.type)) return;\n"
            + "      for (let p = 0; p < b.size; p += DOAN) {\n"
            + "        const u = new Uint8Array(await b.slice(p, p + DOAN).arrayBuffer());\n"
            + "        let s = '';\n"
            + "        for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192));\n"
            + "        if (!A.them(btoa(s))) return;\n"
            + "      }\n"
            + "      A.xong();\n"
            + "    } catch (e) { A.loi(String(e && e.message || e)); }\n"
            + "  };\n"
            + "  document.addEventListener('click', (ev) => {\n"
            + "    const a = ev.target.closest && ev.target.closest('a[download]');\n"
            + "    if (!a || !a.href.startsWith('blob:')) return;\n"
            + "    ev.preventDefault();\n"
            + "    const url = a.href, ten = a.download;\n"
            + "    cho = cho.then(() => luu(url, ten));\n"
            + "  }, true);\n"
            + "})();";

    private static final String THU_MUC = "DT Maker";

    private final Activity app;
    private final int maXinQuyen;
    private String ten, kieu;
    private File tam;
    private OutputStream ra;
    /** Tệp đã nhận đủ, đang chờ người dùng cho phép ghi (Android 9 trở xuống). */
    private Runnable choQuyen;

    LuuTep(Activity app, int maXinQuyen) {
        this.app = app;
        this.maXinQuyen = maXinQuyen;
    }

    // ---- Trang gọi (chạy ở luồng phụ của WebView, lần lượt từng lệnh)

    @JavascriptInterface
    public boolean batDau(String ten, String kieu) {
        dong();
        String t = ten == null ? "" : ten.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").trim();
        this.ten = t.isEmpty() ? "DT Maker" : t;
        this.kieu = kieu == null || kieu.isEmpty() ? "application/octet-stream" : kieu;
        try {
            tam = File.createTempFile("xuat", null, app.getCacheDir());
            ra = new FileOutputStream(tam);
            return true;
        } catch (IOException e) {
            loi(e.getMessage());
            return false;
        }
    }

    @JavascriptInterface
    public boolean them(String base64) {
        try {
            ra.write(Base64.decode(base64, Base64.DEFAULT));
            return true;
        } catch (IOException | RuntimeException e) {
            loi(e.getMessage());
            return false;
        }
    }

    @JavascriptInterface
    public void xong() {
        try {
            ra.close();
            ra = null;
        } catch (IOException e) {
            loi(e.getMessage());
            return;
        }
        File f = tam;
        String t = ten, k = kieu;
        tam = null;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                || app.checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED) {
            cat(f, t, k);
            return;
        }
        app.runOnUiThread(() -> {
            choQuyen = () -> new Thread(() -> cat(f, t, k)).start();
            app.requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE}, maXinQuyen);
        });
    }

    @JavascriptInterface
    public void loi(String tin) {
        dong();
        baoLoi(tin);
    }

    // ---- Phía ứng dụng

    void traLoiQuyen(boolean duoc) {
        Runnable r = choQuyen;
        choQuyen = null;
        if (duoc && r != null) r.run();
        else baoLoi("chưa được phép ghi vào bộ nhớ máy");
    }

    private void dong() {
        try { if (ra != null) ra.close(); } catch (IOException ignored) { }
        ra = null;
        if (tam != null) tam.delete();
        tam = null;
    }

    private void baoLoi(String tin) {
        app.runOnUiThread(() -> Toast.makeText(app, "Không lưu được tệp: " + tin, Toast.LENGTH_LONG).show());
    }

    private void cat(File f, String t, String k) {
        try {
            Uri u = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q ? catMoi(f, t, k) : catCu(f, t, k);
            app.runOnUiThread(() -> hoi(u, t, k));
        } catch (IOException | RuntimeException e) {
            baoLoi(e.getMessage());
        } finally {
            f.delete();
        }
    }

    @TargetApi(Build.VERSION_CODES.Q)
    private Uri catMoi(File f, String t, String k) throws IOException {
        ContentResolver r = app.getContentResolver();
        ContentValues v = new ContentValues();
        v.put(MediaStore.Downloads.DISPLAY_NAME, t);
        v.put(MediaStore.Downloads.MIME_TYPE, k);
        v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/" + THU_MUC);
        v.put(MediaStore.Downloads.IS_PENDING, 1);
        Uri u = r.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
        if (u == null) throw new IOException("máy không cho tạo tệp");
        try (OutputStream o = r.openOutputStream(u)) {
            chep(f, o);
        } catch (IOException | RuntimeException e) {
            r.delete(u, null, null);
            throw e;
        }
        v.clear();
        v.put(MediaStore.Downloads.IS_PENDING, 0);
        r.update(u, v, null, null);
        return u;
    }

    @SuppressWarnings("deprecation")
    private Uri catCu(File f, String t, String k) throws IOException {
        File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), THU_MUC);
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("không tạo được thư mục " + dir);
        int cham = t.lastIndexOf('.');
        String dau = cham > 0 ? t.substring(0, cham) : t, duoi = cham > 0 ? t.substring(cham) : "";
        File d = new File(dir, t);
        for (int i = 1; d.exists(); i++) d = new File(dir, dau + " (" + i + ")" + duoi);
        try (OutputStream o = new FileOutputStream(d)) { chep(f, o); }
        // Ghi vào danh sách Tải xuống của máy để có địa chỉ mở và chia sẻ được.
        DownloadManager m = (DownloadManager) app.getSystemService(Context.DOWNLOAD_SERVICE);
        long id = m.addCompletedDownload(d.getName(), "DT Maker", true, k, d.getPath(), d.length(), false);
        return m.getUriForDownloadedFile(id);
    }

    private static void chep(File f, OutputStream o) throws IOException {
        try (InputStream i = new FileInputStream(f)) {
            byte[] b = new byte[65536];
            for (int n; (n = i.read(b)) > 0; ) o.write(b, 0, n);
        }
    }

    private void hoi(Uri u, String t, String k) {
        if (app.isFinishing() || app.isDestroyed()) return;
        new AlertDialog.Builder(app)
                .setTitle("Đã lưu tệp")
                .setMessage(t + "\n\nThư mục: Tải xuống/" + THU_MUC)
                .setPositiveButton("Mở", (d, w) -> mo(new Intent(Intent.ACTION_VIEW).setDataAndType(u, k)))
                .setNeutralButton("Chia sẻ", (d, w) -> {
                    Intent i = new Intent(Intent.ACTION_SEND).setType(k).putExtra(Intent.EXTRA_STREAM, u);
                    i.setClipData(ClipData.newRawUri(t, u));
                    mo(Intent.createChooser(i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION), "Gửi " + t));
                })
                .setNegativeButton("Đóng", null)
                .show();
    }

    private void mo(Intent i) {
        try {
            app.startActivity(i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
        } catch (ActivityNotFoundException e) {
            Toast.makeText(app, "Máy chưa có ứng dụng mở loại tệp này.", Toast.LENGTH_LONG).show();
        }
    }
}
