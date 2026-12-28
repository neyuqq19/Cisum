import SwiftUI

private struct FullscreenScrubber: View {
    @ObservedObject var progress: PlaybackProgressStore
    let onSeek: (Double) -> Void

    @State private var isDragging = false
    @State private var dragValue: Double = 0

    private var activeValue: Double {
        isDragging ? dragValue : progress.currentTime
    }

    private var maxDuration: Double {
        max(1, progress.duration)
    }

    var body: some View {
        VStack(spacing: 6) {
            Slider(
                value: Binding(
                    get: { min(max(0, activeValue), maxDuration) },
                    set: { newValue in
                        dragValue = newValue
                        if !isDragging {
                            onSeek(newValue)
                        }
                    }
                ),
                in: 0...maxDuration,
                onEditingChanged: { editing in
                    isDragging = editing
                    if editing {
                        dragValue = progress.currentTime
                    } else {
                        onSeek(dragValue)
                    }
                }
            )
            .tint(CisumTheme.accent)

            HStack {
                Text(TimeFormatter.mmss(activeValue))
                Spacer()
                Text(TimeFormatter.mmss(progress.duration))
            }
            .font(.system(size: 12, design: .monospaced))
            .foregroundColor(CisumTheme.textMuted)
        }
    }
}

public struct FullscreenPlayerView: View {
    @EnvironmentObject private var audio: AudioPlayerManager
    @EnvironmentObject private var library: LibraryStore
    @EnvironmentObject private var auth: AuthManager
    @Environment(\.dismiss) private var dismiss

    public init() {}

    public var body: some View {
        ZStack {
            CisumTheme.bgDeepest.ignoresSafeArea()

            if let track = audio.currentTrack {
                // Hardware-accelerated compact blurred backdrop
                GeometryReader { proxy in
                    CachedArtworkView(
                        urlString: ThumbnailURL.compact(track.thumbnail),
                        maxPixelSize: 120,
                        cornerRadius: 0
                    )
                    .frame(width: proxy.size.width, height: proxy.size.height)
                    .blur(radius: 28)
                    .opacity(0.35)
                }
                .ignoresSafeArea()

                Rectangle()
                    .fill(.ultraThinMaterial)
                    .opacity(0.65)
                    .ignoresSafeArea()

                LinearGradient(
                    colors: [CisumTheme.bgDeepest.opacity(0.25), CisumTheme.bgDeepest.opacity(0.92)],
                    startPoint: .top,
                    endPoint: .bottom
                )
                .ignoresSafeArea()

                VStack(spacing: 20) {
                    // Top bar
                    HStack {
                        Button {
                            dismiss()
                        } label: {
                            Image(systemName: "chevron.down")
                                .font(.system(size: 20, weight: .medium))
                                .foregroundColor(CisumTheme.textSecondary)
                                .frame(width: 40, height: 40)
                        }

                        Spacer()

                        VStack(spacing: 2) {
                            Text("Đang phát")
                                .font(.system(size: 12, weight: .medium))
                                .foregroundColor(CisumTheme.textPrimary)
                            Text("Cisum")
                                .font(.system(size: 11))
                                .foregroundColor(CisumTheme.textMuted)
                        }

                        Spacer()

                        Button {
                            audio.isVisualizerActive.toggle()
                        } label: {
                            Image(systemName: "waveform.path.ecg")
                                .font(.system(size: 18))
                                .foregroundColor(audio.isVisualizerActive ? CisumTheme.accent : CisumTheme.textSecondary)
                                .frame(width: 40, height: 40)
                        }
                    }

                    Spacer(minLength: 4)

                    // Artwork (512px max)
                    ZStack(alignment: .bottom) {
                        CachedArtworkView(
                            urlString: track.thumbnail,
                            maxPixelSize: 512,
                            cornerRadius: CisumTheme.radiusLG
                        )
                        .aspectRatio(1, contentMode: .fit)
                        .frame(maxWidth: 340)
                        .shadow(color: .black.opacity(0.55), radius: 24, x: 0, y: 12)

                        if audio.isVisualizerActive && audio.isPlaying {
                            EqualizerBadge()
                                .padding(.bottom, 12)
                        }
                    }

                    Spacer(minLength: 4)

                    // Track meta + Heart
                    let liked = library.isLiked(track.id)
                    HStack(spacing: 12) {
                        VStack(alignment: .leading, spacing: 4) {
                            Text(track.title)
                                .font(.system(size: 20, weight: .medium))
                                .foregroundColor(CisumTheme.textPrimary)
                                .lineLimit(1)
                            Text(track.artist)
                                .font(.system(size: 15))
                                .foregroundColor(CisumTheme.textSecondary)
                                .lineLimit(1)
                        }

                        Spacer()

                        Button {
                            library.toggleLike(track, auth: auth)
                        } label: {
                            Image(systemName: liked ? "heart.fill" : "heart")
                                .font(.system(size: 20))
                                .foregroundColor(liked ? CisumTheme.accent : CisumTheme.textSecondary)
                                .frame(width: 40, height: 40)
                        }
                    }

                    // Isolated Scrubber
                    FullscreenScrubber(progress: audio.progress) { target in
                        audio.seek(to: target)
                    }

                    // Playback controls
                    HStack(spacing: 24) {
                        Button {
                            audio.toggleShuffle()
                        } label: {
                            Image(systemName: "shuffle")
                                .font(.system(size: 18))
                                .foregroundColor(audio.isShuffle ? CisumTheme.accent : CisumTheme.textSecondary)
                                .frame(width: 36, height: 36)
                        }

                        Button {
                            audio.playPrevious()
                        } label: {
                            Image(systemName: "backward.fill")
                                .font(.system(size: 24))
                                .foregroundColor(CisumTheme.textPrimary)
                                .frame(width: 44, height: 44)
                        }

                        Button {
                            audio.togglePlay()
                        } label: {
                            ZStack {
                                Circle()
                                    .fill(CisumTheme.textPrimary)
                                    .frame(width: 64, height: 64)
                                if audio.isLoadingTrack {
                                    ProgressView()
                                        .tint(CisumTheme.bgDeepest)
                                } else {
                                    Image(systemName: audio.isPlaying ? "pause.fill" : "play.fill")
                                        .font(.system(size: 24, weight: .semibold))
                                        .foregroundColor(CisumTheme.bgDeepest)
                                        .offset(x: audio.isPlaying ? 0 : 2)
                                }
                            }
                        }

                        Button {
                            audio.playNext(isManualSkip: true)
                        } label: {
                            Image(systemName: "forward.fill")
                                .font(.system(size: 24))
                                .foregroundColor(CisumTheme.textPrimary)
                                .frame(width: 44, height: 44)
                        }

                        Button {
                            audio.cycleRepeat()
                        } label: {
                            Image(systemName: audio.repeatMode == .one ? "repeat.1" : "repeat")
                                .font(.system(size: 18))
                                .foregroundColor(audio.repeatMode != .off ? CisumTheme.accent : CisumTheme.textSecondary)
                                .frame(width: 36, height: 36)
                        }
                    }

                    // Volume
                    HStack(spacing: 12) {
                        Button {
                            audio.toggleMute()
                        } label: {
                            Image(systemName: audio.isMuted || audio.volume == 0 ? "speaker.slash.fill" : "speaker.wave.2.fill")
                                .font(.system(size: 16))
                                .foregroundColor(CisumTheme.textSecondary)
                                .frame(width: 28, height: 28)
                        }

                        Slider(
                            value: Binding(
                                get: { audio.isMuted ? 0 : audio.volume },
                                set: { audio.setVolume($0) }
                            ),
                            in: 0...1
                        )
                        .tint(CisumTheme.textPrimary)
                    }
                    .padding(.top, 4)
                }
                .padding(.horizontal, 24)
                .padding(.vertical, 16)
            }
        }
        .preferredColorScheme(.dark)
    }
}

private struct EqualizerBadge: View {
    @State private var pulse = false

    var body: some View {
        HStack(alignment: .bottom, spacing: 4) {
            ForEach(0..<6, id: \.self) { idx in
                RoundedRectangle(cornerRadius: 1)
                    .fill(CisumTheme.accent)
                    .frame(width: 3, height: pulse ? CGFloat(8 + ((idx * 5) % 12)) : CGFloat(6 + ((idx * 3) % 8)))
                    .animation(
                        .easeInOut(duration: 0.45 + Double(idx) * 0.08).repeatForever(autoreverses: true),
                        value: pulse
                    )
            }
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 6)
        .background(CisumTheme.bgDeepest.opacity(0.82))
        .clipShape(RoundedRectangle(cornerRadius: CisumTheme.radiusSM, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: CisumTheme.radiusSM, style: .continuous)
                .stroke(CisumTheme.borderStrong, lineWidth: 1)
        )
        .onAppear {
            pulse = true
        }
    }
}
