import SwiftUI

public struct LibraryView: View {
    private enum Filter: String, CaseIterable {
        case all = "Tất cả"
        case playlists = "Danh sách phát"
    }

    public let onOpenSpotifyModal: () -> Void
    public let onOpenCreatePlaylistModal: () -> Void

    @EnvironmentObject private var library: LibraryStore
    @State private var filter: Filter = .all

    public init(
        onOpenSpotifyModal: @escaping () -> Void,
        onOpenCreatePlaylistModal: @escaping () -> Void
    ) {
        self.onOpenSpotifyModal = onOpenSpotifyModal
        self.onOpenCreatePlaylistModal = onOpenCreatePlaylistModal
    }

    public var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Picker("Lọc", selection: $filter) {
                    Text("Tất cả").tag(Filter.all)
                    Text("Danh sách phát (\(library.userPlaylists.count))").tag(Filter.playlists)
                }
                .pickerStyle(.segmented)

                let columns = [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)]
                LazyVGrid(columns: columns, spacing: 16) {
                    if filter == .all, let liked = library.likedPlaylist {
                        NavigationLink(value: liked.id) {
                            PlaylistCardTile(playlist: liked)
                        }
                        .buttonStyle(CisumPressStyle())
                    }

                    ForEach(library.userPlaylists) { pl in
                        NavigationLink(value: pl.id) {
                            PlaylistCardTile(playlist: pl)
                        }
                        .buttonStyle(CisumPressStyle())
                    }

                    Button(action: onOpenCreatePlaylistModal) {
                        VStack(alignment: .leading, spacing: 8) {
                            ZStack {
                                CisumTheme.bgSurface
                                Image(systemName: "plus")
                                    .font(.system(size: 20, weight: .regular))
                                    .foregroundColor(CisumTheme.textSecondary)
                            }
                            .aspectRatio(1, contentMode: .fit)
                            .clipShape(RoundedRectangle(cornerRadius: CisumTheme.radiusMD, style: .continuous))
                            .overlay(
                                RoundedRectangle(cornerRadius: CisumTheme.radiusMD, style: .continuous)
                                    .stroke(CisumTheme.borderHairline, lineWidth: 1)
                            )

                            VStack(alignment: .leading, spacing: 2) {
                                Text("Tạo danh sách")
                                    .font(.system(size: 14, weight: .medium))
                                    .foregroundColor(CisumTheme.textSecondary)
                                Text("Mới")
                                    .font(.system(size: 12, weight: .regular, design: .monospaced))
                                    .foregroundColor(CisumTheme.textMuted)
                            }
                        }
                    }
                    .buttonStyle(CisumPressStyle())
                }
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 16)
        }
        .background(CisumTheme.bgPage)
        .navigationTitle("Thư viện")
        .navigationBarTitleDisplayMode(.large)
        .toolbar {
            ToolbarItemGroup(placement: .navigationBarTrailing) {
                Button(action: onOpenSpotifyModal) {
                    Image(systemName: "square.and.arrow.down")
                        .font(.system(size: 16, weight: .regular))
                        .foregroundColor(CisumTheme.textSecondary)
                }
                Button(action: onOpenCreatePlaylistModal) {
                    Image(systemName: "plus")
                        .font(.system(size: 16, weight: .regular))
                        .foregroundColor(CisumTheme.textPrimary)
                }
            }
        }
    }
}
