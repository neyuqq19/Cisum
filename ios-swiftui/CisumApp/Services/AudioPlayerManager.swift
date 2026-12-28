import AVFoundation
import Combine
import Foundation
import MediaPlayer
import UIKit

@MainActor
public final class PlaybackProgressStore: ObservableObject {
    @Published public var currentTime: Double = 0
    @Published public var duration: Double = 0

    public init() {}
}

@MainActor
public final class AudioPlayerManager: ObservableObject {
    public let progress = PlaybackProgressStore()

    @Published public private(set) var currentTrack: Track?
    @Published public private(set) var isPlaying: Bool = false
    @Published public private(set) var isLoadingTrack: Bool = false
    @Published public private(set) var isShuffle: Bool = false
    @Published public private(set) var repeatMode: RepeatMode = .off
    @Published public var volume: Float = 0.85
    @Published public private(set) var isMuted: Bool = false
    @Published public var isFullscreenPresented: Bool = false
    @Published public var isVisualizerActive: Bool = false
    @Published public var playbackError: String?

    private let extractor: YouTubeExtractor
    private let apiClient: CisumAPIClient
    private let artworkCache: ArtworkCache
    private var queueEngine = PlaybackQueueEngine()

    private let cleanup = PlaybackCleanupBox()
    private var remoteCommandsConfigured = false
    private var loadGeneration: Int = 0
    private var artworkGeneration: Int = 0
    private var currentArtwork: MPMediaItemArtwork?
    private var currentArtworkUrl: String = ""
    private var knownDuration: Double = 0

    public init(
        extractor: YouTubeExtractor = YouTubeExtractor(),
        apiClient: CisumAPIClient = CisumAPIClient(),
        artworkCache: ArtworkCache = .shared
    ) {
        self.extractor = extractor
        self.apiClient = apiClient
        self.artworkCache = artworkCache
    }

    deinit {
        cleanup.invalidateAll()
    }

    public func playTrack(
        _ track: Track,
        in trackList: [Track]? = nil,
        at specificIndex: Int? = nil,
        keepShuffleDeck: Bool = false
    ) {
        var activeTrack = track

        let newQueue: [Track]
        let newIndex: Int

        if let specificIndex = specificIndex {
            newQueue = (trackList?.isEmpty == false) ? trackList! : queueEngine.queue
            newIndex = max(0, min(specificIndex, max(0, newQueue.count - 1)))
        } else if let trackList = trackList, !trackList.isEmpty {
            newQueue = trackList
            newIndex = trackList.firstIndex(where: { $0.id == activeTrack.id }) ?? 0
        } else {
            var currentQ = queueEngine.queue
            if let existing = currentQ.firstIndex(where: { $0.id == activeTrack.id }) {
                newQueue = currentQ
                newIndex = existing
            } else {
                currentQ.append(activeTrack)
                newQueue = currentQ
                newIndex = currentQ.count - 1
            }
        }

        queueEngine.setQueue(newQueue, currentIndex: newIndex, keepShuffleDeck: keepShuffleDeck)
        currentTrack = activeTrack
        playbackError = nil
        isLoadingTrack = true
        progress.currentTime = 0
        knownDuration = activeTrack.duration
        progress.duration = activeTrack.duration

        loadGeneration += 1
        let generation = loadGeneration
        cleanup.loadTask?.cancel()
        cleanupCurrentItemObservers()
        cleanup.player?.pause()

        loadArtworkIfNeeded(urlString: activeTrack.thumbnail)

        updateNowPlaying(currentTime: 0, duration: knownDuration, rate: 0)

        cleanup.loadTask = Task { [weak self] in
            guard let self = self else { return }

            if activeTrack.needsYouTubeMatch {
                let query = activeTrack.query ?? "\(activeTrack.title) \(activeTrack.artist)"
                if let matched = try? await self.apiClient.matchYouTube(query: query) {
                    activeTrack.youtubeId = matched.id
                    if activeTrack.thumbnail.isEmpty { activeTrack.thumbnail = matched.thumbnail }
                    if activeTrack.duration <= 0 { activeTrack.duration = matched.duration }
                    guard !Task.isCancelled, self.loadGeneration == generation else { return }
                    self.currentTrack = activeTrack
                    self.queueEngine.updateTrack(at: newIndex, track: activeTrack)
                    self.knownDuration = activeTrack.duration
                    self.progress.duration = activeTrack.duration
                    self.loadArtworkIfNeeded(urlString: activeTrack.thumbnail)
                }
            }

            let videoId = activeTrack.resolvedVideoId
            var extraction = await self.extractor.extractCandidates(videoId: videoId, forceRefresh: false)
            guard !Task.isCancelled, self.loadGeneration == generation else { return }

            if !extraction.urls.isEmpty {
                let ok = await self.tryPlayCandidates(extraction.urls, generation: generation)
                if ok || Task.isCancelled || self.loadGeneration != generation { return }
            }

            // Retry once with refreshed visitorData & URLs
            extraction = await self.extractor.extractCandidates(videoId: videoId, forceRefresh: true)
            guard !Task.isCancelled, self.loadGeneration == generation else { return }

            if !extraction.urls.isEmpty {
                let ok = await self.tryPlayCandidates(extraction.urls, generation: generation)
                if ok || Task.isCancelled || self.loadGeneration != generation { return }
            }

            self.isLoadingTrack = false
            self.isPlaying = false
            let msg = extraction.error ?? "Không tìm thấy nguồn âm thanh khả dụng."
            self.showError("Không phát được bài này: \(msg)")
        }
    }

    private func loadArtworkIfNeeded(urlString: String) {
        guard !urlString.isEmpty, currentArtworkUrl != urlString else { return }
        currentArtworkUrl = urlString
        currentArtwork = nil
        artworkGeneration += 1
        let artGen = artworkGeneration
        cleanup.artworkTask?.cancel()
        cleanup.artworkTask = Task { [weak self] in
            guard let self = self else { return }
            guard let image = await self.artworkCache.loadImage(
                urlString: urlString,
                maxPixelSize: 512
            ) else { return }
            guard !Task.isCancelled, self.artworkGeneration == artGen else { return }
            self.currentArtwork = MPMediaItemArtwork(boundsSize: image.size) { _ in image }
            let snap = self.currentSnapshot()
            self.updateNowPlaying(currentTime: snap.currentTime, duration: snap.duration, rate: snap.rate)
        }
    }

    public func togglePlay() {
        guard currentTrack != nil else { return }
        if isPlaying {
            cleanup.player?.pause()
            isPlaying = false
            let snap = currentSnapshot()
            updateNowPlaying(currentTime: snap.currentTime, duration: snap.duration, rate: 0)
        } else {
            activateAudioSession()
            cleanup.player?.play()
            isPlaying = true
            let snap = currentSnapshot()
            updateNowPlaying(currentTime: snap.currentTime, duration: snap.duration, rate: 1)
        }
    }

    public func playNext(isManualSkip: Bool = true) {
        guard let nextIdx = queueEngine.nextIndex(isManualSkip: isManualSkip) else {
            isPlaying = false
            isLoadingTrack = false
            cleanup.player?.pause()
            let snap = currentSnapshot()
            updateNowPlaying(currentTime: snap.currentTime, duration: snap.duration, rate: 0)
            return
        }
        if !isManualSkip && repeatMode == .one {
            seek(to: 0)
            activateAudioSession()
            cleanup.player?.play()
            isPlaying = true
            return
        }
        let nextTrack = queueEngine.queue[nextIdx]
        playTrack(nextTrack, in: queueEngine.queue, at: nextIdx, keepShuffleDeck: true)
    }

    public func playPrevious() {
        let action = queueEngine.previousAction(currentTime: progress.currentTime)
        switch action {
        case .seekToZero:
            seek(to: 0)
        case .playIndex(let idx):
            guard idx >= 0, idx < queueEngine.queue.count else { return }
            let track = queueEngine.queue[idx]
            playTrack(track, in: queueEngine.queue, at: idx, keepShuffleDeck: true)
        case .none:
            break
        }
    }

    public func seek(to seconds: Double) {
        let clamped = max(0, seconds)
        progress.currentTime = clamped
        guard let player = cleanup.player else { return }
        let target = CMTime(seconds: clamped, preferredTimescale: 600)
        player.seek(to: target) { [weak self] _ in
            Task { @MainActor [weak self] in
                guard let self = self else { return }
                let snap = self.currentSnapshot()
                self.updateNowPlaying(currentTime: clamped, duration: snap.duration, rate: snap.rate)
            }
        }
    }

    public func setVolume(_ value: Float) {
        let clamped = max(0, min(1, value))
        volume = clamped
        isMuted = clamped == 0
        cleanup.player?.volume = clamped
    }

    public func toggleMute() {
        if isMuted {
            isMuted = false
            let restored = volume > 0 ? volume : 0.85
            volume = restored
            cleanup.player?.volume = restored
        } else {
            isMuted = true
            cleanup.player?.volume = 0
        }
    }

    public func setShuffle(_ enabled: Bool) {
        queueEngine.setShuffle(enabled)
        isShuffle = enabled
    }

    public func toggleShuffle() {
        isShuffle = queueEngine.toggleShuffle()
    }

    public func cycleRepeat() {
        repeatMode = queueEngine.cycleRepeat()
    }

    public func clearError() {
        cleanup.errorDismissTask?.cancel()
        playbackError = nil
    }

    // MARK: - AVPlayer Internals

    private func activateAudioSession() {
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.playback, mode: .default, options: [])
        try? session.setActive(true)
    }

    private func ensurePlayerConfigured() -> AVPlayer {
        if let existing = cleanup.player {
            return existing
        }

        let newPlayer = AVPlayer()
        newPlayer.automaticallyWaitsToMinimizeStalling = true
        newPlayer.volume = isMuted ? 0 : volume
        cleanup.player = newPlayer

        let interval = CMTime(seconds: 0.5, preferredTimescale: CMTimeScale(NSEC_PER_SEC))
        cleanup.timeObserver = newPlayer.addPeriodicTimeObserver(forInterval: interval, queue: .main) { [weak self] time in
            Task { @MainActor [weak self] in
                guard let self = self,
                      UIApplication.shared.applicationState == .active else { return }
                let curr = CMTimeGetSeconds(time)
                guard curr.isFinite && curr >= 0 else { return }
                if abs(curr - self.progress.currentTime) >= 0.05 {
                    self.progress.currentTime = curr
                }
                let snap = self.currentSnapshot()
                if snap.duration > 0 && abs(snap.duration - self.progress.duration) > 0.5 {
                    self.progress.duration = snap.duration
                }
            }
        }

        if cleanup.foregroundObserver == nil {
            cleanup.foregroundObserver = NotificationCenter.default.addObserver(
                forName: UIApplication.didBecomeActiveNotification,
                object: nil,
                queue: .main
            ) { [weak self] _ in
                Task { @MainActor [weak self] in
                    guard let self = self else { return }
                    let snap = self.currentSnapshot()
                    self.progress.currentTime = snap.currentTime
                    if snap.duration > 0 {
                        self.progress.duration = snap.duration
                    }
                    self.isPlaying = snap.isPlaying
                    self.updateNowPlaying(currentTime: snap.currentTime, duration: snap.duration, rate: snap.rate)
                }
            }
        }

        if !remoteCommandsConfigured {
            remoteCommandsConfigured = true
            configureRemoteCommands()
        }

        return newPlayer
    }

    private func tryPlayCandidates(_ urls: [URL], generation: Int) async -> Bool {
        for url in urls {
            guard !Task.isCancelled, loadGeneration == generation else { return false }
            let ok = await loadAndStart(url: url, generation: generation)
            if ok { return true }
        }
        return false
    }

    private func loadAndStart(url: URL, generation: Int) async -> Bool {
        activateAudioSession()
        let avPlayer = ensurePlayerConfigured()
        cleanupCurrentItemObservers()

        let item = AVPlayerItem(url: url)
        item.preferredForwardBufferDuration = 15

        cleanup.endObserver = NotificationCenter.default.addObserver(
            forName: .AVPlayerItemDidPlayToEndTime,
            object: item,
            queue: .main
        ) { [weak self] _ in
            Task { @MainActor [weak self] in
                guard let self = self, self.loadGeneration == generation else { return }
                self.playNext(isManualSkip: false)
            }
        }

        let ready: Bool = await withCheckedContinuation { continuation in
            var resumed = false
            let finish: (Bool) -> Void = { [weak self] result in
                guard !resumed else { return }
                resumed = true
                self?.cleanup.statusObservation?.invalidate()
                self?.cleanup.statusObservation = nil
                continuation.resume(returning: result)
            }

            cleanup.statusObservation = item.observe(\.status, options: [.initial, .new]) { observed, _ in
                Task { @MainActor in
                    switch observed.status {
                    case .readyToPlay:
                        finish(true)
                    case .failed:
                        finish(false)
                    case .unknown:
                        break
                    @unknown default:
                        break
                    }
                }
            }

            avPlayer.replaceCurrentItem(with: item)

            Task { @MainActor in
                try? await Task.sleep(nanoseconds: 12_000_000_000)
                finish(false)
            }
        }

        guard ready, !Task.isCancelled, loadGeneration == generation else {
            return false
        }

        avPlayer.play()
        isLoadingTrack = false
        isPlaying = true
        let rawDur = CMTimeGetSeconds(item.duration)
        if rawDur.isFinite && rawDur > 0 {
            knownDuration = rawDur
            progress.duration = rawDur
        }
        updateNowPlaying(currentTime: 0, duration: knownDuration, rate: 1)
        return true
    }

    private func cleanupCurrentItemObservers() {
        cleanup.statusObservation?.invalidate()
        cleanup.statusObservation = nil
        if let endObserver = cleanup.endObserver {
            NotificationCenter.default.removeObserver(endObserver)
            cleanup.endObserver = nil
        }
    }

    private func currentSnapshot() -> (currentTime: Double, duration: Double, rate: Double, isPlaying: Bool) {
        guard let player = cleanup.player else {
            return (progress.currentTime, knownDuration, 0, false)
        }
        let rawCurr = CMTimeGetSeconds(player.currentTime())
        let curr = (rawCurr.isFinite && rawCurr >= 0) ? rawCurr : progress.currentTime
        let rawDur = player.currentItem.map { CMTimeGetSeconds($0.duration) } ?? 0
        let dur = (rawDur.isFinite && rawDur > 0) ? rawDur : knownDuration
        let playing = player.rate > 0 && player.timeControlStatus == .playing
        return (curr, dur.isFinite ? dur : 0, player.rate > 0 ? 1.0 : 0.0, playing)
    }

    private func configureRemoteCommands() {
        let center = MPRemoteCommandCenter.shared()

        center.playCommand.isEnabled = true
        center.playCommand.addTarget { [weak self] _ in
            Task { @MainActor [weak self] in
                guard let self = self, let player = self.cleanup.player else { return }
                self.activateAudioSession()
                player.play()
                self.isPlaying = true
                let snap = self.currentSnapshot()
                self.updateNowPlaying(currentTime: snap.currentTime, duration: snap.duration, rate: 1)
            }
            return .success
        }

        center.pauseCommand.isEnabled = true
        center.pauseCommand.addTarget { [weak self] _ in
            Task { @MainActor [weak self] in
                guard let self = self, let player = self.cleanup.player else { return }
                player.pause()
                self.isPlaying = false
                let snap = self.currentSnapshot()
                self.updateNowPlaying(currentTime: snap.currentTime, duration: snap.duration, rate: 0)
            }
            return .success
        }

        center.togglePlayPauseCommand.isEnabled = true
        center.togglePlayPauseCommand.addTarget { [weak self] _ in
            Task { @MainActor [weak self] in
                self?.togglePlay()
            }
            return .success
        }

        center.nextTrackCommand.isEnabled = true
        center.nextTrackCommand.addTarget { [weak self] _ in
            Task { @MainActor [weak self] in
                self?.playNext(isManualSkip: true)
            }
            return .success
        }

        center.previousTrackCommand.isEnabled = true
        center.previousTrackCommand.addTarget { [weak self] _ in
            Task { @MainActor [weak self] in
                self?.playPrevious()
            }
            return .success
        }

        center.changePlaybackPositionCommand.isEnabled = true
        center.changePlaybackPositionCommand.addTarget { [weak self] event in
            guard let posEvent = event as? MPChangePlaybackPositionCommandEvent else {
                return .commandFailed
            }
            Task { @MainActor [weak self] in
                self?.seek(to: posEvent.positionTime)
            }
            return .success
        }
    }

    private func updateNowPlaying(currentTime: Double, duration: Double, rate: Double) {
        guard let track = currentTrack else {
            MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
            return
        }
        var info: [String: Any] = [
            MPMediaItemPropertyTitle: track.title,
            MPMediaItemPropertyArtist: track.artist,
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

    private func showError(_ message: String) {
        playbackError = message
        cleanup.errorDismissTask?.cancel()
        cleanup.errorDismissTask = Task { @MainActor [weak self] in
            try? await Task.sleep(nanoseconds: 6_000_000_000)
            guard !Task.isCancelled else { return }
            self?.playbackError = nil
        }
    }
}

private final class PlaybackCleanupBox: @unchecked Sendable {
    var player: AVPlayer?
    var statusObservation: NSKeyValueObservation?
    var endObserver: NSObjectProtocol?
    var foregroundObserver: NSObjectProtocol?
    var timeObserver: Any?
    var loadTask: Task<Void, Never>?
    var artworkTask: Task<Void, Never>?
    var errorDismissTask: Task<Void, Never>?

    func invalidateAll() {
        loadTask?.cancel()
        artworkTask?.cancel()
        errorDismissTask?.cancel()
        statusObservation?.invalidate()
        statusObservation = nil
        if let endObserver = endObserver {
            NotificationCenter.default.removeObserver(endObserver)
            self.endObserver = nil
        }
        if let foregroundObserver = foregroundObserver {
            NotificationCenter.default.removeObserver(foregroundObserver)
            self.foregroundObserver = nil
        }
        if let timeObserver = timeObserver {
            player?.removeTimeObserver(timeObserver)
            self.timeObserver = nil
        }
    }
}
