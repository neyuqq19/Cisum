import SwiftUI
import Capacitor
import AuthenticationServices
import AVFoundation
import ImageIO
import MediaPlayer
import UIKit

open class CisumViewController: CAPBridgeViewController {
    open override func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(CisumNativePlugin())
    }
}

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        CisumViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

@objc(CisumNativePlugin)
public class CisumNativePlugin: CAPPlugin, CAPBridgedPlugin, ASWebAuthenticationPresentationContextProviding {
    public let identifier = "CisumNativePlugin"
    public let jsName = "CisumNative"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "startWebAuth", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "playAudio", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pause", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "resume", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "seek", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setVolume", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise)
    ]

    private var authSession: ASWebAuthenticationSession?
    private var player: AVPlayer?
    private var statusObservation: NSKeyValueObservation?
    private var endObserver: NSObjectProtocol?
    private var timeObserver: Any?
    private var remoteCommandsConfigured = false
    private var loadGeneration: Int = 0
    private var pendingPlayCall: CAPPluginCall?
    private var currentTitle: String = ""
    private var currentArtist: String = ""
    private var currentArtworkUrl: String = ""
    private var currentKnownDuration: Double = 0
    private var currentArtwork: MPMediaItemArtwork?
    private var artworkGeneration: Int = 0
    private var artworkTask: URLSessionDataTask?
    private var foregroundObserver: NSObjectProtocol?
    private let artworkCache: NSCache<NSString, UIImage> = {
        let cache = NSCache<NSString, UIImage>()
        cache.countLimit = 20
        cache.totalCostLimit = 8 * 1024 * 1024
        return cache
    }()

    public func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        if let activeWindow = scenes
            .flatMap({ $0.windows })
            .first(where: { $0.isKeyWindow }) {
            return activeWindow
        }
        if let firstWindow = scenes.flatMap({ $0.windows }).first {
            return firstWindow
        }
        return ASPresentationAnchor()
    }

    // MARK: - ASWebAuthenticationSession (Google Sign-In)

    @objc func startWebAuth(_ call: CAPPluginCall) {
        guard let urlString = call.getString("url"),
              let authURL = URL(string: urlString) else {
            call.reject("Invalid auth URL")
            return
        }
        let callbackScheme = call.getString("callbackScheme") ?? "cisum"

        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            self.authSession?.cancel()

            let session = ASWebAuthenticationSession(
                url: authURL,
                callbackURLScheme: callbackScheme
            ) { [weak self] callbackURL, error in
                DispatchQueue.main.async {
                    self?.authSession = nil
                    if let error = error {
                        let nsErr = error as NSError
                        if nsErr.domain == ASWebAuthenticationSessionErrorDomain &&
                            nsErr.code == ASWebAuthenticationSessionError.canceledLogin.rawValue {
                            call.reject("Người dùng đã hủy đăng nhập.", "CANCELLED")
                        } else {
                            call.reject(error.localizedDescription)
                        }
                        return
                    }
                    guard let callbackURL = callbackURL else {
                        call.reject("Không nhận được callback URL xác thực.")
                        return
                    }
                    call.resolve(["url": callbackURL.absoluteString])
                }
            }

            session.presentationContextProvider = self
            session.prefersEphemeralWebBrowserSession = false
            self.authSession = session
            if !session.start() {
                self.authSession = nil
                call.reject("Không thể mở cửa sổ xác thực.")
            }
        }
    }

    // MARK: - Native AVPlayer Audio Playback

    private func currentPlaybackSnapshot() -> (currentTime: Double, duration: Double, rate: Double, isPlaying: Bool) {
        guard let player = self.player else {
            return (0, self.currentKnownDuration, 0.0, false)
        }
        let rawCurr = CMTimeGetSeconds(player.currentTime())
        let curr = (rawCurr.isFinite && rawCurr >= 0) ? rawCurr : 0
        let rawDur = player.currentItem.map { CMTimeGetSeconds($0.duration) } ?? 0
        let dur = (rawDur.isFinite && rawDur > 0) ? rawDur : self.currentKnownDuration
        let isPlaying = player.rate > 0 && player.timeControlStatus == .playing
        return (curr, dur.isFinite ? dur : 0, player.rate > 0 ? 1.0 : 0.0, isPlaying)
    }

    private func notifyTimeUpdateSnapshot() {
        let snap = currentPlaybackSnapshot()
        notifyListeners("timeupdate", data: [
            "currentTime": snap.currentTime,
            "duration": snap.duration,
            "isPlaying": snap.isPlaying
        ])
    }

    private func ensurePlayerConfigured() -> AVPlayer {
        if let existing = player {
            return existing
        }

        let newPlayer = AVPlayer()
        newPlayer.automaticallyWaitsToMinimizeStalling = true
        player = newPlayer

        let interval = CMTime(seconds: 0.5, preferredTimescale: CMTimeScale(NSEC_PER_SEC))
        timeObserver = newPlayer.addPeriodicTimeObserver(forInterval: interval, queue: .main) { [weak self] time in
            guard let self = self,
                  let player = self.player,
                  UIApplication.shared.applicationState == .active else { return }
            let curr = CMTimeGetSeconds(time)
            let snap = self.currentPlaybackSnapshot()
            if curr.isFinite && curr >= 0 {
                self.notifyListeners("timeupdate", data: [
                    "currentTime": curr,
                    "duration": snap.duration,
                    "isPlaying": snap.isPlaying
                ])
            }
        }

        if foregroundObserver == nil {
            foregroundObserver = NotificationCenter.default.addObserver(
                forName: UIApplication.didBecomeActiveNotification,
                object: nil,
                queue: .main
            ) { [weak self] _ in
                guard let self = self, self.player != nil else { return }
                let snap = self.currentPlaybackSnapshot()
                self.updateNowPlaying(currentTime: snap.currentTime, duration: snap.duration, rate: snap.rate)
                self.notifyTimeUpdateSnapshot()
            }
        }

        if !remoteCommandsConfigured {
            remoteCommandsConfigured = true
            configureRemoteCommands()
        }

        return newPlayer
    }

    private func activateAudioSession() {
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.playback, mode: .default, options: [])
        try? session.setActive(true)
    }

    private func configureRemoteCommands() {
        let center = MPRemoteCommandCenter.shared()

        center.playCommand.isEnabled = true
        center.playCommand.addTarget { [weak self] _ in
            guard let self = self, let player = self.player else { return .noSuchContent }
            self.activateAudioSession()
            player.play()
            let snap = self.currentPlaybackSnapshot()
            self.updateNowPlaying(currentTime: snap.currentTime, duration: snap.duration, rate: 1.0)
            self.notifyListeners("remoteCommand", data: ["action": "play"])
            return .success
        }

        center.pauseCommand.isEnabled = true
        center.pauseCommand.addTarget { [weak self] _ in
            guard let self = self, let player = self.player else { return .noSuchContent }
            player.pause()
            let snap = self.currentPlaybackSnapshot()
            self.updateNowPlaying(currentTime: snap.currentTime, duration: snap.duration, rate: 0.0)
            self.notifyListeners("remoteCommand", data: ["action": "pause"])
            return .success
        }

        center.togglePlayPauseCommand.isEnabled = true
        center.togglePlayPauseCommand.addTarget { [weak self] _ in
            guard let self = self, let player = self.player else { return .noSuchContent }
            let snap = self.currentPlaybackSnapshot()
            if player.rate > 0 {
                player.pause()
                self.updateNowPlaying(currentTime: snap.currentTime, duration: snap.duration, rate: 0.0)
                self.notifyListeners("remoteCommand", data: ["action": "pause"])
            } else {
                self.activateAudioSession()
                player.play()
                self.updateNowPlaying(currentTime: snap.currentTime, duration: snap.duration, rate: 1.0)
                self.notifyListeners("remoteCommand", data: ["action": "play"])
            }
            return .success
        }

        center.nextTrackCommand.isEnabled = true
        center.nextTrackCommand.addTarget { [weak self] _ in
            self?.notifyListeners("remoteCommand", data: ["action": "next"])
            return .success
        }

        center.previousTrackCommand.isEnabled = true
        center.previousTrackCommand.addTarget { [weak self] _ in
            self?.notifyListeners("remoteCommand", data: ["action": "previous"])
            return .success
        }

        center.changePlaybackPositionCommand.isEnabled = true
        center.changePlaybackPositionCommand.addTarget { [weak self] event in
            guard let self = self,
                  let player = self.player,
                  let posEvent = event as? MPChangePlaybackPositionCommandEvent else {
                return .commandFailed
            }
            let target = CMTime(seconds: posEvent.positionTime, preferredTimescale: 600)
            player.seek(to: target)
            let snap = self.currentPlaybackSnapshot()
            self.updateNowPlaying(currentTime: max(0, posEvent.positionTime), duration: snap.duration, rate: snap.rate)
            self.notifyListeners("remoteCommand", data: [
                "action": "seek",
                "time": posEvent.positionTime
            ])
            return .success
        }
    }

    private func updateNowPlaying(currentTime: Double, duration: Double, rate: Double) {
        var info: [String: Any] = [
            MPMediaItemPropertyTitle: currentTitle,
            MPMediaItemPropertyArtist: currentArtist,
            MPNowPlayingInfoPropertyElapsedPlaybackTime: currentTime.isFinite ? max(0, currentTime) : 0,
            MPNowPlayingInfoPropertyPlaybackRate: rate
        ]
        if duration.isFinite && duration > 0 {
            info[MPMediaItemPropertyPlaybackDuration] = duration
        }
        if let artwork = currentArtwork {
            info[MPMediaItemPropertyArtwork] = artwork
        }
        MPNowPlayingInfoCenter.default().nowPlayingInfo = info
    }

    private func downsampleImage(data: Data, maxPixelSize: CGFloat = 512) -> UIImage? {
        let sourceOptions = [kCGImageSourceShouldCache: false] as CFDictionary
        guard let source = CGImageSourceCreateWithData(data as CFData, sourceOptions) else {
            return nil
        }
        let options: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceShouldCacheImmediately: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceThumbnailMaxPixelSize: maxPixelSize
        ]
        guard let cgImage = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) else {
            return nil
        }
        return UIImage(cgImage: cgImage)
    }

    private func applyArtworkImage(_ image: UIImage, generation: Int) {
        let artwork = MPMediaItemArtwork(boundsSize: image.size) { _ in image }
        DispatchQueue.main.async { [weak self] in
            guard let self = self, self.artworkGeneration == generation else { return }
            self.currentArtwork = artwork
            let snap = self.currentPlaybackSnapshot()
            self.updateNowPlaying(currentTime: snap.currentTime, duration: snap.duration, rate: snap.rate)
        }
    }

    private func fetchArtwork(urlString: String, generation: Int) {
        artworkTask?.cancel()
        artworkTask = nil
        guard !urlString.isEmpty, let url = URL(string: urlString) else { return }

        let cacheKey = urlString as NSString
        if let cached = artworkCache.object(forKey: cacheKey) {
            applyArtworkImage(cached, generation: generation)
            return
        }

        var taskRef: URLSessionDataTask?
        let task = URLSession.shared.dataTask(with: url) { [weak self] data, _, _ in
            guard let self = self else { return }
            DispatchQueue.main.async {
                if self.artworkTask === taskRef {
                    self.artworkTask = nil
                }
                guard self.artworkGeneration == generation,
                      let data = data,
                      let image = self.downsampleImage(data: data, maxPixelSize: 512) else { return }
                let cost = Int(image.size.width * image.size.height * image.scale * image.scale * 4)
                self.artworkCache.setObject(image, forKey: cacheKey, cost: cost)
                self.currentArtwork = MPMediaItemArtwork(boundsSize: image.size) { _ in image }
                let snap = self.currentPlaybackSnapshot()
                self.updateNowPlaying(currentTime: snap.currentTime, duration: snap.duration, rate: snap.rate)
            }
        }
        taskRef = task
        artworkTask = task
        task.resume()
    }

    private func cleanupCurrentItemObservers() {
        statusObservation?.invalidate()
        statusObservation = nil
        if let observer = endObserver {
            NotificationCenter.default.removeObserver(observer)
            endObserver = nil
        }
    }

    @objc func playAudio(_ call: CAPPluginCall) {
        guard let urlString = call.getString("url"),
              let mediaUrl = URL(string: urlString) else {
            call.reject("Invalid audio URL")
            return
        }

        let title = call.getString("title") ?? ""
        let artist = call.getString("artist") ?? ""
        let artworkUrl = call.getString("artworkUrl") ?? ""
        let knownDuration = call.getDouble("duration") ?? 0

        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }

            // Cancel any previous pending load call cleanly
            if let oldCall = self.pendingPlayCall {
                oldCall.reject("Cancelled by newer track", "ABORTED")
                self.pendingPlayCall = nil
            }

            self.cleanupCurrentItemObservers()
            self.loadGeneration += 1
            let gen = self.loadGeneration

            self.currentTitle = title
            self.currentArtist = artist
            self.currentKnownDuration = knownDuration
            if self.currentArtworkUrl != artworkUrl {
                self.artworkTask?.cancel()
                self.artworkTask = nil
                self.currentArtworkUrl = artworkUrl
                self.currentArtwork = nil
                self.artworkGeneration += 1
                self.fetchArtwork(urlString: artworkUrl, generation: self.artworkGeneration)
            }

            self.activateAudioSession()
            let player = self.ensurePlayerConfigured()
            let item = AVPlayerItem(url: mediaUrl)
            item.preferredForwardBufferDuration = 15
            self.pendingPlayCall = call

            self.endObserver = NotificationCenter.default.addObserver(
                forName: .AVPlayerItemDidPlayToEndTime,
                object: item,
                queue: .main
            ) { [weak self] _ in
                guard let self = self, self.loadGeneration == gen else { return }
                self.notifyListeners("ended", data: [:])
            }

            var resolved = false
            self.statusObservation = item.observe(\.status, options: [.initial, .new]) { [weak self] observedItem, _ in
                DispatchQueue.main.async {
                    guard let self = self, self.loadGeneration == gen, !resolved else { return }
                    switch observedItem.status {
                    case .readyToPlay:
                        resolved = true
                        self.pendingPlayCall = nil
                        self.statusObservation?.invalidate()
                        self.statusObservation = nil
                        player.play()
                        let rawDur = CMTimeGetSeconds(observedItem.duration)
                        let dur = (rawDur.isFinite && rawDur > 0) ? rawDur : self.currentKnownDuration
                        self.currentKnownDuration = dur
                        self.updateNowPlaying(currentTime: 0, duration: dur, rate: 1.0)
                        call.resolve([
                            "ok": true,
                            "duration": dur.isFinite ? dur : 0
                        ])
                    case .failed:
                        resolved = true
                        self.pendingPlayCall = nil
                        self.statusObservation?.invalidate()
                        self.statusObservation = nil
                        let msg = observedItem.error?.localizedDescription ?? "AVPlayer failed to load stream"
                        call.reject(msg)
                    case .unknown:
                        break
                    @unknown default:
                        break
                    }
                }
            }

            player.replaceCurrentItem(with: item)
            self.updateNowPlaying(currentTime: 0, duration: knownDuration, rate: 0.0)

            DispatchQueue.main.asyncAfter(deadline: .now() + 12.0) { [weak self] in
                guard let self = self, self.loadGeneration == gen, !resolved else { return }
                resolved = true
                self.pendingPlayCall = nil
                self.statusObservation?.invalidate()
                self.statusObservation = nil
                call.reject("Timed out loading audio stream")
            }
        }
    }

    @objc func pause(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            self.player?.pause()
            let curr = self.player.map { CMTimeGetSeconds($0.currentTime()) } ?? 0
            let rawDur = self.player?.currentItem.map { CMTimeGetSeconds($0.duration) } ?? 0
            let dur = (rawDur.isFinite && rawDur > 0) ? rawDur : self.currentKnownDuration
            self.updateNowPlaying(currentTime: curr, duration: dur, rate: 0.0)
            call.resolve(["ok": true])
        }
    }

    @objc func resume(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            self.activateAudioSession()
            self.player?.play()
            let curr = self.player.map { CMTimeGetSeconds($0.currentTime()) } ?? 0
            let rawDur = self.player?.currentItem.map { CMTimeGetSeconds($0.duration) } ?? 0
            let dur = (rawDur.isFinite && rawDur > 0) ? rawDur : self.currentKnownDuration
            self.updateNowPlaying(currentTime: curr, duration: dur, rate: 1.0)
            call.resolve(["ok": true])
        }
    }

    @objc func seek(_ call: CAPPluginCall) {
        let time = call.getDouble("time") ?? 0
        DispatchQueue.main.async { [weak self] in
            guard let self = self, let player = self.player else {
                call.resolve(["ok": false])
                return
            }
            let target = CMTime(seconds: max(0, time), preferredTimescale: 600)
            player.seek(to: target) { [weak self] _ in
                DispatchQueue.main.async {
                    guard let self = self else {
                        call.resolve(["ok": true])
                        return
                    }
                    let snap = self.currentPlaybackSnapshot()
                    self.updateNowPlaying(currentTime: max(0, time), duration: snap.duration, rate: snap.rate)
                    call.resolve(["ok": true])
                }
            }
        }
    }

    @objc func setVolume(_ call: CAPPluginCall) {
        let vol = Float(max(0, min(1, call.getDouble("volume") ?? 1.0)))
        DispatchQueue.main.async { [weak self] in
            self?.player?.volume = vol
            call.resolve(["ok": true])
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            self.loadGeneration += 1
            if let oldCall = self.pendingPlayCall {
                oldCall.reject("Stopped", "ABORTED")
                self.pendingPlayCall = nil
            }
            self.artworkTask?.cancel()
            self.artworkTask = nil
            self.cleanupCurrentItemObservers()
            self.player?.pause()
            self.player?.replaceCurrentItem(with: nil)
            MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
            call.resolve(["ok": true])
        }
    }

    deinit {
        artworkTask?.cancel()
        cleanupCurrentItemObservers()
        if let observer = foregroundObserver {
            NotificationCenter.default.removeObserver(observer)
        }
        if let observer = timeObserver {
            player?.removeTimeObserver(observer)
        }
    }
}
