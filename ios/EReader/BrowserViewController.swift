import UIKit
import WebKit

/// 앱 안 브라우저(진짜 Safari 엔진). 사용자가 사이트에서 읽을 기사까지 들어간 뒤 「이 글 가져오기」를 누르면
/// 지금 보이는 페이지의 주소 · 제목 · HTML을 웹앱에 넘긴다. 로그인 · 쿠키 동의 · 스크립트로 그리는 화면도 그대로 된다.
final class BrowserViewController: UIViewController, WKNavigationDelegate, WKUIDelegate {
    private let siteName: String
    private let startURL: URL
    /// (주소, 제목, HTML)
    var onGrab: ((String, String, String) -> Void)?

    private let web: WKWebView
    private let urlLabel = UILabel()
    private let backButton = UIButton(type: .system)
    private let reloadButton = UIButton(type: .system)
    private let grabButton = UIButton(type: .system)
    private var observers: [NSKeyValueObservation] = []

    private static let ink = UIColor(red: 0.369, green: 0.306, blue: 0.267, alpha: 1)
    private static let paper = UIColor(red: 0.973, green: 0.965, blue: 0.945, alpha: 1)

    init(name: String, url: URL) {
        siteName = name
        startURL = url
        let cfg = WKWebViewConfiguration()
        cfg.allowsInlineMediaPlayback = true
        if Self.isYouTube(url) {
            // 대본(스크립트) 창은 데스크톱 화면에만 있다. 광고 · 영상이 저절로 소리 나지 않게 한다
            cfg.defaultWebpagePreferences.preferredContentMode = .desktop
            cfg.mediaTypesRequiringUserActionForPlayback = .all
        }
        web = WKWebView(frame: .zero, configuration: cfg)
        super.init(nibName: nil, bundle: nil)
        modalPresentationStyle = .fullScreen
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) has not been implemented") }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = Self.paper

        // 위 막대: 닫기 · 뒤로 · 주소 · 다시 불러오기 · 사파리로 열기
        let close = iconButton("xmark", #selector(closeTapped))
        configure(backButton, "chevron.left", #selector(backTapped))
        configure(reloadButton, "arrow.clockwise", #selector(reloadTapped))
        let safari = iconButton("safari", #selector(safariTapped))
        backButton.isEnabled = false

        urlLabel.font = .systemFont(ofSize: 12)
        urlLabel.textColor = .secondaryLabel
        urlLabel.lineBreakMode = .byTruncatingMiddle
        let pill = UIView()
        pill.backgroundColor = UIColor.label.withAlphaComponent(0.06)
        pill.layer.cornerRadius = 10
        urlLabel.translatesAutoresizingMaskIntoConstraints = false
        pill.addSubview(urlLabel)
        NSLayoutConstraint.activate([
            urlLabel.leadingAnchor.constraint(equalTo: pill.leadingAnchor, constant: 10),
            urlLabel.trailingAnchor.constraint(equalTo: pill.trailingAnchor, constant: -10),
            urlLabel.topAnchor.constraint(equalTo: pill.topAnchor, constant: 7),
            urlLabel.bottomAnchor.constraint(equalTo: pill.bottomAnchor, constant: -7),
        ])

        let top = UIStackView(arrangedSubviews: [close, backButton, pill, reloadButton, safari])
        top.axis = .horizontal
        top.spacing = 4
        top.alignment = .center
        top.translatesAutoresizingMaskIntoConstraints = false

        // 아래: 이 글 가져오기
        var conf = UIButton.Configuration.filled()
        conf.title = "이 글 가져오기"
        conf.image = UIImage(systemName: "square.and.arrow.down")
        conf.imagePadding = 8
        conf.baseBackgroundColor = Self.ink
        conf.baseForegroundColor = .white
        conf.cornerStyle = .capsule
        conf.buttonSize = .large
        grabButton.configuration = conf
        grabButton.addTarget(self, action: #selector(grabTapped), for: .touchUpInside)

        let hint = UILabel()
        hint.text = Self.isYouTube(startURL) ? "누르면 영어 대본을 펼쳐서 가져와요(몇 초 걸려요)" : "「\(siteName)」에서 읽을 기사를 연 다음 눌러 주세요"
        hint.font = .systemFont(ofSize: 11)
        hint.textColor = .secondaryLabel
        hint.textAlignment = .center

        let bottom = UIStackView(arrangedSubviews: [hint, grabButton])
        bottom.axis = .vertical
        bottom.spacing = 6
        bottom.translatesAutoresizingMaskIntoConstraints = false

        web.translatesAutoresizingMaskIntoConstraints = false
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsBackForwardNavigationGestures = true
        view.addSubview(top)
        view.addSubview(web)
        view.addSubview(bottom)
        let g = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            top.topAnchor.constraint(equalTo: g.topAnchor, constant: 6),
            top.leadingAnchor.constraint(equalTo: g.leadingAnchor, constant: 8),
            top.trailingAnchor.constraint(equalTo: g.trailingAnchor, constant: -8),
            web.topAnchor.constraint(equalTo: top.bottomAnchor, constant: 6),
            web.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            web.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            web.bottomAnchor.constraint(equalTo: bottom.topAnchor, constant: -8),
            bottom.leadingAnchor.constraint(equalTo: g.leadingAnchor, constant: 16),
            bottom.trailingAnchor.constraint(equalTo: g.trailingAnchor, constant: -16),
            bottom.bottomAnchor.constraint(equalTo: g.bottomAnchor, constant: -8),
        ])

        observers = [
            web.observe(\.url) { [weak self] w, _ in DispatchQueue.main.async { self?.urlLabel.text = (w.url?.host ?? "") + (w.url?.path ?? "") } },
            web.observe(\.canGoBack) { [weak self] w, _ in DispatchQueue.main.async { self?.backButton.isEnabled = w.canGoBack } },
        ]
        urlLabel.text = (startURL.host ?? "") + startURL.path
        web.load(URLRequest(url: startURL))
    }

    private func iconButton(_ name: String, _ action: Selector) -> UIButton {
        let b = UIButton(type: .system)
        configure(b, name, action)
        return b
    }

    private func configure(_ b: UIButton, _ name: String, _ action: Selector) {
        b.setImage(UIImage(systemName: name), for: .normal)
        b.tintColor = Self.ink
        b.addTarget(self, action: action, for: .touchUpInside)
        b.widthAnchor.constraint(equalToConstant: 36).isActive = true
        b.heightAnchor.constraint(equalToConstant: 36).isActive = true
    }

    @objc private func closeTapped() { dismiss(animated: true) }
    @objc private func backTapped() { web.goBack() }
    @objc private func reloadTapped() { web.reload() }
    @objc private func safariTapped() { if let u = web.url { UIApplication.shared.open(u) } }

    @objc private func grabTapped() {
        guard let pageURL = web.url else { return }
        grabButton.isEnabled = false
        guard Self.isYouTube(pageURL) else { return grabPage(pageURL) }
        // 유튜브: 사용자가 누른 지금 화면에서 설명을 펼치고 「스크립트 표시」를 눌러, 대본이 나타날 때까지 잠깐 기다린다
        grabButton.configuration?.showsActivityIndicator = true
        web.callAsyncJavaScript(Self.openTranscriptJS, arguments: [:], in: nil, in: .page) { [weak self] _ in
            self?.grabButton.configuration?.showsActivityIndicator = false
            self?.grabPage(pageURL)
        }
    }

    private func grabPage(_ pageURL: URL) {
        web.evaluateJavaScript("document.documentElement.outerHTML") { [weak self] result, _ in
            guard let self = self else { return }
            self.grabButton.isEnabled = true
            guard let html = result as? String, !html.isEmpty else { return }
            let title = self.web.title ?? ""
            self.dismiss(animated: true) { self.onGrab?(pageURL.absoluteString, title, html) }
        }
    }

    private static func isYouTube(_ url: URL) -> Bool {
        guard let h = url.host?.lowercased() else { return false }
        return h == "youtu.be" || h == "youtube.com" || h.hasSuffix(".youtube.com")
    }

    /// 이미 대본이 펼쳐져 있으면(사용자가 언어를 골랐을 수 있다) 그대로 둔다
    private static let openTranscriptJS = """
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const lines = () => document.querySelectorAll('transcript-segment-view-model, ytd-transcript-segment-renderer, ytm-transcript-segment-renderer').length;
    document.querySelectorAll('video').forEach((v) => v.pause());
    for (let i = 0; i < 24 && !lines(); i++) {
      if (i % 6 === 0) {
        const more = document.querySelector('#description #expand, tp-yt-paper-button#expand');
        if (more) more.click();
        await wait(400);
        const show = document.querySelector('ytd-video-description-transcript-section-renderer button')
          || [...document.querySelectorAll('button')].find((b) => /show transcript|스크립트 표시/i.test((b.textContent || '') + (b.ariaLabel || '')));
        if (show) show.click();
      }
      await wait(500);
    }
    if (lines()) await wait(600);
    return lines();
    """

    // 새 창으로 여는 링크(target=_blank)는 같은 화면에서 연다
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if navigationAction.targetFrame == nil { webView.load(navigationAction.request) }
        return nil
    }

    // 앱 열기 링크(mailto · 스토어 등)는 사파리/시스템에 맡긴다
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if let url = navigationAction.request.url, let s = url.scheme?.lowercased(), !["http", "https", "about", "blob", "data"].contains(s) {
            UIApplication.shared.open(url)
            return decisionHandler(.cancel)
        }
        decisionHandler(.allow)
    }
}
