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
                .font(.system(size: 12, weight: .regular, design: .monospaced))
                .monospacedDigit()
                .foregroundColor(isCurrent ? CisumTheme.accent : CisumTheme.textMuted)
                .frame(width: 24, alignment: .trailing)

            CachedArtworkView(
                urlString: ThumbnailURL.compact(track.thumbnail),
                maxPixelSize: 120,
                cornerRadius: CisumTheme.radiusXS
            )
            .frame(width: 40, height: 40)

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

            Spacer(minLength: 8)

            Text(track.formattedDuration)
                .font(.system(size: 12, weight: .regular, design: .monospaced))
                .monospacedDigit()
                .foregroundColor(CisumTheme.textMuted)

            Button {
                library.toggleLike(track, auth: auth)
            } label: {
                Image(systemName: isLiked ? "heart.fill" : "heart")
                    .font(.system(size: 16, weight: .regular))
                    .foregroundColor(isLiked ? CisumTheme.accent : CisumTheme.textMuted)
                    .frame(width: 32, height: 32)
            }
            .buttonStyle(CisumPressStyle())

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
                    .font(.system(size: 16, weight: .regular))
                    .foregroundColor(CisumTheme.textMuted)
                    .frame(width: 32, height: 32)
            }
        }
        .padding(.horizontal, 12)
        .frame(height: 56)
        .background(isCurrent ? CisumTheme.bgSurface : Color.clear)
        .clipShape(RoundedRectangle(cornerRadius: CisumTheme.radiusSM, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: CisumTheme.radiusSM, style: .continuous)
                .stroke(isCurrent ? CisumTheme.borderHairline : Color.clear, lineWidth: 1)
        )
        .overlay(alignment: .leading) {
            if isCurrent {
                Capsule()
                    .fill(CisumTheme.accent)
                    .frame(width: 2, height: 24)
            }
        }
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
