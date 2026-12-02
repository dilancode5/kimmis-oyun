import SwiftUI
import WebKit

/// Oyunun web dosyalarını (uygulamaya gömülü "www" klasörü) tam ekran WKWebView içinde açar.
struct GameWebView: UIViewRepresentable {
    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = [] // sesli sohbetteki sesler kendiliğinden çalsın
        // JS tarafı: window.webkit.messageHandlers.share.postMessage("metin")
        config.userContentController.add(context.coordinator, name: "share")
        // Dokunsal geri bildirim ve açık/karanlık tema köprüleri
        config.userContentController.add(context.coordinator, name: "haptic")
        config.userContentController.add(context.coordinator, name: "theme")
        // Oyun, mağaza uygulamasında çalıştığını bilsin (ünlü fotoğrafları kullanılmaz)
        config.userContentController.addUserScript(WKUserScript(
            source: "window.KIMMIS_APP = 'ios';", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        // Uygulama gibi davransın: iki parmakla yakınlaştırma ve çift dokunuşla büyütme kapalı (ekran kaymasın)
        config.userContentController.addUserScript(WKUserScript(
            source: """
            (function(){var m=document.querySelector('meta[name=viewport]');
            var c='width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover, interactive-widget=resizes-content';
            if(m){m.setAttribute('content',c);}else{m=document.createElement('meta');m.name='viewport';m.content=c;document.head.appendChild(m);}
            document.documentElement.style.touchAction='pan-x pan-y';})();
            """, injectionTime: .atDocumentEnd, forMainFrameOnly: true))

        let webView = WKWebView(frame: .zero, configuration: config)
        let dark = UserDefaults.standard.bool(forKey: "kimmisDark")
        let bg = dark ? UIColor(red: 0x0F / 255, green: 0x09 / 255, blue: 0x20 / 255, alpha: 1)
                      : UIColor(red: 0xF5 / 255, green: 0xF0 / 255, blue: 0xFF / 255, alpha: 1)
        webView.isOpaque = false
        webView.backgroundColor = bg
        webView.scrollView.backgroundColor = bg
        webView.scrollView.bounces = false
        webView.scrollView.minimumZoomScale = 1
        webView.scrollView.maximumZoomScale = 1
        webView.scrollView.bouncesZoom = false
        webView.scrollView.alwaysBounceHorizontal = false
        webView.scrollView.showsHorizontalScrollIndicator = false
        webView.scrollView.pinchGestureRecognizer?.isEnabled = false
        webView.scrollView.delegate = context.coordinator
        webView.scrollView.contentInsetAdjustmentBehavior = .never // safe-area CSS tarafında
        webView.uiDelegate = context.coordinator
        webView.navigationDelegate = context.coordinator
        #if DEBUG
        if #available(iOS 16.4, *) { webView.isInspectable = true } // geliştirirken Safari > Geliştir menüsünden incelenebilir
        #endif
        context.coordinator.webView = webView

        if let index = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "www") {
            webView.loadFileURL(index, allowingReadAccessTo: index.deletingLastPathComponent())
        }
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKUIDelegate, WKNavigationDelegate, WKScriptMessageHandler, UIScrollViewDelegate {
        // Yakınlaştırma yok; yatay kayma olmasın
        func viewForZooming(in scrollView: UIScrollView) -> UIView? { nil }
        func scrollViewDidScroll(_ scrollView: UIScrollView) {
            if scrollView.contentOffset.x != 0 { scrollView.contentOffset.x = 0 }
        }
        weak var webView: WKWebView?

        private var presenter: UIViewController? {
            var vc = webView?.window?.rootViewController
            while let next = vc?.presentedViewController { vc = next }
            return vc
        }

        /// Sadece uygulamaya gömülü oyun sayfası (file://) güvenilir; dışarıdan yüklenen sayfa ya da çerçeve değil
        private static func isAppFrame(_ frame: WKFrameInfo) -> Bool {
            frame.isMainFrame && frame.securityOrigin.protocol == "file"
        }

        // MARK: Paylaşım, dokunsal geri bildirim ve tema köprüleri
        func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
            guard Self.isAppFrame(message.frameInfo) else { return }
            if message.name == "haptic" {
                switch message.body as? String {
                case "success": UINotificationFeedbackGenerator().notificationOccurred(.success)
                case "heavy": UIImpactFeedbackGenerator(style: .heavy).impactOccurred()
                case "medium": UIImpactFeedbackGenerator(style: .medium).impactOccurred()
                default: UIImpactFeedbackGenerator(style: .light).impactOccurred()
                }
                return
            }
            if message.name == "theme" {
                let dark = (message.body as? String) == "dark"
                NotificationCenter.default.post(name: .kimmisTheme, object: dark)
                let bg = dark ? UIColor(red: 0x0F / 255, green: 0x09 / 255, blue: 0x20 / 255, alpha: 1)
                              : UIColor(red: 0xF5 / 255, green: 0xF0 / 255, blue: 0xFF / 255, alpha: 1)
                webView?.backgroundColor = bg
                webView?.scrollView.backgroundColor = bg
                return
            }
            guard message.name == "share",
                  let text = (message.body as? String).map({ String($0.prefix(2000)) }), let vc = presenter else { return }
            let sheet = UIActivityViewController(activityItems: [text], applicationActivities: nil)
            if let pop = sheet.popoverPresentationController, let view = webView {
                pop.sourceView = view
                pop.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
            }
            vc.present(sheet, animated: true)
        }

        // MARK: Mikrofon (sesli sohbet). iOS ayrıca kendi izin penceresini gösterir.
        func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin,
                     initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType,
                     decisionHandler: @escaping (WKPermissionDecision) -> Void) {
            // Mikrofon sadece oyunun kendi sayfasına verilir
            decisionHandler(type == .microphone && origin.protocol == "file" && frame.isMainFrame ? .grant : .deny)
        }

        // MARK: alert / confirm / prompt (WKWebView bunları kendisi göstermez)
        func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                     initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
            guard let vc = presenter else { return completionHandler() }
            let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            a.addAction(UIAlertAction(title: "Tamam", style: .default) { _ in completionHandler() })
            vc.present(a, animated: true)
        }

        func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                     initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
            guard let vc = presenter else { return completionHandler(false) }
            let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            a.addAction(UIAlertAction(title: "Vazgeç", style: .cancel) { _ in completionHandler(false) })
            a.addAction(UIAlertAction(title: "Evet", style: .default) { _ in completionHandler(true) })
            vc.present(a, animated: true)
        }

        func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String,
                     defaultText: String?, initiatedByFrame frame: WKFrameInfo,
                     completionHandler: @escaping (String?) -> Void) {
            guard let vc = presenter else { return completionHandler(nil) }
            let a = UIAlertController(title: nil, message: prompt, preferredStyle: .alert)
            a.addTextField { $0.text = defaultText }
            a.addAction(UIAlertAction(title: "Vazgeç", style: .cancel) { _ in completionHandler(nil) })
            a.addAction(UIAlertAction(title: "Tamam", style: .default) { _ in
                completionHandler(a.textFields?.first?.text)
            })
            vc.present(a, animated: true)
        }

        // Uygulama içinde sadece gömülü oyun dosyaları açılır. Dış bağlantılar, kullanıcı dokunduysa
        // Safari'de açılır; betikle, yönlendirmeyle ya da çerçeveyle gelen dış sayfalar engellenir.
        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            guard let url = action.request.url, let scheme = url.scheme?.lowercased() else { return decisionHandler(.cancel) }
            if scheme == "file", let www = Bundle.main.url(forResource: "www", withExtension: nil),
               url.standardizedFileURL.path.hasPrefix(www.standardizedFileURL.path + "/") {
                return decisionHandler(.allow)
            }
            if scheme == "about" || scheme == "blob" { return decisionHandler(.allow) } // boş sayfa, set dışa aktarma
            // İletişim ve şikâyet: e-posta uygulamasını aç (sadece oyunun kendi sayfasından)
            if scheme == "mailto", action.targetFrame?.isMainFrame ?? true,
               action.sourceFrame.securityOrigin.protocol == "file" {
                UIApplication.shared.open(url)
                return decisionHandler(.cancel)
            }
            if ["http", "https"].contains(scheme), action.navigationType == .linkActivated {
                UIApplication.shared.open(url)
            }
            decisionHandler(.cancel)
        }
    }
}

extension Notification.Name {
    /// Oyunun açık/karanlık teması değişince (durum çubuğu ona uysun)
    static let kimmisTheme = Notification.Name("kimmisTheme")
}
