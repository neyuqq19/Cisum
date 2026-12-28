import SwiftUI

public enum RootTab: Hashable {
    case home
    case search
    case library
}

public struct RootTabView: View {
    public let apiClient: CisumAPIClient

    @EnvironmentObject private var audio: AudioPlayerManager
    @State private var selectedTab: RootTab = .home
    @State private var isCreatePlaylistOpen = false
    @State private var isPasteLinkOpen = false
    @State private var isSpotifyImportOpen = false
    @State private var isAccountSyncOpen = false

    public init(apiClient: CisumAPIClient) {
        self.apiClient = apiClient
    }

    public var body: some View {
        TabView(selection: $selectedTab) {
            NavigationStack {
                HomeView(
                    apiClient: apiClient,
                    onSelectTab: { selectedTab = $0 },
                    onOpenPasteModal: { isPasteLinkOpen = true },
                    onOpenSpotifyModal: { isSpotifyImportOpen = true },
                    onOpenAccountModal: { isAccountSyncOpen = true }
                )
                .navigationDestination(for: String.self) { playlistId in
                    PlaylistDetailView(
                        playlistId: playlistId,
                        onOpenPasteModal: { isPasteLinkOpen = true },
                        onOpenSearch: { selectedTab = .search }
                    )
                }
            }
            .safeAreaInset(edge: .bottom, spacing: 0) {
                MiniPlayerBar()
            }
            .tabItem {
                Label("Nghe ngay", systemImage: "play.circle")
            }
            .tag(RootTab.home)

            NavigationStack {
                SearchView(apiClient: apiClient)
            }
            .safeAreaInset(edge: .bottom, spacing: 0) {
                MiniPlayerBar()
            }
            .tabItem {
                Label("Tìm kiếm", systemImage: "magnifyingglass")
            }
            .tag(RootTab.search)

            NavigationStack {
                LibraryView(
                    onOpenSpotifyModal: { isSpotifyImportOpen = true },
                    onOpenCreatePlaylistModal: { isCreatePlaylistOpen = true }
                )
                .navigationDestination(for: String.self) { playlistId in
                    PlaylistDetailView(
                        playlistId: playlistId,
                        onOpenPasteModal: { isPasteLinkOpen = true },
                        onOpenSearch: { selectedTab = .search }
                    )
                }
            }
            .safeAreaInset(edge: .bottom, spacing: 0) {
                MiniPlayerBar()
            }
            .tabItem {
                Label("Thư viện", systemImage: "books.vertical")
            }
            .tag(RootTab.library)
        }
        .tint(CisumTheme.accent)
        .overlay(alignment: .top) {
            if let error = audio.playbackError, !error.isEmpty {
                Text(error)
                    .font(.system(size: 13))
                    .foregroundColor(Color(hex: 0xF3A1A4))
                    .padding(.horizontal, 14)
                    .padding(.vertical, 10)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(CisumTheme.bgSurface)
                    .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                    .overlay(
                        RoundedRectangle(cornerRadius: 10, style: .continuous)
                            .stroke(CisumTheme.accent.opacity(0.45), lineWidth: 1)
                    )
                    .shadow(color: .black.opacity(0.5), radius: 12, x: 0, y: 6)
                    .padding(.horizontal, 16)
                    .padding(.top, 8)
                    .onTapGesture { audio.clearError() }
            }
        }
        .fullScreenCover(isPresented: $audio.isFullscreenPresented) {
            FullscreenPlayerView()
        }
        .sheet(isPresented: $isCreatePlaylistOpen) {
            CreatePlaylistSheet()
        }
        .sheet(isPresented: $isPasteLinkOpen) {
            PasteLinkSheet(apiClient: apiClient)
        }
        .sheet(isPresented: $isSpotifyImportOpen) {
            SpotifyImportSheet(apiClient: apiClient)
        }
        .sheet(isPresented: $isAccountSyncOpen) {
            AccountSyncSheet()
        }
    }
}
