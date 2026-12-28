import Foundation

public enum FirestoreValueCodec {
    public static func encodeString(_ value: String) -> [String: Any] {
        ["stringValue": value]
    }

    public static func encodeBool(_ value: Bool) -> [String: Any] {
        ["booleanValue": value]
    }

    public static func encodeDouble(_ value: Double) -> [String: Any] {
        if value.rounded() == value, value.isFinite, abs(value) < 9_000_000_000_000_000 {
            return ["integerValue": String(Int64(value))]
        }
        return ["doubleValue": value]
    }

    public static func encodeStringArray(_ values: [String]) -> [String: Any] {
        ["arrayValue": ["values": values.map { encodeString($0) }]]
    }

    public static func encodeTrack(_ track: Track) -> [String: Any] {
        var fields: [String: Any] = [
            "id": encodeString(track.id),
            "title": encodeString(track.title),
            "artist": encodeString(track.artist),
            "duration": encodeDouble(track.duration),
            "durationStr": encodeString(track.durationStr),
            "thumbnail": encodeString(track.thumbnail)
        ]
        if let url = track.url { fields["url"] = encodeString(url) }
        if let youtubeId = track.youtubeId { fields["youtubeId"] = encodeString(youtubeId) }
        if let isSpotify = track.isSpotify { fields["isSpotify"] = encodeBool(isSpotify) }
        if let spotifyUri = track.spotifyUri { fields["spotifyUri"] = encodeString(spotifyUri) }
        if let query = track.query { fields["query"] = encodeString(query) }
        return fields
    }

    public static func decodeTrack(from fields: [String: Any]) -> Track? {
        guard let id = readString(fields["id"]), !id.isEmpty else { return nil }
        let title = readString(fields["title"]) ?? "Bài hát"
        let artist = readString(fields["artist"]) ?? ""
        let duration = readDouble(fields["duration"]) ?? 0
        let durationStr = readString(fields["durationStr"]) ?? TimeFormatter.mmss(duration)
        let thumbnail = readString(fields["thumbnail"]) ?? ""
        return Track(
            id: id,
            title: title,
            artist: artist,
            duration: duration,
            durationStr: durationStr,
            thumbnail: thumbnail,
            url: readString(fields["url"]),
            youtubeId: readString(fields["youtubeId"]),
            isSpotify: readBool(fields["isSpotify"]),
            spotifyUri: readString(fields["spotifyUri"]),
            query: readString(fields["query"])
        )
    }

    public static func encodePlaylist(_ playlist: Playlist) -> [String: Any] {
        [
            "id": encodeString(playlist.id),
            "name": encodeString(playlist.name),
            "description": encodeString(playlist.description),
            "coverUrl": encodeString(playlist.coverUrl),
            "trackIds": encodeStringArray(playlist.trackIds),
            "isSystem": encodeBool(playlist.isSystem),
            "createdAt": encodeDouble(playlist.createdAt)
        ]
    }

    public static func decodePlaylist(from fields: [String: Any]) -> Playlist? {
        guard let id = readString(fields["id"]), !id.isEmpty else { return nil }
        let name = readString(fields["name"]) ?? "Danh sách phát"
        let description = readString(fields["description"]) ?? ""
        let coverUrl = readString(fields["coverUrl"]) ?? ""
        let trackIds = readStringArray(fields["trackIds"])
        let isSystem = readBool(fields["isSystem"]) ?? false
        let createdAt = readDouble(fields["createdAt"]) ?? (Date().timeIntervalSince1970 * 1000)
        return Playlist(
            id: id,
            name: name,
            description: description,
            coverUrl: coverUrl,
            trackIds: trackIds,
            isSystem: isSystem,
            createdAt: createdAt
        )
    }

    public static func encodeUserProfile(_ user: CisumUserSession) -> [String: Any] {
        [
            "uid": encodeString(user.uid),
            "displayName": encodeString(user.displayName.isEmpty ? "Cisum User" : user.displayName),
            "email": encodeString(user.email),
            "photoURL": encodeString(user.photoURL),
            "lastSyncAt": encodeDouble(Date().timeIntervalSince1970 * 1000)
        ]
    }

    private static func readString(_ raw: Any?) -> String? {
        (raw as? [String: Any])?["stringValue"] as? String
    }

    private static func readBool(_ raw: Any?) -> Bool? {
        (raw as? [String: Any])?["booleanValue"] as? Bool
    }

    private static func readDouble(_ raw: Any?) -> Double? {
        guard let dict = raw as? [String: Any] else { return nil }
        if let d = dict["doubleValue"] as? Double { return d }
        if let iStr = dict["integerValue"] as? String, let d = Double(iStr) { return d }
        if let i = dict["integerValue"] as? Int { return Double(i) }
        return nil
    }

    private static func readStringArray(_ raw: Any?) -> [String] {
        guard let dict = raw as? [String: Any],
              let arrayValue = dict["arrayValue"] as? [String: Any],
              let values = arrayValue["values"] as? [[String: Any]] else {
            return []
        }
        return values.compactMap { $0["stringValue"] as? String }
    }
}
