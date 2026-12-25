package vn.dtoffice.dtmaker;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Bundle;
import android.view.ViewGroup;
import android.webkit.JsResult;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import java.io.IOException;
import java.util.Collections;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Vỏ Android của DT Maker: mở trang DT Maker trong WebView, không sửa gì cách chấm.
 *
 * Trang chạy ở đúng địa chỉ thật (BuildConfig.TRANG). Lần mở đầu tiên lấy bản gói sẵn trong ứng dụng nên
 * không cần mạng. Khi có mạng, trang tự cài service worker (sw.js) và tự lên bản mới như khi mở bằng
 * trình duyệt; từ đó service worker đưa tệp, bản gói sẵn chỉ còn để dự phòng.
 */
public class MainActivity extends Activity {
    private static final int XIN_CAMERA = 1, XIN_LUU_TEP = 2, CHON_TEP = 3;
    /** Đọc được tệp .xlsx cần DecompressionStream('deflate-raw'), có từ Chrome 103. */
    private static final int WEBVIEW_TOI_THIEU = 103;

    private static final Uri TRANG = Uri.parse(BuildConfig.TRANG);

    /**
     * Ẩn BarcodeDetector trước khi trang chạy, để trang đọc QR bằng jsQR (vendor/jsQR.js).
     * Trong WebView, BarcodeDetector gọi Google Play Services và bắt ứng dụng khai báo đúng số phiên bản
     * mà từng bản WebView đòi; thiếu hay lệch số là cả ứng dụng tự thoát ngay khi mở trang.
     */
    private static final String MA_DAU_TRANG = "delete window.BarcodeDetector;\n";

    private WebView web;
    private LuuTep luuTep;
    private PermissionRequest choCamera;
    private ValueCallback<Uri[]> choTep;

    @SuppressLint({"SetJavaScriptEnabled", "JavascriptInterface"})
    @Override
    protected void onCreate(Bundle daLuu) {
        super.onCreate(daLuu);
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.nen));
        setContentView(web);
        web.requestFocus(); // Chromium chỉ mở camera khi trang đang có tiêu điểm

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false); // tiếng báo khi chấm xong
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);

        luuTep = new LuuTep(this, XIN_LUU_TEP);
        web.addJavascriptInterface(luuTep, "DTMakerAndroid");
        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            WebViewCompat.addDocumentStartJavaScript(web, MA_DAU_TRANG + LuuTep.MA_TRANG,
                    Collections.singleton(TRANG.getScheme() + "://" + TRANG.getAuthority()));
        }
        web.setWebViewClient(new Trang());
        web.setWebChromeClient(new KhungTrang());

        if (daLuu == null || web.restoreState(daLuu) == null) web.loadUrl(BuildConfig.TRANG);
        kiemTraWebView(s.getUserAgentString());
    }

    private void kiemTraWebView(String ua) {
        Matcher m = Pattern.compile("Chrome/(\\d+)").matcher(ua);
        if (!m.find() || Integer.parseInt(m.group(1)) >= WEBVIEW_TOI_THIEU) return;
        new AlertDialog.Builder(this)
                .setTitle("Cần cập nhật WebView")
                .setMessage("Máy đang dùng Android System WebView bản " + m.group(1) + ", đã cũ nên DT Maker có thể chạy không đúng. "
                        + "Thầy cô cập nhật \"Android System WebView\" và \"Chrome\" trong CH Play rồi mở lại ứng dụng.")
                .setPositiveButton("Mở CH Play", (d, w) -> moNgoai(Uri.parse("market://details?id=com.google.android.webview")))
                .setNegativeButton("Để sau", null)
                .show();
    }

    private static boolean cungTrang(Uri u) {
        return TRANG.getScheme().equals(u.getScheme()) && TRANG.getAuthority().equals(u.getAuthority());
    }

    private void moNgoai(Uri u) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, u));
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, "Máy không có ứng dụng để mở liên kết này.", Toast.LENGTH_LONG).show();
        }
    }

    // ------------------------------------------------------------------ tải trang

    private class Trang extends WebViewClient {
        /**
         * Chỉ được gọi khi service worker chưa đưa tệp (lần đầu mở, hoặc bộ nhớ của trang đã bị xoá):
         * lấy bản gói sẵn. Hàm này chạy ở luồng phụ.
         */
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            String goc = TRANG.getPath(), duong = u.getPath();
            if (!"GET".equals(r.getMethod()) || !cungTrang(u) || duong == null || !duong.startsWith(goc)) return null;
            String tep = duong.substring(goc.length());
            if (tep.isEmpty()) tep = "index.html";
            // version.json và sw.js không gói sẵn: luôn hỏi máy chủ để biết có bản mới.
            try {
                return new WebResourceResponse(kieu(tep), "utf-8", 200, "OK",
                        Collections.singletonMap("Cache-Control", "no-cache"), getAssets().open("trang/" + tep));
            } catch (IOException e) {
                return null; // không có sẵn: tải từ mạng
            }
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            if (cungTrang(r.getUrl())) return false;
            moNgoai(r.getUrl());
            return true;
        }

        // Máy hết bộ nhớ thì Android có thể tắt tiến trình vẽ trang: dựng lại, dữ liệu đã lưu không mất.
        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            if (v == web) {
                huyTrang();
                recreate();
            }
            return true;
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

    // ------------------------------------------------------------------ camera, chọn tệp, hộp hỏi

    private class KhungTrang extends WebChromeClient {
        // WebView vẽ sẵn hình nút Phát xám vào khung camera khi chưa mở camera: thay bằng ảnh trong suốt.
        @Override
        public Bitmap getDefaultVideoPoster() {
            return Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888);
        }

        @Override
        public void onPermissionRequest(PermissionRequest r) {
            boolean camera = false;
            for (String q : r.getResources()) camera |= PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(q);
            if (!camera || !cungTrang(r.getOrigin())) { r.deny(); return; }
            if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) { choPhepCamera(r); return; }
            if (choCamera != null) choCamera.deny();
            choCamera = r;
            requestPermissions(new String[]{Manifest.permission.CAMERA}, XIN_CAMERA);
        }

        @Override
        public void onPermissionRequestCanceled(PermissionRequest r) {
            if (choCamera == r) choCamera = null;
        }

        @Override
        public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> tra, FileChooserParams p) {
            if (choTep != null) choTep.onReceiveValue(null);
            choTep = tra;
            String[] nhan = p.getAcceptTypes();
            boolean anh = nhan.length > 0 && nhan[0].startsWith("image/");
            // Tệp .xlsx, .docx nhận qua Zalo hay ghi sai kiểu nên không lọc theo kiểu, trang tự báo nếu chọn nhầm.
            Intent i = new Intent(Intent.ACTION_GET_CONTENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType(anh ? "image/*" : "*/*")
                    .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
            try {
                startActivityForResult(i, CHON_TEP);
            } catch (ActivityNotFoundException e) {
                choTep = null;
                Toast.makeText(MainActivity.this, "Máy không có ứng dụng chọn tệp.", Toast.LENGTH_LONG).show();
                return false;
            }
            return true;
        }

        @Override
        public boolean onJsAlert(WebView v, String url, String tin, JsResult kq) {
            new AlertDialog.Builder(MainActivity.this).setMessage(tin)
                    .setPositiveButton("Đóng", null)
                    .setOnDismissListener((d) -> kq.confirm()).show();
            return true;
        }

        @Override
        public boolean onJsConfirm(WebView v, String url, String tin, JsResult kq) {
            boolean[] dongY = {false};
            new AlertDialog.Builder(MainActivity.this).setMessage(tin)
                    .setPositiveButton("Đồng ý", (d, w) -> dongY[0] = true)
                    .setNegativeButton("Huỷ", null)
                    .setOnDismissListener((d) -> { if (dongY[0]) kq.confirm(); else kq.cancel(); }).show();
            return true;
        }
    }

    private static void choPhepCamera(PermissionRequest r) {
        r.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
    }

    @Override
    public void onRequestPermissionsResult(int ma, String[] quyen, int[] kq) {
        boolean duoc = kq.length > 0 && kq[0] == PackageManager.PERMISSION_GRANTED;
        if (ma == XIN_LUU_TEP) { luuTep.traLoiQuyen(duoc); return; }
        if (ma != XIN_CAMERA) return;
        PermissionRequest r = choCamera;
        choCamera = null;
        if (r != null) { if (duoc) choPhepCamera(r); else r.deny(); }
        if (!duoc) Toast.makeText(this, "Chưa cho phép dùng camera. Bật lại trong Cài đặt > Ứng dụng > DT Maker > Quyền.", Toast.LENGTH_LONG).show();
    }

    @Override
    protected void onActivityResult(int ma, int kq, Intent i) {
        super.onActivityResult(ma, kq, i);
        if (ma != CHON_TEP || choTep == null) return;
        Uri[] tep = null;
        if (kq == RESULT_OK && i != null) {
            ClipData c = i.getClipData();
            if (c != null && c.getItemCount() > 0) {
                tep = new Uri[c.getItemCount()];
                for (int k = 0; k < tep.length; k++) tep[k] = c.getItemAt(k).getUri();
            } else if (i.getData() != null) {
                tep = new Uri[]{i.getData()};
            }
        }
        choTep.onReceiveValue(tep);
        choTep = null;
    }

    // ------------------------------------------------------------------ vòng đời

    @Override
    public void onBackPressed() {
        String url = web == null || web.getUrl() == null ? "" : web.getUrl();
        String the = Uri.parse(url).getFragment();
        boolean trangDau = the == null || the.isEmpty() || the.equals("/");
        if (trangDau) super.onBackPressed(); // về màn hình chính
        else if (web.canGoBack()) web.goBack();
        else web.loadUrl(BuildConfig.TRANG + "#/");
    }

    @Override
    protected void onSaveInstanceState(Bundle b) {
        super.onSaveInstanceState(b);
        if (web != null) web.saveState(b);
    }

    // Dừng trang ở onStop, không ở onPause: hộp xin quyền camera cũng làm onPause, nếu dừng lúc đó
    // thì trang tưởng thầy rời ứng dụng và tắt camera đang mở dở.
    @Override
    protected void onStop() {
        if (web != null) web.onPause();
        super.onStop();
    }

    @Override
    protected void onStart() {
        super.onStart();
        if (web != null) web.onResume();
    }

    @Override
    protected void onDestroy() {
        huyTrang();
        super.onDestroy();
    }

    private void huyTrang() {
        if (web == null) return;
        ((ViewGroup) web.getParent()).removeView(web);
        web.destroy();
        web = null;
    }
}
