import SwiftUI

public struct HomeView: View {
    public let apiClient: CisumAPIClient
    public let onSelectTab: (RootTab) -> Void
    public let onOpenPasteModal: () -> Void
    public let onOpenSpotifyModal: () -> Void
    public let onOpenAccountModal: () -> Void

    @EnvironmentObject private var library: LibraryStore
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
            VStack(alignment: .leading, spacing: 32) {
                // Quick grid
                VStack(alignment: .leading, spacing: 12) {
                    Text("Nghe ngay")
                        .font(.system(size: 28, weight: .medium))
                        .foregroundColor(CisumTheme.textPrimary)

                    LazyVGrid(
                        columns: [GridItem(.flexible(), spacing: 8), GridItem(.flexible(), spacing: 8)],
                        spacing: 8
                    ) {
                        if let liked = library.likedPlaylist {
                            NavigationLink(value: liked.id) {
                                QuickLikedTile(count: liked.trackIds.count)
                            }
                            .buttonStyle(CisumPressStyle())
                        }

                        ForEach(library.userPlaylists.prefix(5)) { pl in
                            NavigationLink(value: pl.id) {
                                QuickPlaylistTile(playlist: pl)
                            }
                            .buttonStyle(CisumPressStyle())
                        }
                    }
                }

                // Playlists carousel
                VStack(alignment: .leading, spacing: 12) {
                    HStack(alignment: .firstTextBaseline) {
                        Text("Danh sách phát")
                            .font(.system(size: 18, weight: .medium))
                            .foregroundColor(CisumTheme.textPrimary)
                        Spacer()
                        Button("Xem tất cả") {
                            onSelectTab(.library)
                        }
                        .font(.system(size: 13, weight: .regular))
                        .foregroundColor(CisumTheme.textSecondary)
                        .buttonStyle(CisumPressStyle())
                    }

                    ScrollView(.horizontal, showsIndicators: false) {
                        LazyHStack(spacing: 12) {
                            ForEach(library.playlists) { pl in
                                NavigationLink(value: pl.id) {
                                    PlaylistCardTile(playlist: pl, width: 152)
                                }
                                .buttonStyle(CisumPressStyle())
                            }
                        }
                    }
                }

                // Trending on YouTube
                VStack(alignment: .leading, spacing: 12) {
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        Text("Thịnh hành hôm nay")
                            .font(.system(size: 18, weight: .medium))
                            .foregroundColor(CisumTheme.textPrimary)
                        Text("YouTube")
                            .font(.system(size: 12, weight: .regular, design: .monospaced))
                            .foregroundColor(CisumTheme.textMuted)
                        Spacer()
                        Button("Tìm thêm") {
                            onSelectTab(.search)
                        }
                        .font(.system(size: 13, weight: .regular))
                        .foregroundColor(CisumTheme.textSecondary)
                        .buttonStyle(CisumPressStyle())
                    }

                    let displayTracks = trendingTracks.isEmpty
                        ? Array(library.allTracks.prefix(8))
                        : Array(trendingTracks.prefix(8))

                    LazyVStack(spacing: 2) {
                        ForEach(Array(displayTracks.enumerated()), id: \.offset) { idx, track in
                            TrackRowView(track: track, index: idx, trackList: displayTracks)
                        }
                    }
                }

                // Action Card
                VStack(alignment: .leading, spacing: 12) {
                    Text("Thêm nhạc")
                        .font(.system(size: 16, weight: .medium))
                        .foregroundColor(CisumTheme.textPrimary)
                    Text("Dán link YouTube hoặc nhập playlist từ Spotify")
                        .font(.system(size: 13, weight: .regular))
                        .foregroundColor(CisumTheme.textSecondary)

                    HStack(spacing: 8) {
                        Button(action: onOpenPasteModal) {
                            Label("Dán link", systemImage: "link")
                        }
                        .buttonStyle(CisumPrimaryButtonStyle(height: 40))

                        Button(action: onOpenSpotifyModal) {
                            Label("Nhập Spotify", systemImage: "square.and.arrow.down")
                        }
                        .buttonStyle(CisumSecondaryButtonStyle(height: 40))
                    }
                }
                .padding(20)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(CisumTheme.bgSurface)
                .clipShape(RoundedRectangle(cornerRadius: CisumTheme.radiusMD, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: CisumTheme.radiusMD, style: .continuous)
                        .stroke(CisumTheme.borderHairline, lineWidth: 1)
                )
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 16)
        }
        .background(CisumTheme.bgPage)
        .navigationTitle("Cisum")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItemGroup(placement: .navigationBarTrailing) {
                Button(action: onOpenPasteModal) {
                    Image(systemName: "link")
                        .font(.system(size: 16, weight: .regular))
                        .foregroundColor(CisumTheme.textSecondary)
                }
                Button(action: onOpenSpotifyModal) {
                    Image(systemName: "square.and.arrow.down")
                        .font(.system(size: 16, weight: .regular))
                        .foregroundColor(CisumTheme.textSecondary)
                }
                Button(action: onOpenAccountModal) {
                    ZStack(alignment: .bottomTrailing) {
                        Circle()
                            .fill(CisumTheme.bgRaised)
                            .frame(width: 28, height: 28)
                            .overlay(
                                Circle().stroke(CisumTheme.borderHairline, lineWidth: 1)
                            )
                            .overlay(
                                Text(auth.currentUser.flatMap { $0.displayName.first.map { String($0).uppercased() } } ?? "C")
                                    .font(.system(size: 12, weight: .medium))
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

    var body: some View {
        HStack(spacing: 12) {
            ZStack {
                CisumTheme.bgRaised
                Image(systemName: "heart.fill")
                    .font(.system(size: 16, weight: .regular))
                    .foregroundColor(CisumTheme.accent)
            }
            .frame(width: 40, height: 40)
            .clipShape(RoundedRectangle(cornerRadius: CisumTheme.radiusXS, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: CisumTheme.radiusXS, style: .continuous)
                    .stroke(CisumTheme.borderHairline, lineWidth: 1)
            )

            VStack(alignment: .leading, spacing: 2) {
                Text("Đã thích")
                    .font(.system(size: 13, weight: .medium))
                    .foregroundColor(CisumTheme.textPrimary)
                    .lineLimit(1)
                Text("\(count) bài")
                    .font(.system(size: 12, weight: .regular, design: .monospaced))
                    .monospacedDigit()
                    .foregroundColor(CisumTheme.textMuted)
            }

            Spacer(minLength: 0)
        }
        .padding(8)
        .background(CisumTheme.bgSurface)
        .clipShape(RoundedRectangle(cornerRadius: CisumTheme.radiusMD, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: CisumTheme.radiusMD, style: .continuous)
                .stroke(CisumTheme.borderHairline, lineWidth: 1)
        )
    }
}

private struct QuickPlaylistTile: View {
    let playlist: Playlist

    var body: some View {
        HStack(spacing: 12) {
            CachedArtworkView(
                urlString: ThumbnailURL.compact(playlist.coverUrl),
                maxPixelSize: 120,
                cornerRadius: CisumTheme.radiusXS
            )
            .frame(width: 40, height: 40)

            VStack(alignment: .leading, spacing: 2) {
                Text(playlist.name)
                    .font(.system(size: 13, weight: .medium))
                    .foregroundColor(CisumTheme.textPrimary)
                    .lineLimit(1)
                Text("\(playlist.trackIds.count) bài")
                    .font(.system(size: 12, weight: .regular, design: .monospaced))
                    .monospacedDigit()
                    .foregroundColor(CisumTheme.textMuted)
            }

            Spacer(minLength: 0)
        }
        .padding(8)
        .background(CisumTheme.bgSurface)
        .clipShape(RoundedRectangle(cornerRadius: CisumTheme.radiusMD, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: CisumTheme.radiusMD, style: .continuous)
                .stroke(CisumTheme.borderHairline, lineWidth: 1)
        )
    }
}

public struct PlaylistCardTile: View {
    public let playlist: Playlist
    public var width: CGFloat? = nil

    public init(playlist: Playlist, width: CGFloat? = nil) {
        self.playlist = playlist
        self.width = width
    }

    public var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Group {
                if playlist.isLikedPlaylist {
                    ZStack {
                        CisumTheme.bgSurface
                        Image(systemName: "heart.fill")
                            .font(.system(size: 32, weight: .regular))
                            .foregroundColor(CisumTheme.accent)
                    }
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
                }
            }
            .aspectRatio(1, contentMode: .fit)

            VStack(alignment: .leading, spacing: 2) {
                Text(playlist.name)
                    .font(.system(size: 14, weight: .medium))
                    .foregroundColor(CisumTheme.textPrimary)
                    .lineLimit(1)
                Text("\(playlist.trackIds.count) bài")
                    .font(.system(size: 12, weight: .regular, design: .monospaced))
                    .monospacedDigit()
                    .foregroundColor(CisumTheme.textMuted)
                    .lineLimit(1)
            }
        }
        .frame(width: width, alignment: .leading)
    }
}
