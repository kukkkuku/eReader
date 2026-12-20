import AVFoundation
import Foundation
import Speech
import WebKit

/// 기사 오디오(VOA mp3 등)를 기기 음성 인식으로 한 번 듣고, 단어마다 몇 초에 나오는지 찾는다.
/// 이 시각으로 읽는 문장과 오디오를 잇는다(문장 따라가기 · 섀도잉). 유튜브 · TED는 대본에 시각이 있어 필요 없다.
///  - 웹앱 → transcribe { id, url } · { id, cancel: true }
///  - 웹앱 ← window.__erTranscribe(id, { p: 0~1 }) · { cues: [[초, 단어], …], onDevice } · { error }
/// 영어 음성 인식이 기기에 있으면 기기 안에서만 처리하고, 없으면 애플 음성 인식 서버를 쓴다(onDevice로 알려 준다).
/// 서버는 한 번에 약 1분까지만 들으므로 50초씩 나눠 듣는다.
final class Transcriber: NSObject, WKScriptMessageHandler {
    weak var web: WKWebView?
    private var tasks: [Int: Task<Void, Never>] = [:]

    private struct Fail: LocalizedError {
        let message: String
        var errorDescription: String? { message }
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, message.frameInfo.request.url?.scheme == "app",
              let body = message.body as? [String: Any], let id = body["id"] as? Int else { return }
        if body["cancel"] as? Bool == true {
            tasks[id]?.cancel()
            tasks[id] = nil
            return
        }
        guard let s = body["url"] as? String, let url = URL(string: s), url.scheme?.lowercased() == "https" else {
            send(id, ["error": "오디오 주소가 올바르지 않아요"])
            return
        }
        tasks[id]?.cancel()
        tasks[id] = Task { [weak self] in
            await self?.run(id, url)
            await MainActor.run { self?.tasks[id] = nil }
        }
    }

    private func send(_ id: Int, _ payload: [String: Any]) {
        guard let data = try? JSONSerialization.data(withJSONObject: payload), let json = String(data: data, encoding: .utf8) else { return }
        DispatchQueue.main.async { [weak self] in
            self?.web?.evaluateJavaScript("window.__erTranscribe && window.__erTranscribe(\(id), \(json))", completionHandler: nil)
        }
    }

    private func authorize() async -> Bool {
        let now = SFSpeechRecognizer.authorizationStatus()
        if now == .authorized { return true }
        if now != .notDetermined { return false }
        return await withCheckedContinuation { cont in
            SFSpeechRecognizer.requestAuthorization { cont.resume(returning: $0 == .authorized) }
        }
    }

    private func run(_ id: Int, _ url: URL) async {
        let file = FileManager.default.temporaryDirectory.appendingPathComponent("er-audio-\(id).\(url.pathExtension.isEmpty ? "mp3" : url.pathExtension)")
        defer { try? FileManager.default.removeItem(at: file) }
        do {
            guard await authorize() else { throw Fail(message: "음성 인식이 꺼져 있어요. 아이폰 설정 → 영어 서재에서 음성 인식을 켜 주세요") }
            guard let rec = SFSpeechRecognizer(locale: Locale(identifier: "en-US")), rec.isAvailable else {
                throw Fail(message: "지금은 영어 음성 인식을 쓸 수 없어요. 잠시 뒤에 다시 해 주세요")
            }
            var onDevice = rec.supportsOnDeviceRecognition
            send(id, ["p": 0.01])

            let (tmp, resp) = try await URLSession.shared.download(from: url)
            if let code = (resp as? HTTPURLResponse)?.statusCode, !(200..<300).contains(code) { throw Fail(message: "오디오를 받지 못했어요(\(code))") }
            try? FileManager.default.removeItem(at: file)
            try FileManager.default.moveItem(at: tmp, to: file)

            let audio = try AVAudioFile(forReading: file)
            let src = audio.processingFormat
            guard let dst = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: 16000, channels: 1, interleaved: false),
                  let conv = AVAudioConverter(from: src, to: dst) else { throw Fail(message: "이 오디오 형식은 읽지 못해요") }
            let total = audio.length
            let step = AVAudioFramePosition(src.sampleRate * 50)
            var cues: [[Any]] = []
            var pos: AVAudioFramePosition = 0
            while pos < total {
                try Task.checkCancellation()
                let n = AVAudioFrameCount(min(step, total - pos))
                guard let input = AVAudioPCMBuffer(pcmFormat: src, frameCapacity: n) else { break }
                audio.framePosition = pos
                try audio.read(into: input, frameCount: n)
                let offset = Double(pos) / src.sampleRate
                pos += AVAudioFramePosition(n)
                guard let mono = convert(input, conv, dst) else { continue }
                var segs: [SFTranscriptionSegment]
                do {
                    segs = try await recognize(rec, mono, onDevice: onDevice)
                } catch where onDevice && !(error is CancellationError) {
                    // 기기 안 영어 인식이 준비되지 않았으면(모델 없음 · 시뮬레이터) 애플 음성 인식 서버로 다시 듣는다
                    onDevice = false
                    segs = try await recognize(rec, mono, onDevice: false)
                }
                for seg in segs {
                    let w = seg.substring.trimmingCharacters(in: .whitespaces)
                    if !w.isEmpty { cues.append([((offset + seg.timestamp) * 100).rounded() / 100, w]) }
                }
                send(id, ["p": min(0.99, Double(pos) / Double(max(1, total)))])
            }
            if cues.isEmpty { throw Fail(message: "오디오에서 영어를 알아듣지 못했어요") }
            send(id, ["cues": cues, "onDevice": onDevice])
        } catch is CancellationError {
            // 화면을 닫았다
        } catch {
            send(id, ["error": (error as? Fail)?.message ?? "음성 인식을 하지 못했어요: \(error.localizedDescription)"])
        }
    }

    /// 음성 인식이 듣기 좋은 모양(16kHz 한 채널)으로 바꾼다
    private func convert(_ input: AVAudioPCMBuffer, _ conv: AVAudioConverter, _ dst: AVAudioFormat) -> AVAudioPCMBuffer? {
        conv.reset()
        let cap = AVAudioFrameCount(Double(input.frameLength) * dst.sampleRate / input.format.sampleRate) + 1024
        guard let out = AVAudioPCMBuffer(pcmFormat: dst, frameCapacity: cap) else { return nil }
        var fed = false
        var err: NSError?
        conv.convert(to: out, error: &err) { _, status in
            if fed {
                status.pointee = .endOfStream
                return nil
            }
            fed = true
            status.pointee = .haveData
            return input
        }
        return err == nil && out.frameLength > 0 ? out : nil
    }

    private final class Once {
        private let lock = NSLock()
        private var done = false
        func claim() -> Bool {
            lock.lock()
            defer { lock.unlock() }
            if done { return false }
            done = true
            return true
        }
    }

    private func recognize(_ rec: SFSpeechRecognizer, _ buf: AVAudioPCMBuffer, onDevice: Bool) async throws -> [SFTranscriptionSegment] {
        let req = SFSpeechAudioBufferRecognitionRequest()
        req.requiresOnDeviceRecognition = onDevice
        req.shouldReportPartialResults = false
        req.taskHint = .dictation
        if #available(iOS 16, *) { req.addsPunctuation = false }
        req.append(buf)
        req.endAudio()
        let once = Once()
        var task: SFSpeechRecognitionTask?
        return try await withTaskCancellationHandler {
            try await withCheckedThrowingContinuation { (cont: CheckedContinuation<[SFTranscriptionSegment], Error>) in
                task = rec.recognitionTask(with: req) { result, error in
                    if let result, result.isFinal {
                        if once.claim() { cont.resume(returning: result.bestTranscription.segments) }
                    } else if let error {
                        guard once.claim() else { return }
                        // 말소리가 없는 조각(음악 · 침묵)은 빈 결과로 넘어간다
                        let code = (error as NSError).code
                        if code == 1110 || code == 203 || code == 216 { cont.resume(returning: []) } else { cont.resume(throwing: error) }
                    }
                }
            }
        } onCancel: {
            task?.cancel()
        }
    }
}
