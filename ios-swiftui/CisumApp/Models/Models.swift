import Foundation

public struct Track: Codable, Identifiable, Hashable, Sendable {
    public let id: String
    public var title: String
    public var artist: String
    public var duration: Double
    public var durationStr: String
    public var thumbnail: String
    public var url: String?
    public var youtubeId: String?
    public var isSpotify: Bool?
    public var spotifyUri: String?
    public var query: String?

    public init(
        id: String,
        title: String,
        artist: String,
        duration: Double = 0,
        durationStr: String = "0:00",
        thumbnail: String = "",
        url: String? = nil,
        youtubeId: String? = nil,
        isSpotify: Bool? = nil,
        spotifyUri: String? = nil,
        query: String? = nil
    ) {
        self.id = id
        self.title = title
        self.artist = artist
        self.duration = duration
        self.durationStr = durationStr
        self.thumbnail = thumbnail
        self.url = url
        self.youtubeId = youtubeId
        self.isSpotify = isSpotify
        self.spotifyUri = spotifyUri
        self.query = query
    }

    public var resolvedVideoId: String {
        if let youtubeId = youtubeId, !youtubeId.isEmpty {
            return youtubeId
        }
        return id
    }

    public var needsYouTubeMatch: Bool {
        if isSpotify == true {
            if let youtubeId = youtubeId, !youtubeId.isEmpty {
                return false
            }
            return true
        }
        return false
    }

    public var formattedDuration: String {
        if !durationStr.isEmpty {
            return durationStr
        }
        return TimeFormatter.mmss(duration)
    }
}

public struct Playlist: Codable, Identifiable, Hashable, Sendable {
    public let id: String
    public var name: String
    public var description: String
    public var coverUrl: String
    public var trackIds: [String]
    public var isSystem: Bool
    public var createdAt: Double

    public init(
        id: String,
        name: String,
        description: String = "",
        coverUrl: String = "",
        trackIds: [String] = [],
        isSystem: Bool = false,
        createdAt: Double = Date().timeIntervalSince1970 * 1000
    ) {
        self.id = id
        self.name = name
        self.description = description
        self.coverUrl = coverUrl
        self.trackIds = trackIds
        self.isSystem = isSystem
        self.createdAt = createdAt
    }

    public var isLikedPlaylist: Bool {
        id == "liked-songs"
    }
}

public enum RepeatMode: String, Codable, CaseIterable, Sendable {
    case off
    case all
    case one

    public func next() -> RepeatMode {
        switch self {
        case .off: return .all
        case .all: return .one
        case .one: return .off
        }
    }
}

public struct SpotifyImportPreview: Codable, Sendable {
    public let id: String
    public let playlistId: String?
    public let name: String
    public let description: String
    public let coverUrl: String
    public let total: Int
    public let tracks: [Track]
    public let isFullList: Bool?
    public let hasMoreThan100: Bool?
    public let usedFallback: Bool?
    public let apiErrorNote: String?

    public init(
        id: String,
        playlistId: String? = nil,
        name: String,
        description: String = "",
        coverUrl: String = "",
        total: Int,
        tracks: [Track],
        isFullList: Bool? = nil,
        hasMoreThan100: Bool? = nil,
        usedFallback: Bool? = nil,
        apiErrorNote: String? = nil
    ) {
        self.id = id
        self.playlistId = playlistId
        self.name = name
        self.description = description
        self.coverUrl = coverUrl
        self.total = total
        self.tracks = tracks
        self.isFullList = isFullList
        self.hasMoreThan100 = hasMoreThan100
        self.usedFallback = usedFallback
        self.apiErrorNote = apiErrorNote
    }
}

public struct CisumUserSession: Codable, Equatable, Sendable {
    public let uid: String
    public var email: String
    public var displayName: String
    public var photoURL: String
    public var idToken: String
    public var refreshToken: String
    public var expiresAt: TimeInterval
    public var isAnonymous: Bool

    public init(
        uid: String,
        email: String = "",
        displayName: String = "",
        photoURL: String = "",
        idToken: String,
        refreshToken: String,
        expiresAt: TimeInterval,
        isAnonymous: Bool = false
    ) {
        self.uid = uid
        self.email = email
        self.displayName = displayName
        self.photoURL = photoURL
        self.idToken = idToken
        self.refreshToken = refreshToken
        self.expiresAt = expiresAt
        self.isAnonymous = isAnonymous
    }

    public var isExpiringSoon: Bool {
        Date().timeIntervalSince1970 >= (expiresAt - 120)
    }
}

public enum DefaultLibraryData {
    public static let coverPresets: [String] = [
        "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=400&auto=format&fit=crop&q=80",
        "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=400&auto=format&fit=crop&q=80",
        "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=400&auto=format&fit=crop&q=80",
        "https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=400&auto=format&fit=crop&q=80",
        "https://images.unsplash.com/photo-1459749411175-04bf5292ceea?w=400&auto=format&fit=crop&q=80"
    ]

    public static let initialTracks: [Track] = [
        Track(
            id: "vTJdVE_gjI0",
            title: "Đen x JustaTee - Đi Về Nhà",
            artist: "Đen Vâu Official",
            duration: 206,
            durationStr: "3:26",
            thumbnail: "https://i.ytimg.com/vi/vTJdVE_gjI0/hq720.jpg",
            url: "https://www.youtube.com/watch?v=vTJdVE_gjI0"
        ),
        Track(
            id: "psZ1g9fMfeo",
            title: "CHÚNG TA CỦA HIỆN TẠI",
            artist: "Sơn Tùng M-TP",
            duration: 303,
            durationStr: "5:03",
            thumbnail: "https://i.ytimg.com/vi/psZ1g9fMfeo/hq720.jpg",
            url: "https://www.youtube.com/watch?v=psZ1g9fMfeo"
        ),
        Track(
            id: "aT6Wk_K8a_Q",
            title: "Nấu Ăn Cho Em",
            artist: "Đen ft. PiaLinh",
            duration: 254,
            durationStr: "4:14",
            thumbnail: "https://i.ytimg.com/vi/aT6Wk_K8a_Q/hqdefault.jpg",
            url: "https://www.youtube.com/watch?v=aT6Wk_K8a_Q"
        ),
        Track(
            id: "jfKfPfyJRdk",
            title: "lofi hip hop radio - beats to relax/study to",
            artist: "Lofi Girl",
            duration: 180,
            durationStr: "3:00",
            thumbnail: "https://i.ytimg.com/vi/jfKfPfyJRdk/hqdefault.jpg",
            url: "https://www.youtube.com/watch?v=jfKfPfyJRdk"
        ),
        Track(
            id: "3JZ_D3ELwOQ",
            title: "Berlin Chillout Lounge & Coffee House Music",
            artist: "Café de Paris",
            duration: 240,
            durationStr: "4:00",
            thumbnail: "https://i.ytimg.com/vi/3JZ_D3ELwOQ/hqdefault.jpg",
            url: "https://www.youtube.com/watch?v=3JZ_D3ELwOQ"
        ),
        Track(
            id: "fJ9rUzIMcZQ",
            title: "Bohemian Rhapsody",
            artist: "Queen",
            duration: 359,
            durationStr: "5:59",
            thumbnail: "https://i.ytimg.com/vi/fJ9rUzIMcZQ/hqdefault.jpg",
            url: "https://www.youtube.com/watch?v=fJ9rUzIMcZQ"
        )
    ]

    public static func defaultPlaylists() -> [Playlist] {
        let now = Date().timeIntervalSince1970 * 1000
        return [
            Playlist(
                id: "liked-songs",
                name: "Bài hát đã thích",
                description: "Tất cả bài hát bạn đã yêu thích",
                coverUrl: "https://images.unsplash.com/photo-1518609878373-06d740f60d8b?w=400&auto=format&fit=crop&q=80",
                trackIds: ["vTJdVE_gjI0", "psZ1g9fMfeo", "aT6Wk_K8a_Q"],
                isSystem: true,
                createdAt: now
            ),
            Playlist(
                id: "vpop-hits",
                name: "V-Pop Yêu Thích",
                description: "Tuyển tập những bài hát V-Pop cảm xúc và thịnh hành nhất",
                coverUrl: "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=400&auto=format&fit=crop&q=80",
                trackIds: ["vTJdVE_gjI0", "psZ1g9fMfeo", "aT6Wk_K8a_Q"],
                isSystem: false,
                createdAt: now - 86_400_000
            ),
            Playlist(
                id: "chill-lofi",
                name: "Lofi Chill ban đêm",
                description: "Giai điệu êm dịu giúp thư giãn, tập trung làm việc và học tập",
                coverUrl: "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=400&auto=format&fit=crop&q=80",
                trackIds: ["jfKfPfyJRdk", "3JZ_D3ELwOQ"],
                isSystem: false,
                createdAt: now - 172_800_000
            )
        ]
    }
}
