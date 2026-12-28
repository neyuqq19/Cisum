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
            VStack(alignment: .leading, spacing: 18) {
                Picker("Lọc", selection: $filter) {
                    Text("Tất cả").tag(Filter.all)
                    Text("Danh sách phát (\(library.userPlaylists.count))").tag(Filter.playlists)
                }
                .pickerStyle(.segmented)

                let columns = [GridItem(.flexible(), spacing: 14), GridItem(.flexible(), spacing: 14)]
                LazyVGrid(columns: columns, spacing: 18) {
                    if filter == .all, let liked = library.likedPlaylist {
                        NavigationLink(value: liked.id) {
                            PlaylistCardTile(playlist: liked, width: 162)
                        }
                        .buttonStyle(.plain)
                    }

                    ForEach(library.userPlaylists) { pl in
                        NavigationLink(value: pl.id) {
                            PlaylistCardTile(playlist: pl, width: 162)
                        }
                        .buttonStyle(.plain)
                    }

                    Button(action: onOpenCreatePlaylistModal) {
                        VStack(spacing: 8) {
                            Image(systemName: "plus")
                                .font(.system(size: 24))
                                .foregroundColor(CisumTheme.textSecondary)
                            Text("Tạo danh sách mới")
                                .font(.system(size: 13, weight: .medium))
                                .foregroundColor(CisumTheme.textSecondary)
                        }
                        .frame(width: 162, height: 162)
                        .background(CisumTheme.bgSurface)
                        .clipShape(RoundedRectangle(cornerRadius: CisumTheme.radiusMD, style: .continuous))
                        .overlay(
                            RoundedRectangle(cornerRadius: CisumTheme.radiusMD, style: .continuous)
                                .stroke(CisumTheme.borderStrong, style: StrokeStyle(lineWidth: 1, dash: [5]))
                        )
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 12)
        }
        .background(CisumTheme.bgPage)
        .navigationTitle("Thư viện")
        .navigationBarTitleDisplayMode(.large)
        .toolbar {
            ToolbarItemGroup(placement: .navigationBarTrailing) {
                Button(action: onOpenSpotifyModal) {
                    Image(systemName: "square.and.arrow.down")
                        .foregroundColor(CisumTheme.textSecondary)
                }
                Button(action: onOpenCreatePlaylistModal) {
                    Image(systemName: "plus")
                        .foregroundColor(CisumTheme.textPrimary)
                }
            }
        }
    }
}
