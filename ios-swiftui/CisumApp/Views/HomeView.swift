import SwiftUI

public struct HomeView: View {
    public let apiClient: CisumAPIClient
    public let onSelectTab: (RootTab) -> Void
    public let onOpenPasteModal: () -> Void
    public let onOpenSpotifyModal: () -> Void
    public let onOpenAccountModal: () -> Void

    @EnvironmentObject private var library: LibraryStore
    @EnvironmentObject private var audio: AudioPlayerManager
    @EnvironmentObject private var auth: AuthManager

    @State private var trendingTracks: [Track] = []
    @State private var hasLoadedTrending = false

    public init(
        apiClient: CisumAPIClient,
        onSelectTab: @escaping (RootTab) -> Void,
        onOpenPasteModal: @escaping () -> Void,
        onOpenSpotifyModal: @escaping () -> Void,
        onOpenAccountModal: @escaping () -> Void
    ) {
        self.apiClient = apiClient
        self.onSelectTab = onSelectTab
        self.onOpenPasteModal = onOpenPasteModal
        self.onOpenSpotifyModal = onOpenSpotifyModal
        self.onOpenAccountModal = onOpenAccountModal
    }

    public var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                // Quick grid
                VStack(alignment: .leading, spacing: 12) {
                    Text("Nghe ngay")
                        .font(.system(size: 26, weight: .semibold))
                        .foregroundColor(CisumTheme.textPrimary)

                    LazyVGrid(columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)], spacing: 10) {
                        if let liked = library.likedPlaylist {
                            NavigationLink(value: liked.id) {
                                QuickLikedTile(count: liked.trackIds.count) {
                                    let songs = library.tracks(in: liked)
                                    if let first = songs.first {
                                        audio.playTrack(first, in: songs, at: 0)
                                    }
                                }
                            }
                            .buttonStyle(.plain)
                        }

                        ForEach(library.userPlaylists.prefix(5)) { pl in
                            NavigationLink(value: pl.id) {
                                QuickPlaylistTile(playlist: pl)
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }

                // Playlists carousel
                VStack(alignment: .leading, spacing: 12) {
                    HStack {
                        Text("Danh sách phát")
                            .font(.system(size: 18, weight: .medium))
                            .foregroundColor(CisumTheme.textPrimary)
                        Spacer()
                        Button("Xem tất cả") {
                            onSelectTab(.library)
                        }
                        .font(.system(size: 13))
                        .foregroundColor(CisumTheme.accent)
                    }

                    ScrollView(.horizontal, showsIndicators: false) {
                        LazyHStack(spacing: 14) {
                            ForEach(library.playlists) { pl in
                                NavigationLink(value: pl.id) {
                                    PlaylistCardTile(playlist: pl)
                                }
                                .buttonStyle(.plain)
                            }
                        }
                    }
                }

                // Trending on YouTube
                VStack(alignment: .leading, spacing: 10) {
                    HStack {
                        Text("Thịnh hành hôm nay")
                            .font(.system(size: 18, weight: .medium))
                            .foregroundColor(CisumTheme.textPrimary)
                        Text("YouTube")
                            .font(.system(size: 11, weight: .medium))
                            .foregroundColor(CisumTheme.textSecondary)
                            .padding(.horizontal, 8)
                            .padding(.vertical, 3)
                            .background(CisumTheme.bgRaised)
                            .clipShape(Capsule())
                        Spacer()
                        Button("Tìm thêm") {
                            onSelectTab(.search)
                        }
                        .font(.system(size: 13))
                        .foregroundColor(CisumTheme.accent)
                    }

                    let displayTracks = trendingTracks.isEmpty
                        ? Array(library.allTracks.prefix(8))
                        : Array(trendingTracks.prefix(8))

                    LazyVStack(spacing: 2) {
                        ForEach(Array(displayTracks.enumerated()), id: \.element.id) { idx, track in
                            TrackRowView(track: track, index: idx, trackList: displayTracks)
                        }
                    }
                }

                // Action Banner
                VStack(alignment: .leading, spacing: 12) {
                    Text("Thêm nhạc từ YouTube & Spotify")
                        .font(.system(size: 16, weight: .medium))
                        .foregroundColor(CisumTheme.textPrimary)
                    Text("Tìm kiếm trực tiếp, dán liên kết video hoặc nhập playlist công khai từ Spotify.")
                        .font(.system(size: 13))
                        .foregroundColor(CisumTheme.textSecondary)

                    HStack(spacing: 10) {
                        Button {
                            onOpenPasteModal()
                        } label: {
                            Label("Dán link", systemImage: "link")
                                .font(.system(size: 13, weight: .medium))
                                .padding(.horizontal, 14)
                                .frame(height: 36)
                                .background(CisumTheme.textPrimary)
                                .foregroundColor(CisumTheme.bgDeepest)
                                .clipShape(RoundedRectangle(cornerRadius: CisumTheme.radiusSM, style: .continuous))
                        }

                        Button {
                            onOpenSpotifyModal()
                        } label: {
                            Label("Nhập Spotify", systemImage: "music.note.list")
                                .font(.system(size: 13, weight: .medium))
                                .padding(.horizontal, 14)
                                .frame(height: 36)
                                .background(CisumTheme.bgRaised)
                                .foregroundColor(CisumTheme.textPrimary)
                                .clipShape(RoundedRectangle(cornerRadius: CisumTheme.radiusSM, style: .continuous))
                                .overlay(
                                    RoundedRectangle(cornerRadius: CisumTheme.radiusSM, style: .continuous)
                                        .stroke(CisumTheme.borderHairline, lineWidth: 1)
                                )
                        }
                    }
                }
                .padding(16)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(CisumTheme.bgSurface)
                .clipShape(RoundedRectangle(cornerRadius: CisumTheme.radiusMD, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: CisumTheme.radiusMD, style: .continuous)
                        .stroke(CisumTheme.borderHairline, lineWidth: 1)
                )
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 12)
        }
        .background(CisumTheme.bgPage)
        .navigationTitle("Cisum")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItemGroup(placement: .navigationBarTrailing) {
                Button(action: onOpenPasteModal) {
                    Image(systemName: "link")
                        .foregroundColor(CisumTheme.textSecondary)
                }
                Button(action: onOpenSpotifyModal) {
                    Image(systemName: "square.and.arrow.down")
                        .foregroundColor(CisumTheme.textSecondary)
                }
                Button(action: onOpenAccountModal) {
                    ZStack(alignment: .bottomTrailing) {
                        Circle()
                            .fill(CisumTheme.bgRaised)
                            .frame(width: 28, height: 28)
                            .overlay(
                                Text(auth.currentUser.flatMap { $0.displayName.first.map { String($0).uppercased() } } ?? "C")
                                    .font(.system(size: 12, weight: .semibold))
                                    .foregroundColor(CisumTheme.textPrimary)
                            )
                        Circle()
                            .fill(auth.currentUser != nil ? CisumTheme.positive : CisumTheme.textMuted)
                            .frame(width: 8, height: 8)
                            .overlay(Circle().stroke(CisumTheme.bgPage, lineWidth: 1.5))
                    }
                }
            }
        }
        .task {
            guard !hasLoadedTrending else { return }
            hasLoadedTrending = true
            if let results = try? await apiClient.trending(), !results.isEmpty {
                trendingTracks = results
            }
        }
    }
}

private struct QuickLikedTile: View {
    let count: Int
    let onPlay: () -> Void

    var body: some View {
        HStack(spacing: 10) {
            ZStack {
                CisumTheme.accentMuted
                Image(systemName: "heart.fill")
                    .font(.system(size: 16))
                    .foregroundColor(CisumTheme.accent)
            }
            .frame(width: 44, height: 44)
            .clipShape(RoundedRectangle(cornerRadius: CisumTheme.radiusXS, style: .continuous))

            VStack(alignment: .leading, spacing: 2) {
                Text("Đã thích")
                    .font(.system(size: 13, weight: .medium))
                    .foregroundColor(CisumTheme.textPrimary)
                    .lineLimit(1)
                Text("\(count) bài")
                    .font(.system(size: 11))
                    .foregroundColor(CisumTheme.textMuted)
            }

            Spacer(minLength: 0)

            Button(action: onPlay) {
                Image(systemName: "play.fill")
                    .font(.system(size: 12))
                    .foregroundColor(CisumTheme.bgDeepest)
                    .frame(width: 26, height: 26)
                    .background(CisumTheme.textPrimary)
                    .clipShape(Circle())
            }
            .buttonStyle(.plain)
        }
        .padding(6)
        .background(CisumTheme.bgSurface)
        .clipShape(RoundedRectangle(cornerRadius: CisumTheme.radiusSM, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: CisumTheme.radiusSM, style: .continuous)
                .stroke(CisumTheme.borderHairline, lineWidth: 1)
        )
    }
}

private struct QuickPlaylistTile: View {
    let playlist: Playlist

    var body: some View {
        HStack(spacing: 10) {
            CachedArtworkView(
                urlString: ThumbnailURL.compact(playlist.coverUrl),
                maxPixelSize: 120,
                cornerRadius: CisumTheme.radiusXS
            )
            .frame(width: 44, height: 44)

            VStack(alignment: .leading, spacing: 2) {
                Text(playlist.name)
                    .font(.system(size: 13, weight: .medium))
                    .foregroundColor(CisumTheme.textPrimary)
                    .lineLimit(1)
                Text("\(playlist.trackIds.count) bài")
                    .font(.system(size: 11))
                    .foregroundColor(CisumTheme.textMuted)
            }

            Spacer(minLength: 0)
        }
        .padding(6)
        .background(CisumTheme.bgSurface)
        .clipShape(RoundedRectangle(cornerRadius: CisumTheme.radiusSM, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: CisumTheme.radiusSM, style: .continuous)
                .stroke(CisumTheme.borderHairline, lineWidth: 1)
        )
    }
}

public struct PlaylistCardTile: View {
    public let playlist: Playlist
    public var width: CGFloat = 148

    public init(playlist: Playlist, width: CGFloat = 148) {
        self.playlist = playlist
        self.width = width
    }

    public var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            if playlist.isLikedPlaylist {
                ZStack {
                    CisumTheme.accentMuted
                    Image(systemName: "heart.fill")
                        .font(.system(size: 36))
                        .foregroundColor(CisumTheme.accent)
                }
                .frame(width: width, height: width)
                .clipShape(RoundedRectangle(cornerRadius: CisumTheme.radiusMD, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: CisumTheme.radiusMD, style: .continuous)
                        .stroke(CisumTheme.borderHairline, lineWidth: 1)
                )
            } else {
                CachedArtworkView(
                    urlString: playlist.coverUrl,
                    maxPixelSize: 320,
                    cornerRadius: CisumTheme.radiusMD
                )
                .frame(width: width, height: width)
            }

            VStack(alignment: .leading, spacing: 2) {
                Text(playlist.name)
                    .font(.system(size: 14, weight: .medium))
                    .foregroundColor(CisumTheme.textPrimary)
                    .lineLimit(1)
                Text(playlist.description.isEmpty ? "\(playlist.trackIds.count) bài" : playlist.description)
                    .font(.system(size: 12))
                    .foregroundColor(CisumTheme.textSecondary)
                    .lineLimit(1)
            }
            .frame(width: width, alignment: .leading)
        }
    }
}
