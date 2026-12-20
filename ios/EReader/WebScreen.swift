import SwiftUI
import WebKit

/// 앱 화면 전체 = 웹앱(ios/www)을 담은 WKWebView.
/// 주소는 app://localhost/ (번들 안 파일을 AppSchemeHandler가 내어 준다). 사이트 글 가져오기는 PageFetcher(숨은 브라우저)가 맡는다.
struct WebScreen: UIViewRepresentable {
    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let co = context.coordinator
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(AppSchemeHandler(), forURLScheme: "app")
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.userContentController.add(co.fetcher, name: "fetchPage")
        config.userContentController.add(co.fetcher, name: "cancelPage")
        config.userContentController.add(co.fetcher, name: "openBrowser")
        config.userContentController.add(co.fetcher, name: "setScheme")
        config.userContentController.add(co.fetcher, name: "share")
        config.userContentController.add(co.fetcher, name: "google")
        config.userContentController.add(co.transcriber, name: "transcribe")
        config.userContentController.add(co.voice, name: "voice")

        let web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = co
        web.uiDelegate = co
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.isOpaque = false
        web.backgroundColor = Scheme.paper
        web.scrollView.backgroundColor = web.backgroundColor
        if #available(iOS 16.4, *) { web.isInspectable = true }
        co.fetcher.web = web
        co.transcriber.web = web
        co.voice.web = web
        web.load(URLRequest(url: URL(string: "app://localhost/index.html")!))
        return web
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate {
        let fetcher = PageFetcher()
        let transcriber = Transcriber()
        let voice = VoiceRecorder()

        // 앱 밖 주소(기사 · 사이트 열기 링크)는 사파리로 연다. 앱 화면 안의 영상 등 하위 프레임은 그대로 둔다.
        func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            guard let url = navigationAction.request.url else { return decisionHandler(.cancel) }
            if url.scheme == "app" || url.scheme == "about" || url.scheme == "blob" || url.scheme == "data" {
                return decisionHandler(.allow)
            }
            let mainFrame = navigationAction.targetFrame?.isMainFrame ?? true
            if mainFrame, url.scheme == "http" || url.scheme == "https" || url.scheme == "mailto" || url.scheme == "tel" {
                UIApplication.shared.open(url)
                return decisionHandler(.cancel)
            }
            decisionHandler(.allow)
        }

        // target=_blank · window.open → 사파리
        func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
            if let url = navigationAction.request.url { UIApplication.shared.open(url) }
            return nil
        }

        func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
            let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            a.addAction(UIAlertAction(title: "확인", style: .default) { _ in completionHandler() })
            present(a)
        }

        func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
            let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            a.addAction(UIAlertAction(title: "취소", style: .cancel) { _ in completionHandler(false) })
            a.addAction(UIAlertAction(title: "확인", style: .default) { _ in completionHandler(true) })
            present(a)
        }

        private func present(_ vc: UIViewController) {
            let root = UIApplication.shared.connectedScenes
                .compactMap { $0 as? UIWindowScene }
                .flatMap { $0.windows }
                .first { $0.isKeyWindow }?.rootViewController
            root?.present(vc, animated: true)
        }
    }
}
