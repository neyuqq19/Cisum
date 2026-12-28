import Foundation

public enum FirestoreSyncError: LocalizedError, Sendable {
    case invalidURL
    case httpError(statusCode: Int, message: String)

    public var errorDescription: String? {
        switch self {
        case .invalidURL:
            return "Đường dẫn Firestore không hợp lệ."
        case .httpError(_, let message):
            return message
        }
    }
}

public struct FirestoreSyncService: Sendable {
    private let config: CisumFirebaseConfig
    private let session: URLSession

    public init(config: CisumFirebaseConfig = .default, session: URLSession = .shared) {
        self.config = config
        self.session = session
    }

    public func fetchPlaylists(uid: String, idToken: String) async throws -> [Playlist] {
        let docs = try await listCollection(path: "users/\(uid)/playlists", idToken: idToken)
        return docs.compactMap { doc in
            guard let fields = doc["fields"] as? [String: Any] else { return nil }
            return FirestoreValueCodec.decodePlaylist(from: fields)
        }
    }

    public func fetchTracks(uid: String, idToken: String) async throws -> [Track] {
        let docs = try await listCollection(path: "users/\(uid)/tracks", idToken: idToken)
        return docs.compactMap { doc in
            guard let fields = doc["fields"] as? [String: Any] else { return nil }
            return FirestoreValueCodec.decodeTrack(from: fields)
        }
    }

    public func upsertPlaylist(uid: String, idToken: String, playlist: Playlist) async throws {
        try await patchDocument(
            path: "users/\(uid)/playlists/\(playlist.id)",
            fields: FirestoreValueCodec.encodePlaylist(playlist),
            idToken: idToken
        )
    }

    public func deletePlaylist(uid: String, idToken: String, playlistId: String) async throws {
        let url = config.firestoreBaseURL.appendingPathComponent("users/\(uid)/playlists/\(playlistId)")
        var request = URLRequest(url: url)
        request.httpMethod = "DELETE"
        request.setValue("Bearer \(idToken)", forHTTPHeaderField: "Authorization")

        let (data, response) = try await session.data(for: request)
        try validateResponse(response, data: data, allowedStatuses: [404], fallbackMessage: "Không thể xóa playlist trên Firestore.")
    }

    public func upsertTrack(uid: String, idToken: String, track: Track) async throws {
        try await patchDocument(
            path: "users/\(uid)/tracks/\(track.id)",
            fields: FirestoreValueCodec.encodeTrack(track),
            idToken: idToken
        )
    }

    public func batchUpload(
        uid: String,
        idToken: String,
        user: CisumUserSession?,
        playlists: [Playlist],
        tracks: [Track]
    ) async throws {
        var writes: [[String: Any]] = []

        if let user = user {
            let fields = FirestoreValueCodec.encodeUserProfile(user)
            writes.append([
                "update": [
                    "name": config.documentResourceName(relativePath: "users/\(uid)"),
                    "fields": fields
                ],
                "updateMask": ["fieldPaths": Array(fields.keys)]
            ])
        }

        for pl in playlists {
            let fields = FirestoreValueCodec.encodePlaylist(pl)
            writes.append([
                "update": [
                    "name": config.documentResourceName(relativePath: "users/\(uid)/playlists/\(pl.id)"),
                    "fields": fields
                ],
                "updateMask": ["fieldPaths": Array(fields.keys)]
            ])
        }

        for track in tracks {
            let fields = FirestoreValueCodec.encodeTrack(track)
            writes.append([
                "update": [
                    "name": config.documentResourceName(relativePath: "users/\(uid)/tracks/\(track.id)"),
                    "fields": fields
                ],
                "updateMask": ["fieldPaths": Array(fields.keys)]
            ])
        }

        let chunkSize = 400
        var start = 0
        while start < writes.count {
            let end = min(start + chunkSize, writes.count)
            let chunk = Array(writes[start..<end])
            try await commitWrites(chunk, idToken: idToken)
            start = end
        }
    }

    // MARK: - Private

    private func listCollection(path: String, idToken: String) async throws -> [[String: Any]] {
        var allDocs: [[String: Any]] = []
        var pageToken: String?

        repeat {
            guard var components = URLComponents(
                url: config.firestoreBaseURL.appendingPathComponent(path),
                resolvingAgainstBaseURL: false
            ) else {
                throw FirestoreSyncError.invalidURL
            }
            var items = [URLQueryItem(name: "pageSize", value: "300")]
            if let pageToken = pageToken {
                items.append(URLQueryItem(name: "pageToken", value: pageToken))
            }
            components.queryItems = items
            guard let url = components.url else { throw FirestoreSyncError.invalidURL }

            var request = URLRequest(url: url)
            request.httpMethod = "GET"
            request.setValue("Bearer \(idToken)", forHTTPHeaderField: "Authorization")

            let (data, response) = try await session.data(for: request)
            try validateResponse(response, data: data, fallbackMessage: "Lỗi đọc Firestore.")
            guard let json = try JSONSerialization.jsonObject(with: data) as? [String: Any] else {
                break
            }
            if let docs = json["documents"] as? [[String: Any]] {
                allDocs.append(contentsOf: docs)
            }
            pageToken = json["nextPageToken"] as? String
        } while pageToken != nil && !(pageToken?.isEmpty ?? true)

        return allDocs
    }

    private func patchDocument(path: String, fields: [String: Any], idToken: String) async throws {
        guard var components = URLComponents(
            url: config.firestoreBaseURL.appendingPathComponent(path),
            resolvingAgainstBaseURL: false
        ) else {
            throw FirestoreSyncError.invalidURL
        }
        components.queryItems = fields.keys.sorted().map {
            URLQueryItem(name: "updateMask.fieldPaths", value: $0)
        }
        guard let url = components.url else { throw FirestoreSyncError.invalidURL }

        var request = URLRequest(url: url)
        request.httpMethod = "PATCH"
        request.setValue("Bearer \(idToken)", forHTTPHeaderField: "Authorization")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONSerialization.data(withJSONObject: ["fields": fields])

        let (data, response) = try await session.data(for: request)
        try validateResponse(response, data: data, fallbackMessage: "Lỗi ghi Firestore.")
    }

    private func commitWrites(_ writes: [[String: Any]], idToken: String) async throws {
        var request = URLRequest(url: config.firestoreCommitURL)
        request.httpMethod = "POST"
        request.setValue("Bearer \(idToken)", forHTTPHeaderField: "Authorization")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONSerialization.data(withJSONObject: ["writes": writes])

        let (data, response) = try await session.data(for: request)
        try validateResponse(response, data: data, fallbackMessage: "Lỗi đồng bộ theo lô Firestore.")
    }

    private func validateResponse(
        _ response: URLResponse,
        data: Data,
        allowedStatuses: Set<Int> = [],
        fallbackMessage: String
    ) throws {
        guard let http = response as? HTTPURLResponse else { return }
        guard !(200...299).contains(http.statusCode), !allowedStatuses.contains(http.statusCode) else {
            return
        }
        throw FirestoreSyncError.httpError(
            statusCode: http.statusCode,
            message: String(data: data, encoding: .utf8) ?? "\(fallbackMessage) (HTTP \(http.statusCode))."
        )
    }
}
