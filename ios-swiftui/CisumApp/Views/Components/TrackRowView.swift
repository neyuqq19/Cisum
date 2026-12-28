import SwiftUI

public struct TrackRowView: View {
    public let track: Track
    public let index: Int
    public var playlistId: String?
    public let trackList: [Track]

    @EnvironmentObject private var audio: AudioPlayerManager
    @EnvironmentObject private var library: LibraryStore
    @EnvironmentObject private var auth: AuthManager

    public init(track: Track, index: Int, playlistId: String? = nil, trackList: [Track]) {
        self.track = track
        self.index = index
        self.playlistId = playlistId
        self.trackList = trackList
    }

    private var isCurrent: Bool {
        audio.currentTrack?.id == track.id
    }

    private var isLiked: Bool {
        library.isLiked(track.id)
    }

    public var body: some View {
        HStack(spacing: 12) {
            Text("\(index + 1)")
                .font(.system(size: 12, design: .monospaced))
                .foregroundColor(isCurrent ? CisumTheme.accent : CisumTheme.textMuted)
                .frame(width: 22, alignment: .center)

            CachedArtworkView(
                urlString: ThumbnailURL.compact(track.thumbnail),
                maxPixelSize: 120,
                cornerRadius: CisumTheme.radiusXS
            )
            .frame(width: 42, height: 42)

            VStack(alignment: .leading, spacing: 2) {
                Text(track.title)
                    .font(.system(size: 14, weight: .medium))
                    .foregroundColor(isCurrent ? CisumTheme.accent : CisumTheme.textPrimary)
                    .lineLimit(1)

                Text(track.artist)
                    .font(.system(size: 12))
                    .foregroundColor(CisumTheme.textSecondary)
                    .lineLimit(1)
            }

            Spacer(minLength: 4)

            Text(track.formattedDuration)
                .font(.system(size: 12, design: .monospaced))
                .foregroundColor(CisumTheme.textMuted)

            Button {
                library.toggleLike(track, auth: auth)
            } label: {
                Image(systemName: isLiked ? "heart.fill" : "heart")
                    .font(.system(size: 15))
                    .foregroundColor(isLiked ? CisumTheme.accent : CisumTheme.textMuted)
                    .frame(width: 30, height: 30)
            }
            .buttonStyle(.plain)

            Menu {
                Section("Thêm vào danh sách") {
                    ForEach(library.userPlaylists) { pl in
                        Button {
                            library.addTrack(track, to: pl.id, auth: auth)
                        } label: {
                            Label(pl.name, systemImage: "plus")
                        }
                    }
                }
                if let playlistId = playlistId {
                    Divider()
                    Button(role: .destructive) {
                        library.removeTrack(id: track.id, from: playlistId, auth: auth)
                    } label: {
                        Label("Xóa khỏi danh sách này", systemImage: "trash")
                    }
                }
            } label: {
                Image(systemName: "ellipsis")
                    .font(.system(size: 15))
                    .foregroundColor(CisumTheme.textMuted)
                    .frame(width: 28, height: 30)
            }
        }
        .padding(.horizontal, 12)
        .frame(height: 56)
        .background(isCurrent ? CisumTheme.accentMuted : Color.clear)
        .clipShape(RoundedRectangle(cornerRadius: CisumTheme.radiusSM, style: .continuous))
        .contentShape(Rectangle())
        .onTapGesture {
            if isCurrent {
                audio.togglePlay()
            } else {
                audio.playTrack(track, in: trackList, at: index)
            }
        }
    }
}
