import AVFoundation
import Foundation
import WebKit

/// 섀도잉: 한 문장이 끝나 멈춘 동안 내 목소리를 녹음하고, 바로 한 번 들려준 뒤 지운다.
/// 녹음은 앱의 임시 폴더에 한 개만 두고 「clear」(다음 문장 · 멈춤 · 듣기 끝)에서 지운다. 저장 · 동기화하지 않는다.
///  - 웹앱 → voice { cmd: "start" | "stop" | "play" | "clear" }
///  - 웹앱 ← window.__erVoice({ state: "rec" | "recorded" | "playing" | "played" | "cleared" } · { error: "denied" | "fail" })
final class VoiceRecorder: NSObject, WKScriptMessageHandler, AVAudioPlayerDelegate {
    weak var web: WKWebView?
    private var recorder: AVAudioRecorder?
    private var player: AVAudioPlayer?
    private var saved: (AVAudioSession.Category, AVAudioSession.Mode, AVAudioSession.CategoryOptions)?
    private let file = FileManager.default.temporaryDirectory.appendingPathComponent("er-voice.m4a")

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, message.frameInfo.request.url?.scheme == "app",
              let body = message.body as? [String: Any], let cmd = body["cmd"] as? String else { return }
        switch cmd {
        case "start": start()
        case "stop": stop()
        case "play": play()
        default: clear()
        }
    }

    private func send(_ payload: [String: Any]) {
        guard let data = try? JSONSerialization.data(withJSONObject: payload), let json = String(data: data, encoding: .utf8) else { return }
        DispatchQueue.main.async { [weak self] in
            self?.web?.evaluateJavaScript("window.__erVoice && window.__erVoice(\(json))", completionHandler: nil)
        }
    }

    private func start() {
        AVAudioApplication.requestRecordPermission { [weak self] ok in
            DispatchQueue.main.async {
                guard let self else { return }
                guard ok else { return self.send(["error": "denied"]) }
                self.begin()
            }
        }
    }

    private func begin() {
        player?.stop()
        player = nil
        recorder?.stop()
        try? FileManager.default.removeItem(at: file)
        let s = AVAudioSession.sharedInstance()
        if saved == nil { saved = (s.category, s.mode, s.categoryOptions) }
        do {
            // 스피커로 들리게(수화기로 작게 나오지 않게), 이어폰 · 블루투스도 쓴다
            try s.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker, .allowBluetoothA2DP, .allowBluetoothHFP])
            try s.setActive(true)
            let r = try AVAudioRecorder(url: file, settings: [
                AVFormatIDKey: kAudioFormatMPEG4AAC,
                AVSampleRateKey: 22050,
                AVNumberOfChannelsKey: 1,
                AVEncoderAudioQualityKey: AVAudioQuality.medium.rawValue,
            ])
            guard r.record() else { throw NSError(domain: "voice", code: 1) }
            recorder = r
            send(["state": "rec"])
        } catch {
            restore()
            send(["error": "fail"])
        }
    }

    private func stop() {
        guard let r = recorder else { return }
        let dur = r.currentTime
        r.stop()
        recorder = nil
        send(["state": "recorded", "dur": dur])
    }

    private func play() {
        recorder?.stop()
        recorder = nil
        guard FileManager.default.fileExists(atPath: file.path), let p = try? AVAudioPlayer(contentsOf: file) else {
            return send(["state": "played"])
        }
        p.delegate = self
        p.volume = 1
        player = p
        p.play()
        send(["state": "playing", "dur": p.duration])
    }

    func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
        guard player === self.player else { return }
        send(["state": "played"])
    }

    private func clear() {
        recorder?.stop()
        recorder = nil
        player?.stop()
        player = nil
        try? FileManager.default.removeItem(at: file)
        restore()
        send(["state": "cleared"])
    }

    /// 녹음 전의 소리 설정으로 되돌린다(영상 · 오디오가 원래대로 나오게)
    private func restore() {
        guard let (c, m, o) = saved else { return }
        saved = nil
        let s = AVAudioSession.sharedInstance()
        try? s.setCategory(c, mode: m, options: o)
    }
}
