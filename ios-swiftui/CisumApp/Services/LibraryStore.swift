import Combine
import Foundation

@MainActor
public final class LibraryStore: ObservableObject {
    @Published public private(set) var playlists: [Playlist] = []
    @Published public private(set) var allTracks: [Track] = []
    @Published public private(set) var tracksById: [String: Track] = [:]
    @Published public private(set) var likedTrackIds: Set<String> = []
    @Published public private(set) var isSyncing: Bool = false
    @Published public var syncError: String?

    private let syncService: FirestoreSyncService
    private let storageDirectory: URL

    public var userPlaylists: [Playlist] {
        playlists.filter { !$0.isSystem }
    }

    public var likedPlaylist: Playlist? {
        playlists.first(where: { $0.id == "liked-songs" })
    }

    public init(syncService: FirestoreSyncService = FirestoreSyncService()) {
        self.syncService = syncService
        let appSupport = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? FileManager.default.temporaryDirectory
        self.storageDirectory = appSupport.appendingPathComponent("Cisum", isDirectory: true)
        loadLocalCache()
    }

    public func tracks(in playlist: Playlist) -> [Track] {
        playlist.trackIds.compactMap { tracksById[$0] }
    }

    public func isLiked(_ trackId: String) -> Bool {
        likedTrackIds.contains(trackId)
    }

    public func createPlaylist(
        name: String,
        description: String = "",
        coverUrl: String = "",
        auth: AuthManager? = nil
    ) -> Playlist {
        let newId = "pl-\(Int(Date().timeIntervalSince1970 * 1000))"
        let finalCover = coverUrl.isEmpty ? DefaultLibraryData.coverPresets[0] : coverUrl
        let playlist = Playlist(
            id: newId,
            name: name.isEmpty ? "Danh sách phát của tôi" : name,
            description: description.isEmpty ? "Playlist cá nhân tạo bởi Cisum" : description,
            coverUrl: finalCover,
            trackIds: [],
            isSystem: false,
            createdAt: Date().timeIntervalSince1970 * 1000
        )

        playlists.append(playlist)
        persistLocalCache()

        if let auth = auth {
            scheduleCloudWrite(auth: auth) { [syncService] uid, token in
                try await syncService.upsertPlaylist(uid: uid, idToken: token, playlist: playlist)
            }
        }
        return playlist
    }

    public func deletePlaylist(id: String, auth: AuthManager? = nil) {
        guard let target = playlists.first(where: { $0.id == id }), !target.isSystem else { return }
        playlists.removeAll(where: { $0.id == id })
        persistLocalCache()

        if let auth = auth {
            scheduleCloudWrite(auth: auth) { [syncService] uid, token in
                try await syncService.deletePlaylist(uid: uid, idToken: token, playlistId: id)
            }
        }
    }

    public func addTrack(_ track: Track, to playlistId: String, auth: AuthManager? = nil) {
        upsertLocalTrack(track)
        guard let idx = playlists.firstIndex(where: { $0.id == playlistId }) else { return }
        guard !playlists[idx].trackIds.contains(track.id) else {
            persistLocalCache()
            return
        }

        playlists[idx].trackIds.append(track.id)
        if playlistId == "liked-songs" {
            likedTrackIds.insert(track.id)
        }
        let updatedPlaylist = playlists[idx]
        persistLocalCache()

        if let auth = auth {
            scheduleCloudWrite(auth: auth) { [syncService] uid, token in
                try await syncService.upsertTrack(uid: uid, idToken: token, track: track)
                try await syncService.upsertPlaylist(uid: uid, idToken: token, playlist: updatedPlaylist)
            }
        }
    }

    public func removeTrack(id trackId: String, from playlistId: String, auth: AuthManager? = nil) {
        guard let idx = playlists.firstIndex(where: { $0.id == playlistId }) else { return }
        playlists[idx].trackIds.removeAll(where: { $0 == trackId })
        if playlistId == "liked-songs" {
            likedTrackIds.remove(trackId)
        }
        let updatedPlaylist = playlists[idx]
        persistLocalCache()

        if let auth = auth {
            scheduleCloudWrite(auth: auth) { [syncService] uid, token in
                try await syncService.upsertPlaylist(uid: uid, idToken: token, playlist: updatedPlaylist)
            }
        }
    }

    public func toggleLike(_ track: Track, auth: AuthManager? = nil) {
        upsertLocalTrack(track)
        guard let idx = playlists.firstIndex(where: { $0.id == "liked-songs" }) else { return }

        if likedTrackIds.contains(track.id) {
            likedTrackIds.remove(track.id)
            playlists[idx].trackIds.removeAll(where: { $0 == track.id })
        } else {
            likedTrackIds.insert(track.id)
            playlists[idx].trackIds.insert(track.id, at: 0)
        }
        let updatedPlaylist = playlists[idx]
        persistLocalCache()

        if let auth = auth {
            scheduleCloudWrite(auth: auth) { [syncService] uid, token in
                try await syncService.upsertTrack(uid: uid, idToken: token, track: track)
                try await syncService.upsertPlaylist(uid: uid, idToken: token, playlist: updatedPlaylist)
            }
        }
    }

    public func importPlaylist(_ playlist: Playlist, tracks: [Track], auth: AuthManager? = nil) {
        for track in tracks {
            tracksById[track.id] = track
        }
        allTracks = Array(tracksById.values)
        playlists.removeAll(where: { $0.id == playlist.id })
        playlists.insert(playlist, at: 0)
        persistLocalCache()

        if let auth = auth, let user = auth.currentUser {
            scheduleCloudWrite(auth: auth) { [syncService] uid, token in
                try await syncService.batchUpload(
                    uid: uid,
                    idToken: token,
                    user: user,
                    playlists: [playlist],
                    tracks: tracks
                )
            }
        }
    }

    private func scheduleCloudWrite(
        auth: AuthManager,
        operation: @escaping @Sendable (String, String) async throws -> Void
    ) {
        guard let uid = auth.currentUser?.uid else { return }
        Task {
            do {
                let token = try await auth.validIdToken()
                try await operation(uid, token)
            } catch {
                self.syncError = error.localizedDescription
            }
        }
    }

    public func syncWithCloud(auth: AuthManager) async {
        guard let user = auth.currentUser else { return }
        isSyncing = true
        syncError = nil
        defer { isSyncing = false }

        do {
            let token = try await auth.validIdToken()
            let cloudPlaylists = try await syncService.fetchPlaylists(uid: user.uid, idToken: token)
            let cloudTracks = try await syncService.fetchTracks(uid: user.uid, idToken: token)

            if cloudPlaylists.isEmpty && !playlists.isEmpty {
                try await syncService.batchUpload(
                    uid: user.uid,
                    idToken: token,
                    user: user,
                    playlists: playlists,
                    tracks: allTracks
                )
            } else {
                if !cloudPlaylists.isEmpty {
                    playlists = cloudPlaylists.sorted { lhs, rhs in
                        if lhs.isSystem != rhs.isSystem { return lhs.isSystem }
                        return lhs.createdAt > rhs.createdAt
                    }
                    syncLikedSet()
                }
                if !cloudTracks.isEmpty {
                    allTracks = cloudTracks
                    tracksById = Dictionary(uniqueKeysWithValues: cloudTracks.map { ($0.id, $0) })
                }
                persistLocalCache()
            }
        } catch {
            syncError = error.localizedDescription
        }
    }

    public func uploadLocalToCloud(auth: AuthManager) async throws {
        guard let user = auth.currentUser else { return }
        isSyncing = true
        syncError = nil
        defer { isSyncing = false }

        let token = try await auth.validIdToken()
        try await syncService.batchUpload(
            uid: user.uid,
            idToken: token,
            user: user,
            playlists: playlists,
            tracks: allTracks
        )
    }

    // MARK: - Local Cache

    private func upsertLocalTrack(_ track: Track) {
        if tracksById[track.id] == nil {
            allTracks.append(track)
        } else if let idx = allTracks.firstIndex(where: { $0.id == track.id }) {
            allTracks[idx] = track
        }
        tracksById[track.id] = track
    }

    private func syncLikedSet() {
        likedTrackIds = Set(likedPlaylist?.trackIds ?? [])
    }

    private var playlistsFileURL: URL {
        storageDirectory.appendingPathComponent("playlists.json")
    }

    private var tracksFileURL: URL {
        storageDirectory.appendingPathComponent("tracks.json")
    }

    private func loadLocalCache() {
        try? FileManager.default.createDirectory(at: storageDirectory, withIntermediateDirectories: true)

        if let data = try? Data(contentsOf: playlistsFileURL),
           let decoded = try? JSONDecoder().decode([Playlist].self, from: data),
           !decoded.isEmpty {
            playlists = decoded
        } else {
            playlists = DefaultLibraryData.defaultPlaylists()
        }

        if let data = try? Data(contentsOf: tracksFileURL),
           let decoded = try? JSONDecoder().decode([Track].self, from: data),
           !decoded.isEmpty {
            allTracks = decoded
        } else {
            allTracks = DefaultLibraryData.initialTracks
        }

        tracksById = Dictionary(uniqueKeysWithValues: allTracks.map { ($0.id, $0) })
        syncLikedSet()
        persistLocalCache()
    }

    private func persistLocalCache() {
        try? FileManager.default.createDirectory(at: storageDirectory, withIntermediateDirectories: true)
        if let pData = try? JSONEncoder().encode(playlists) {
            try? pData.write(to: playlistsFileURL, options: [.atomic])
        }
        if let tData = try? JSONEncoder().encode(allTracks) {
            try? tData.write(to: tracksFileURL, options: [.atomic])
        }
    }
}
