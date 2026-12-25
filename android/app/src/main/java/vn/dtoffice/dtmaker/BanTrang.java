package vn.dtoffice.dtmaker;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Collections;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Chọn bản trang để chạy: bản gói trong ứng dụng hay bản trên mạng, bản nào mới hơn thì dùng.
 *
 * - Bản gói mới hơn (vừa cài APK mới mà trang trên mạng chưa lên bản đó): mọi tệp, cả version.json và sw.js,
 *   lấy từ ứng dụng.
 * - Bản trên mạng mới hơn hoặc bằng: để trang tự tải và tự lên bản như trên trình duyệt; bản gói chỉ dùng cho
 *   lần mở đầu tiên, khi service worker chưa có.
 *
 * Các hàm chạy ở luồng phụ của WebView nên được phép hỏi mạng.
 */
class BanTrang {
    private static final String GOI = BuildConfig.VERSION_NAME;
    private static final Pattern DANG = Pattern.compile("(\\d{4})-(\\d{2})-(\\d{2})-(\\d+)");

    private final Context app;
    private final SharedPreferences nho; // số bản mới nhất từng thấy trên mạng, để khi mất mạng không quay về bản cũ

    BanTrang(Context c) {
        app = c.getApplicationContext();
        nho = app.getSharedPreferences("ban-trang", Context.MODE_PRIVATE);
    }

    /** Trả tệp gói sẵn, hoặc null để WebView tự tải từ mạng. */
    WebResourceResponse traLoi(WebResourceRequest r, boolean tuServiceWorker) {
        Uri u = r.getUrl();
        String goc = MainActivity.TRANG.getPath(), duong = u.getPath();
        if (!"GET".equals(r.getMethod()) || !MainActivity.cungTrang(u) || duong == null || !duong.startsWith(goc)) return null;
        String tep = duong.substring(goc.length());
        if (tep.isEmpty()) tep = "index.html";
        boolean soBan = tep.equals("version.json"), sw = tep.equals("sw.js");
        if (soBan) hoiMang();
        if ((soBan || sw || tuServiceWorker) && !goiMoiHon()) return null;
        try {
            return new WebResourceResponse(kieu(tep), "utf-8", 200, "OK",
                    Collections.singletonMap("Cache-Control", "no-cache"), app.getAssets().open("trang/" + tep));
        } catch (IOException e) {
            return null; // không có sẵn: tải từ mạng
        }
    }

    private boolean goiMoiHon() {
        return so(GOI) > so(nho.getString("mang", ""));
    }

    // 2026-12-24-37 -> 2026122400037, không đúng dạng -> 0
    static long so(String ban) {
        Matcher m = DANG.matcher(ban);
        if (!m.matches()) return 0;
        return Long.parseLong(m.group(1) + m.group(2) + m.group(3)) * 100000 + Long.parseLong(m.group(4));
    }

    private void hoiMang() {
        HttpURLConnection k = null;
        try {
            k = (HttpURLConnection) new URL(BuildConfig.TRANG + "version.json?t=" + System.currentTimeMillis()).openConnection();
            k.setConnectTimeout(4000);
            k.setReadTimeout(4000);
            k.setUseCaches(false);
            if (k.getResponseCode() != 200) return;
            ByteArrayOutputStream ra = new ByteArrayOutputStream();
            try (InputStream vao = k.getInputStream()) {
                byte[] b = new byte[1024];
                for (int n; (n = vao.read(b)) > 0 && ra.size() < 4096; ) ra.write(b, 0, n);
            }
            Matcher m = DANG.matcher(ra.toString("UTF-8"));
            if (m.find()) nho.edit().putString("mang", m.group()).apply();
        } catch (IOException e) {
            // mất mạng: giữ số bản đã biết
        } finally {
            if (k != null) k.disconnect();
        }
    }

    private static String kieu(String tep) {
        String duoi = tep.substring(tep.lastIndexOf('.') + 1);
        switch (duoi) {
            case "html": return "text/html";
            case "js": return "text/javascript";
            case "css": return "text/css";
            case "svg": return "image/svg+xml";
            case "png": return "image/png";
            case "json": return "application/json";
            case "webmanifest": return "application/manifest+json";
            default: return "application/octet-stream";
        }
    }
}
