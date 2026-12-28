import SwiftUI

public struct PlaylistDetailView: View {
    public let playlistId: String
    public let onOpenPasteModal: () -> Void
    public let onOpenSearch: () -> Void

    @EnvironmentObject private var library: LibraryStore
    @EnvironmentObject private var audio: AudioPlayerManager
    @EnvironmentObject private var auth: AuthManager
    @Environment(\.dismiss) private var dismiss

    @State private var showDeleteConfirm = false

    public init(
        playlistId: String,
        onOpenPasteModal: @escaping () -> Void,
        onOpenSearch: @escaping () -> Void
    ) {
        self.playlistId = playlistId
        self.onOpenPasteModal = onOpenPasteModal
        self.onOpenSearch = onOpenSearch
    }

    public var body: some View {
        Group {
            if let playlist = library.playlists.first(where: { $0.id == playlistId }) {
                let tracks = library.tracks(in: playlist)
                let isPlayingThis = audio.isPlaying && tracks.contains(where: { $0.id == audio.currentTrack?.id })

                ScrollView {
                    VStack(alignment: .leading, spacing: 20) {
                        // Hero
                        VStack(spacing: 14) {
                            if playlist.isLikedPlaylist {
                                ZStack {
                                    CisumTheme.accentMuted
                                    Image(systemName: "heart.fill")
                                        .font(.system(size: 56))
                                        .foregroundColor(CisumTheme.accent)
                                }
                                .frame(width: 200, height: 200)
                                .clipShape(RoundedRectangle(cornerRadius: CisumTheme.radiusLG, style: .continuous))
                                .overlay(
                                    RoundedRectangle(cornerRadius: CisumTheme.radiusLG, style: .continuous)
                                        .stroke(CisumTheme.borderStrong, lineWidth: 1)
                                )
                            } else {
                                CachedArtworkView(
                                    urlString: playlist.coverUrl,
                                    maxPixelSize: 512,
                                    cornerRadius: CisumTheme.radiusLG
                                )
                                .frame(width: 200, height: 200)
                            }

                            VStack(spacing: 6) {
                                Text(playlist.name)
                                    .font(.system(size: 22, weight: .semibold))
                                    .foregroundColor(CisumTheme.textPrimary)
                                    .multilineTextAlignment(.center)
                                if !playlist.description.isEmpty {
                                    Text(playlist.description)
                                        .font(.system(size: 13))
                                        .foregroundColor(CisumTheme.textSecondary)
                                        .multilineTextAlignment(.center)
                                }
                                Text("Cisum · \(tracks.count) bài")
                                    .font(.system(size: 12, design: .monospaced))
                                    .foregroundColor(CisumTheme.textMuted)
                            }

                            HStack(spacing: 10) {
                                Button {
                                    guard let first = tracks.first else { return }
                                    if isPlayingThis {
                                        audio.togglePlay()
                                    } else {
                                        audio.playTrack(first, in: tracks, at: 0)
                                    }
                                } label: {
                                    Label(isPlayingThis ? "Tạm dừng" : "Phát", systemImage: isPlayingThis ? "pause.fill" : "play.fill")
                                        .font(.system(size: 14, weight: .medium))
                                        .padding(.horizontal, 18)
                                        .frame(height: 40)
                                        .background(CisumTheme.textPrimary)
                                        .foregroundColor(CisumTheme.bgDeepest)
                                        .clipShape(RoundedRectangle(cornerRadius: CisumTheme.radiusSM, style: .continuous))
                                }
                                .disabled(tracks.isEmpty)

                                Button {
                                    guard !tracks.isEmpty else { return }
                                    audio.setShuffle(true)
                                    let idx = Int.random(in: 0..<tracks.count)
                                    audio.playTrack(tracks[idx], in: tracks, at: idx)
                                } label: {
                                    Label("Trộn bài", systemImage: "shuffle")
                                        .font(.system(size: 14, weight: .medium))
                                        .padding(.horizontal, 16)
                                        .frame(height: 40)
                                        .background(CisumTheme.bgRaised)
                                        .foregroundColor(CisumTheme.textPrimary)
                                        .clipShape(RoundedRectangle(cornerRadius: CisumTheme.radiusSM, style: .continuous))
                                        .overlay(
                                            RoundedRectangle(cornerRadius: CisumTheme.radiusSM, style: .continuous)
                                                .stroke(CisumTheme.borderHairline, lineWidth: 1)
                                        )
                                }
                                .disabled(tracks.isEmpty)

                                if !playlist.isSystem {
                                    Button(role: .destructive) {
                                        showDeleteConfirm = true
                                    } label: {
                                        Image(systemName: "trash")
                                            .font(.system(size: 15))
                                            .foregroundColor(CisumTheme.accent)
                                            .frame(width: 40, height: 40)
                                            .background(CisumTheme.bgRaised)
                                            .clipShape(RoundedRectangle(cornerRadius: CisumTheme.radiusSM, style: .continuous))
                                            .overlay(
                                                RoundedRectangle(cornerRadius: CisumTheme.radiusSM, style: .continuous)
                                                    .stroke(CisumTheme.borderHairline, lineWidth: 1)
                                            )
                                    }
                                }
                            }
                        }
                        .frame(maxWidth: .infinity)
                        .padding(.top, 8)

                        // Tracklist (native LazyVStack — instant 120Hz scrolling)
                        if tracks.isEmpty {
                            VStack(spacing: 12) {
                                Image(systemName: "music.note")
                                    .font(.system(size: 32))
                                    .foregroundColor(CisumTheme.textMuted)
                                Text("Danh sách chưa có bài hát")
                                    .font(.system(size: 15, weight: .medium))
                                    .foregroundColor(CisumTheme.textPrimary)
                                HStack(spacing: 10) {
                                    Button("Tìm kiếm", action: onOpenSearch)
                                        .font(.system(size: 13, weight: .medium))
                                        .padding(.horizontal, 14)
                                        .frame(height: 36)
                                        .background(CisumTheme.textPrimary)
                                        .foregroundColor(CisumTheme.bgDeepest)
                                        .clipShape(RoundedRectangle(cornerRadius: CisumTheme.radiusSM, style: .continuous))
                                    Button("Dán link", action: onOpenPasteModal)
                                        .font(.system(size: 13, weight: .medium))
                                        .padding(.horizontal, 14)
                                        .frame(height: 36)
                                        .background(CisumTheme.bgRaised)
                                        .foregroundColor(CisumTheme.textPrimary)
                                        .clipShape(RoundedRectangle(cornerRadius: CisumTheme.radiusSM, style: .continuous))
                                }
                            }
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 32)
                        } else {
                            LazyVStack(spacing: 2) {
                                ForEach(Array(tracks.enumerated()), id: \.element.id) { idx, track in
                                    TrackRowView(
                                        track: track,
                                        index: idx,
                                        playlistId: playlist.id,
                                        trackList: tracks
                                    )
                                }
                            }
                        }
                    }
                    .padding(.horizontal, 16)
                    .padding(.bottom, 16)
                }
                .alert("Xóa danh sách phát?", isPresented: $showDeleteConfirm) {
                    Button("Hủy", role: .cancel) {}
                    Button("Xóa", role: .destructive) {
                        library.deletePlaylist(id: playlist.id, auth: auth)
                        dismiss()
                    }
                } message: {
                    Text("Bạn có chắc muốn xóa playlist \"\(playlist.name)\"?")
                }
            } else {
                VStack(spacing: 12) {
                    Text("Không tìm thấy danh sách phát")
                        .font(.system(size: 16, weight: .medium))
                        .foregroundColor(CisumTheme.textPrimary)
                    Button("Quay lại") { dismiss() }
                        .foregroundColor(CisumTheme.accent)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .background(CisumTheme.bgPage)
        .navigationBarTitleDisplayMode(.inline)
    }
}
