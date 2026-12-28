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
            tabChrome(tab: .home, title: "Nghe ngay", systemImage: "play.circle") {
                HomeView(
                    apiClient: apiClient,
                    onSelectTab: { selectedTab = $0 },
                    onOpenPasteModal: { isPasteLinkOpen = true },
                    onOpenSpotifyModal: { isSpotifyImportOpen = true },
                    onOpenAccountModal: { isAccountSyncOpen = true }
                )
            }

            tabChrome(tab: .search, title: "Tìm kiếm", systemImage: "magnifyingglass") {
                SearchView(apiClient: apiClient)
            }

            tabChrome(tab: .library, title: "Thư viện", systemImage: "books.vertical") {
                LibraryView(
                    onOpenSpotifyModal: { isSpotifyImportOpen = true },
                    onOpenCreatePlaylistModal: { isCreatePlaylistOpen = true }
                )
            }
        }
        .tint(CisumTheme.accent)
        .overlay(alignment: .top) {
            if let error = audio.playbackError, !error.isEmpty {
                Text(error)
                    .font(.system(size: 13, weight: .regular))
                    .foregroundColor(CisumTheme.textPrimary)
                    .padding(.horizontal, 12)
                    .padding(.vertical, 10)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(CisumTheme.bgSurface)
                    .clipShape(RoundedRectangle(cornerRadius: CisumTheme.radiusSM, style: .continuous))
                    .overlay(
                        RoundedRectangle(cornerRadius: CisumTheme.radiusSM, style: .continuous)
                            .stroke(CisumTheme.accent.opacity(0.45), lineWidth: 1)
                    )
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

    @ViewBuilder
    private func tabChrome<Content: View>(
        tab: RootTab,
        title: String,
        systemImage: String,
        @ViewBuilder content: () -> Content
    ) -> some View {
        NavigationStack {
            content()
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
            Label(title, systemImage: systemImage)
        }
        .tag(tab)
    }
}
