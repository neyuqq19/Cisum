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
        VStack(spacing: 8) {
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
            .font(.system(size: 12, weight: .regular, design: .monospaced))
            .monospacedDigit()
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
            // Matte studio deck — artwork carries the only rich color on screen
            CisumTheme.bgDeepest.ignoresSafeArea()

            if let track = audio.currentTrack {
                VStack(spacing: 20) {
                    // Top bar
                    HStack {
                        Button {
                            dismiss()
                        } label: {
                            Image(systemName: "chevron.down")
                                .font(.system(size: 18, weight: .regular))
                                .foregroundColor(CisumTheme.textSecondary)
                                .frame(width: 40, height: 40)
                        }
                        .buttonStyle(CisumPressStyle())

                        Spacer()

                        VStack(spacing: 2) {
                            Text("Đang phát")
                                .font(.system(size: 13, weight: .medium))
                                .foregroundColor(CisumTheme.textPrimary)
                            Text("Cisum")
                                .font(.system(size: 12, weight: .regular))
                                .foregroundColor(CisumTheme.textMuted)
                        }

                        Spacer()

                        Color.clear
                            .frame(width: 40, height: 40)
                    }

                    Spacer(minLength: 8)

                    // Single bright moment: unobstructed square artwork
                    CachedArtworkView(
                        urlString: track.thumbnail,
                        maxPixelSize: 512,
                        cornerRadius: CisumTheme.radiusLG
                    )
                    .aspectRatio(1, contentMode: .fit)
                    .frame(maxWidth: 320)
                    .overlay(
                        RoundedRectangle(cornerRadius: CisumTheme.radiusLG, style: .continuous)
                            .stroke(CisumTheme.borderStrong, lineWidth: 1)
                    )
                    .shadow(color: .black.opacity(0.45), radius: 20, x: 0, y: 12)

                    Spacer(minLength: 8)

                    // Track meta + Heart
                    let liked = library.isLiked(track.id)
                    HStack(spacing: 12) {
                        VStack(alignment: .leading, spacing: 4) {
                            Text(track.title)
                                .font(.system(size: 20, weight: .medium))
                                .foregroundColor(CisumTheme.textPrimary)
                                .lineLimit(1)
                            Text(track.artist)
                                .font(.system(size: 14, weight: .regular))
                                .foregroundColor(CisumTheme.textSecondary)
                                .lineLimit(1)
                        }

                        Spacer()

                        Button {
                            library.toggleLike(track, auth: auth)
                        } label: {
                            Image(systemName: liked ? "heart.fill" : "heart")
                                .font(.system(size: 18, weight: .regular))
                                .foregroundColor(liked ? CisumTheme.accent : CisumTheme.textSecondary)
                                .frame(width: 40, height: 40)
                        }
                        .buttonStyle(CisumPressStyle())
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
                                .font(.system(size: 18, weight: .regular))
                                .foregroundColor(audio.isShuffle ? CisumTheme.accent : CisumTheme.textSecondary)
                                .frame(width: 36, height: 36)
                        }
                        .buttonStyle(CisumPressStyle())

                        Button {
                            audio.playPrevious()
                        } label: {
                            Image(systemName: "backward.fill")
                                .font(.system(size: 22, weight: .regular))
                                .foregroundColor(CisumTheme.textPrimary)
                                .frame(width: 44, height: 44)
                        }
                        .buttonStyle(CisumPressStyle())

                        Button {
                            audio.togglePlay()
                        } label: {
                            ZStack {
                                Circle()
                                    .fill(CisumTheme.textPrimary)
                                    .frame(width: 60, height: 60)
                                if audio.isLoadingTrack {
                                    ProgressView()
                                        .tint(CisumTheme.bgDeepest)
                                } else {
                                    Image(systemName: audio.isPlaying ? "pause.fill" : "play.fill")
                                        .font(.system(size: 22, weight: .medium))
                                        .foregroundColor(CisumTheme.bgDeepest)
                                        .offset(x: audio.isPlaying ? 0 : 2)
                                }
                            }
                        }
                        .buttonStyle(CisumPressStyle())

                        Button {
                            audio.playNext(isManualSkip: true)
                        } label: {
                            Image(systemName: "forward.fill")
                                .font(.system(size: 22, weight: .regular))
                                .foregroundColor(CisumTheme.textPrimary)
                                .frame(width: 44, height: 44)
                        }
                        .buttonStyle(CisumPressStyle())

                        Button {
                            audio.cycleRepeat()
                        } label: {
                            Image(systemName: audio.repeatMode == .one ? "repeat.1" : "repeat")
                                .font(.system(size: 18, weight: .regular))
                                .foregroundColor(audio.repeatMode != .off ? CisumTheme.accent : CisumTheme.textSecondary)
                                .frame(width: 36, height: 36)
                        }
                        .buttonStyle(CisumPressStyle())
                    }

                    // Volume
                    HStack(spacing: 12) {
                        Button {
                            audio.toggleMute()
                        } label: {
                            Image(systemName: audio.isMuted || audio.volume == 0 ? "speaker.slash.fill" : "speaker.wave.2.fill")
                                .font(.system(size: 16, weight: .regular))
                                .foregroundColor(CisumTheme.textSecondary)
                                .frame(width: 28, height: 28)
                        }
                        .buttonStyle(CisumPressStyle())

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
