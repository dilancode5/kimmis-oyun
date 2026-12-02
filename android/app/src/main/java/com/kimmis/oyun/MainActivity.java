package com.kimmis.oyun;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.Manifest;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Insets;
import android.os.Build;
import android.os.Bundle;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedDispatcher;

import android.net.Uri;
import android.content.ActivityNotFoundException;

import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import java.util.Collections;

/**
 * Oyunun web dosyalarını (assets/www) tam ekran WebView içinde açar.
 * Dosyalar https://appassets.androidplatform.net/assets/www/ adresinden sunulur,
 * böylece sayfa güvenli (https) bir ortamda çalışır.
 */
public class MainActivity extends Activity {

    private static final String APP_HOST = "appassets.androidplatform.net";
    private static final String APP_ORIGIN = "https://" + APP_HOST;
    private static final String START_URL = APP_ORIGIN + "/assets/www/index.html";

    /** Sadece oyunun kendi sayfası (başka bir siteden gelen çerçeve değil) */
    private static boolean isAppOrigin(Uri u) {
        return u != null && "https".equals(u.getScheme()) && APP_HOST.equals(u.getHost());
    }
    private WebView webView;
    private static final int REQ_MIC = 42;
    private PermissionRequest pendingMic; // sayfanın mikrofon isteği, Android izni gelene kadar bekler

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (0 != (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE)) {
            WebView.setWebContentsDebuggingEnabled(true); // chrome://inspect ile incelenebilir
        }

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(0xF5, 0xF0, 0xFF));
        webView = new WebView(this);
        webView.setBackgroundColor(Color.rgb(0xF5, 0xF0, 0xFF));
        root.addView(webView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        setContentView(root);

        // Android 11+ : içerik sistem çubuklarının altına uzar, boşlukları (klavye dahil) biz veririz.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                Insets i = insets.getInsets(android.view.WindowInsets.Type.systemBars()
                        | android.view.WindowInsets.Type.ime()
                        | android.view.WindowInsets.Type.displayCutout());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return android.view.WindowInsets.CONSUMED;
            });
        }

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE); // dosyalar zaten uygulamanın içinde; güncellemeler hemen görünsün
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        // Uygulama gibi davransın: yakınlaştırma kapalı, ekran kaymasın
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        webView.setOverScrollMode(WebView.OVER_SCROLL_NEVER);
        webView.setHorizontalScrollBarEnabled(false);

        final WebViewAssetLoader assetLoader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return assetLoader.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                if (isAppOrigin(u)) return false;
                // İletişim ve şikâyet: e-posta uygulamasını aç
                if ("mailto".equals(u.getScheme()) && request.isForMainFrame()) {
                    try { startActivity(new Intent(Intent.ACTION_SENDTO, u)); } catch (ActivityNotFoundException ignored) {}
                    return true;
                }
                // Uygulama dışı http(s) bağlantıları, kullanıcı dokunduysa tarayıcıda açılsın; diğerleri engellenir
                String scheme = u.getScheme();
                if (request.hasGesture() && ("https".equals(scheme) || "http".equals(scheme))) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException ignored) {}
                }
                return true;
            }
        });
        // WebChromeClient: alert/confirm/prompt pencereleri + sesli sohbet için mikrofon izni
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(() -> {
                    // Mikrofon sadece oyunun kendi sayfasına verilir (başka sitelerden gelen çerçevelere değil)
                    if (!isAppOrigin(request.getOrigin())) { request.deny(); return; }
                    boolean wantsMic = false;
                    for (String r : request.getResources()) {
                        if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)) wantsMic = true;
                    }
                    if (!wantsMic) { request.deny(); return; }
                    if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                        request.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
                    } else {
                        pendingMic = request;
                        requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_MIC);
                    }
                });
            }
        });
        // Oyun, mağaza uygulamasında çalıştığını bilsin (ünlü fotoğrafları kullanılmaz)
        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            WebViewCompat.addDocumentStartJavaScript(webView, "window.KIMMIS_APP='android';"
                    + "document.addEventListener('DOMContentLoaded',function(){var m=document.querySelector('meta[name=viewport]');"
                    + "if(m)m.setAttribute('content','width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover, interactive-widget=resizes-content');"
                    + "document.documentElement.style.touchAction='pan-x pan-y';});",
                    Collections.singleton(APP_ORIGIN));
        }
        // Paylaşım köprüsü: sadece oyunun kendi sayfasında ve ana çerçevede görünür.
        // JS tarafı: window.KimmisShare.postMessage("metin")
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(webView, "KimmisShare", Collections.singleton(APP_ORIGIN),
                    (view, message, sourceOrigin, isMainFrame, replyProxy) -> {
                        if (isMainFrame && isAppOrigin(sourceOrigin) && message.getData() != null) shareText(message.getData());
                    });
        }

        // Geri tuşu/hareketi: önce sayfanın içinde geri gidilsin (pencere kapat, odadan çıkmayı sor),
        // sayfada geri gidecek bir şey kalmayınca uygulama kapansın.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::handleBack);
        }

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(START_URL);
        }
    }

    private void handleBack() {
        if (webView != null && webView.canGoBack()) webView.goBack();
        else finish();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() { // Android 12 ve öncesi
        handleBack();
    }

    private void shareText(String text) {
        runOnUiThread(() -> {
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType("text/plain");
            send.putExtra(Intent.EXTRA_TEXT, text.length() > 2000 ? text.substring(0, 2000) : text);
            startActivity(Intent.createChooser(send, "Daveti paylaş"));
        });
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != REQ_MIC || pendingMic == null) return;
        if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
            pendingMic.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
        } else {
            pendingMic.deny();
        }
        pendingMic = null;
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        webView.saveState(outState);
    }

    @Override
    protected void onResume() {
        super.onResume();
        webView.onResume();
    }

    @Override
    protected void onPause() {
        webView.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        webView.destroy();
        super.onDestroy();
    }
}
