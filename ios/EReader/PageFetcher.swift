import Foundation
import UIKit
import WebKit

/// 웹앱이 부르는 「주소 열어 받아 오기」.
///  - mode "render": 숨은 WKWebView(진짜 브라우저)로 열어 스크립트가 그린 뒤의 HTML을 돌려준다(기사 · 목록 페이지).
///  - mode "raw": 주소의 내용을 그대로 받는다(텍스트 · 서버가 만든 HTML).
/// 결과는 window.__erResolve(id, 상태코드, 본문)으로 웹앱에 돌려준다. 상태 0 = 연결 실패, -1 = 시간 초과.
final class PageFetcher: NSObject, WKScriptMessageHandler {
    weak var web: WKWebView?
    private var jobs: [Int: FetchJob] = [:]

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        // 우리 앱 화면에서 온 요청만 받는다
        guard message.frameInfo.isMainFrame, message.frameInfo.request.url?.scheme == "app",
              let body = message.body as? [String: Any] else { return }
        if message.name == "setScheme" {
            Scheme.save(body["mode"] as? String ?? "system")
            return
        }
        if message.name == "openBrowser" {
            openBrowser(name: body["name"] as? String ?? "", urlString: body["url"] as? String ?? "")
            return
        }
        if message.name == "share" {
            share(text: body["text"] as? String ?? "")
            return
        }
        if message.name == "google" {
            // 구글 로그인(기기 간 동기화): signIn = 로그인 창, switch = 계정 고르는 화면부터, token = 창 없이 새 토큰, signOut = 열쇠 지우기
            let gid = body["id"] as? Int ?? 0
            let cid = body["clientId"] as? String ?? ""
            let done: GoogleLogin.Reply = { [weak self] value, error in self?.replyGoogle(gid, value as? [String: Any], error) }
            switch body["op"] as? String ?? "" {
            case "signIn": GoogleLogin.shared.signIn(clientId: cid, reply: done)
            case "switch": GoogleLogin.shared.signIn(clientId: cid, pickAccount: true, reply: done)
            case "token": GoogleLogin.shared.refresh(clientId: cid, reply: done)
            case "signOut":
                GoogleLogin.shared.signOut()
                done(["ok": true], nil)
            default: done(nil, "알 수 없는 요청")
            }
            return
        }
        guard let id = body["id"] as? Int else { return }
        if message.name == "cancelPage" {
            jobs[id]?.cancel()
            jobs[id] = nil
            return
        }
        guard let s = body["url"] as? String, let url = URL(string: s),
              let scheme = url.scheme?.lowercased(), scheme == "http" || scheme == "https" else {
            reply(id, 0, "")
            return
        }
        let mode = body["mode"] as? String ?? "render"
        let timeout = (body["timeout"] as? Double) ?? 30
        let job: FetchJob = mode == "raw"
            ? RawJob(url: url, timeout: timeout)
            : RenderJob(url: url, timeout: timeout, host: web?.superview ?? web)
        jobs[id] = job
        job.start { [weak self] status, text in
            self?.jobs[id] = nil
            self?.reply(id, status, text)
        }
    }

    /// 구글 로그인 결과를 웹앱에 돌려준다: window.__erGoogle(id, {token, expiresIn} | {error})
    private func replyGoogle(_ id: Int, _ value: [String: Any]?, _ error: String?) {
        var payload: [String: Any] = value ?? [:]
        if let error { payload["error"] = error }
        guard let data = try? JSONSerialization.data(withJSONObject: payload, options: []),
              let json = String(data: data, encoding: .utf8) else { return }
        web?.evaluateJavaScript("window.__erGoogle && window.__erGoogle(\(id), \(json))", completionHandler: nil)
    }

    /// 아이폰 공유 창을 연다(고른 문구 · 질문을 Claude · ChatGPT · Gemini 등 설치된 AI 앱으로 보낸다)
    private func share(text: String) {
        let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !t.isEmpty, let top = Self.topViewController() else { return }
        let vc = UIActivityViewController(activityItems: [t], applicationActivities: nil)
        // 아이패드는 공유 창이 말풍선으로 뜨므로 어디서 뜰지 정해 준다
        if let pop = vc.popoverPresentationController {
            pop.sourceView = top.view
            pop.sourceRect = CGRect(x: top.view.bounds.midX, y: top.view.bounds.maxY - 120, width: 1, height: 1)
            pop.permittedArrowDirections = []
        }
        top.present(vc, animated: true)
    }

    /// 앱 안 브라우저를 연다. 「이 글 가져오기」를 누르면 window.__erBrowserResult({url, title, html})로 웹앱에 넘긴다.
    private func openBrowser(name: String, urlString: String) {
        guard let url = URL(string: urlString), let scheme = url.scheme?.lowercased(), scheme == "http" || scheme == "https",
              let top = Self.topViewController() else { return }
        let vc = BrowserViewController(name: name, url: url)
        vc.onGrab = { [weak self] pageURL, title, html in
            let payload: [String: String] = ["url": pageURL, "title": title, "html": html]
            guard let data = try? JSONSerialization.data(withJSONObject: payload, options: []),
                  let json = String(data: data, encoding: .utf8) else { return }
            self?.web?.evaluateJavaScript("window.__erBrowserResult && window.__erBrowserResult(\(json))", completionHandler: nil)
        }
        top.present(vc, animated: true)
    }

    private static func topViewController() -> UIViewController? {
        var vc = UIApplication.shared.connectedScenes
            .compactMap { $0 as? UIWindowScene }
            .flatMap { $0.windows }
            .first { $0.isKeyWindow }?.rootViewController
        while let next = vc?.presentedViewController { vc = next }
        return vc
    }

    private func reply(_ id: Int, _ status: Int, _ text: String) {
        guard let data = try? JSONSerialization.data(withJSONObject: [id, status, text], options: []),
              let json = String(data: data, encoding: .utf8) else { return }
        web?.evaluateJavaScript("window.__erResolve && window.__erResolve(...\(json))", completionHandler: nil)
    }
}

protocol FetchJob: AnyObject {
    func start(_ done: @escaping (Int, String) -> Void)
    func cancel()
}

private let mobileUA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"

/// 주소 내용을 그대로 받는다.
final class RawJob: FetchJob {
    private let url: URL
    private let timeout: TimeInterval
    private var task: URLSessionDataTask?

    init(url: URL, timeout: TimeInterval) {
        self.url = url
        self.timeout = timeout
    }

    func start(_ done: @escaping (Int, String) -> Void) {
        let cfg = URLSessionConfiguration.ephemeral
        cfg.timeoutIntervalForRequest = timeout
        cfg.timeoutIntervalForResource = timeout
        var req = URLRequest(url: url)
        req.setValue(mobileUA, forHTTPHeaderField: "User-Agent")
        req.setValue("text/html,text/plain,*/*", forHTTPHeaderField: "Accept")
        task = URLSession(configuration: cfg).dataTask(with: req) { data, resp, error in
            DispatchQueue.main.async {
                if let e = error as? URLError {
                    if e.code == .cancelled { return }
                    return done(e.code == .timedOut ? -1 : 0, "")
                }
                let status = (resp as? HTTPURLResponse)?.statusCode ?? 0
                let d = data ?? Data()
                let text = String(data: d, encoding: .utf8) ?? String(data: d, encoding: .isoLatin1) ?? ""
                done(status, text)
            }
        }
        task?.resume()
    }

    func cancel() { task?.cancel() }
}

/// 숨은 브라우저로 열어, 다 불러온 뒤(스크립트가 그린 뒤) HTML을 읽는다.
final class RenderJob: NSObject, FetchJob, WKNavigationDelegate {
    private let url: URL
    private let timeout: TimeInterval
    private weak var host: UIView?
    private var web: WKWebView?
    private var done: ((Int, String) -> Void)?
    private var status = 200
    private var timer: DispatchWorkItem?
    private var finished = false
    private var reading = false

    init(url: URL, timeout: TimeInterval, host: UIView?) {
        self.url = url
        self.timeout = timeout
        self.host = host
    }

    func start(_ done: @escaping (Int, String) -> Void) {
        self.done = done
        let cfg = WKWebViewConfiguration()
        cfg.websiteDataStore = .nonPersistent()
        cfg.defaultWebpagePreferences.preferredContentMode = .desktop
        cfg.mediaTypesRequiringUserActionForPlayback = .all
        let w = WKWebView(frame: CGRect(x: 0, y: 0, width: 1024, height: 1400), configuration: cfg)
        w.navigationDelegate = self
        w.alpha = 0.01
        w.isUserInteractionEnabled = false
        // 화면 뒤에 붙여 둬야 그리기 · 타이머가 멈추지 않는다
        if let host = host {
            if let first = host.subviews.first { host.insertSubview(w, belowSubview: first) } else { host.addSubview(w) }
        }
        web = w
        w.load(URLRequest(url: url, timeoutInterval: timeout))
        let t = DispatchWorkItem { [weak self] in self?.onTimeout() }
        timer = t
        // 웹 쪽도 같은 시간에 포기하므로 조금 먼저 읽어 넘긴다
        DispatchQueue.main.asyncAfter(deadline: .now() + max(timeout - 2, 1), execute: t)
    }

    func cancel() { cleanup() }

    private func cleanup() {
        finished = true
        timer?.cancel()
        web?.stopLoading()
        web?.removeFromSuperview()
        web = nil
        done = nil
    }

    private func finish(_ code: Int, _ html: String) {
        guard !finished else { return }
        let cb = done
        cleanup()
        cb?(code, html)
    }

    private func readHTML(_ completion: @escaping (String?) -> Void) {
        web?.evaluateJavaScript("document.documentElement.outerHTML") { r, _ in completion(r as? String) }
    }

    private func onTimeout() {
        guard !finished else { return }
        // 시간이 다 됐어도 이미 읽을 만큼 떴으면 그걸 쓴다
        readHTML { [weak self] html in
            if let html = html, html.count > 3000 { self?.finish(self?.status ?? 200, html) } else { self?.finish(-1, "") }
        }
    }

    // MARK: WKNavigationDelegate

    func webView(_ webView: WKWebView, decidePolicyFor navigationResponse: WKNavigationResponse, decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        if navigationResponse.isForMainFrame, let r = navigationResponse.response as? HTTPURLResponse { status = r.statusCode }
        decisionHandler(.allow)
    }

    /// 광고가 계속 불러와져 「다 열림」이 오지 않는 사이트(CNN 등): 글이 이미 떠 있으면 6초 뒤에 읽는다
    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) { checkReady(0) }

    private func checkReady(_ ready: Int) {
        DispatchQueue.main.asyncAfter(deadline: .now() + 1) { [weak self] in
            guard let self = self, !self.finished, !self.reading, let w = self.web else { return }
            w.evaluateJavaScript("document.readyState !== 'loading' && !!document.body && document.body.innerText.length > 1500") { r, _ in
                let n = (r as? Bool) == true ? ready + 1 : 0
                if n >= 6 { self.settleAndRead(w) } else { self.checkReady(n) }
            }
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { settleAndRead(webView) }

    private func settleAndRead(_ webView: WKWebView) {
        guard !finished, !reading else { return }
        reading = true
        // 늦게 그려지는 글 · 그림(지연 로딩)을 위해 아래로 한 번 내리고 잠깐 기다린 뒤 읽는다
        webView.evaluateJavaScript("window.scrollTo(0, document.body ? document.body.scrollHeight : 0)", completionHandler: nil)
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.8) { [weak self] in
            guard let self = self, !self.finished else { return }
            self.readHTML { html in
                if let html = html { self.finish(self.status, html) } else { self.finish(0, "") }
            }
        }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { failed(error) }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { failed(error) }

    private func failed(_ error: Error) {
        let e = error as NSError
        if e.code == NSURLErrorCancelled { return }
        finish(e.code == NSURLErrorTimedOut ? -1 : 0, "")
    }
}

/// 화면 색 설정: 「system」(아이폰 설정 따라가기) · 「light」 · 「dark」. 웹앱(src/lib/theme.ts)이 고르면 저장하고 앱 창 전체에 적용한다.
/// 창에 적용하면 웹 화면의 prefers-color-scheme · 상태 막대 글씨 색이 함께 따라간다. 앱을 다시 열 때도 웹 화면이 뜨기 전에 적용한다.
enum Scheme {
    private static let key = "scheme"
    static func save(_ mode: String) {
        UserDefaults.standard.set(mode, forKey: key)
        apply()
    }
    static func apply() {
        let mode = UserDefaults.standard.string(forKey: key) ?? "system"
        let style: UIUserInterfaceStyle = mode == "dark" ? .dark : mode == "light" ? .light : .unspecified
        for scene in UIApplication.shared.connectedScenes {
            for w in (scene as? UIWindowScene)?.windows ?? [] { w.overrideUserInterfaceStyle = style }
        }
    }
    /// 바탕색: 밝게 #F8F6F1 · 어둡게 #1A1816 (웹앱 index.css의 --bg와 같은 색)
    static let paper = UIColor { t in
        t.userInterfaceStyle == .dark ? UIColor(red: 0.102, green: 0.094, blue: 0.086, alpha: 1) : UIColor(red: 0.973, green: 0.965, blue: 0.945, alpha: 1)
    }
}
