import SwiftUI

private struct MiniProgressBar: View {
    @ObservedObject var progress: PlaybackProgressStore

    private var ratio: CGFloat {
        guard progress.duration > 0 else { return 0 }
        return CGFloat(min(1, max(0, progress.currentTime / progress.duration)))
    }

    var body: some View {
        Rectangle()
            .fill(CisumTheme.accent)
            .frame(height: 2)
            .scaleEffect(x: ratio, y: 1, anchor: .leading)
            .animation(.linear(duration: 0.3), value: ratio)
    }
}

public struct MiniPlayerBar: View {
    @EnvironmentObject private var audio: AudioPlayerManager
    @EnvironmentObject private var library: LibraryStore
    @EnvironmentObject private var auth: AuthManager

    public init() {}

    public var body: some View {
        if let track = audio.currentTrack {
            let liked = library.isLiked(track.id)

            VStack(spacing: 0) {
                HStack(spacing: 12) {
                    CachedArtworkView(
                        urlString: ThumbnailURL.compact(track.thumbnail),
                        maxPixelSize: 120,
                        cornerRadius: CisumTheme.radiusSM
                    )
                    .frame(width: 44, height: 44)

                    VStack(alignment: .leading, spacing: 2) {
                        Text(track.title)
                            .font(.system(size: 14, weight: .medium))
                            .foregroundColor(CisumTheme.textPrimary)
                            .lineLimit(1)

                        Text(track.artist)
                            .font(.system(size: 12, weight: .regular))
                            .foregroundColor(CisumTheme.textSecondary)
                            .lineLimit(1)
                    }

                    Spacer(minLength: 4)

                    Button {
                        library.toggleLike(track, auth: auth)
                    } label: {
                        Image(systemName: liked ? "heart.fill" : "heart")
                            .font(.system(size: 16, weight: .regular))
                            .foregroundColor(liked ? CisumTheme.accent : CisumTheme.textSecondary)
                            .frame(width: 36, height: 36)
                    }
                    .buttonStyle(CisumPressStyle())

                    Button {
                        audio.togglePlay()
                    } label: {
                        ZStack {
                            Circle()
                                .fill(CisumTheme.textPrimary)
                                .frame(width: 32, height: 32)
                            if audio.isLoadingTrack {
                                ProgressView()
                                    .tint(CisumTheme.bgDeepest)
                                    .scaleEffect(0.7)
                            } else {
                                Image(systemName: audio.isPlaying ? "pause.fill" : "play.fill")
                                    .font(.system(size: 12, weight: .medium))
                                    .foregroundColor(CisumTheme.bgDeepest)
                                    .offset(x: audio.isPlaying ? 0 : 1)
                            }
                        }
                        .frame(width: 36, height: 36)
                    }
                    .buttonStyle(CisumPressStyle())

                    Button {
                        audio.playNext(isManualSkip: true)
                    } label: {
                        Image(systemName: "forward.fill")
                            .font(.system(size: 16, weight: .regular))
                            .foregroundColor(CisumTheme.textPrimary)
                            .frame(width: 36, height: 36)
                    }
                    .buttonStyle(CisumPressStyle())
                }
                .padding(.horizontal, 8)
                .frame(height: 60)

                MiniProgressBar(progress: audio.progress)
            }
            .background(CisumTheme.bgSurface)
            .clipShape(RoundedRectangle(cornerRadius: CisumTheme.radiusLG, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: CisumTheme.radiusLG, style: .continuous)
                    .stroke(CisumTheme.borderStrong, lineWidth: 1)
            )
            .overlay(alignment: .top) {
                Rectangle()
                    .fill(CisumTheme.highlightTop)
                    .frame(height: 1)
                    .padding(.horizontal, 16)
            }
            .padding(.horizontal, 12)
            .padding(.bottom, 8)
            .contentShape(Rectangle())
            .onTapGesture {
                audio.isFullscreenPresented = true
            }
        }
    }
}
