import Foundation

public enum CisumAPIError: LocalizedError, Sendable {
    case invalidURL
    case httpError(statusCode: Int, message: String)
    case decodingError(String)

    public var errorDescription: String? {
        switch self {
        case .invalidURL:
            return "Đường dẫn API không hợp lệ."
        case .httpError(_, let message):
            return message
        case .decodingError(let message):
            return "Dữ liệu trả về không hợp lệ: \(message)"
        }
    }
}

public struct CisumAPIClient: Sendable {
    private struct SearchResponse: Decodable {
        let results: [Track]
    }

    private struct ErrorResponse: Decodable {
        let error: String?
    }

    public static let defaultBaseURL = URL(string: "https://cisum-music.vercel.app")!

    private let baseURL: URL
    private let session: URLSession

    public init(baseURL: URL = CisumAPIClient.defaultBaseURL, session: URLSession = .shared) {
        self.baseURL = baseURL
        self.session = session
    }

    public func search(query: String) async throws -> [Track] {
        let trimmed = query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return [] }
        let url = try buildURL(path: "/api/search", items: [URLQueryItem(name: "q", value: trimmed)])
        let data = try await get(url)
        let decoded = try decode(SearchResponse.self, from: data)
        return decoded.results
    }

    public func trending() async throws -> [Track] {
        let url = try buildURL(path: "/api/trending", items: [])
        let data = try await get(url)
        let decoded = try decode(SearchResponse.self, from: data)
        return decoded.results
    }

    public func resolve(url targetURL: String) async throws -> Track {
        let trimmed = targetURL.trimmingCharacters(in: .whitespacesAndNewlines)
        let url = try buildURL(path: "/api/resolve", items: [URLQueryItem(name: "url", value: trimmed)])
        let data = try await get(url)
        return try decode(Track.self, from: data)
    }

    public func matchYouTube(query: String) async throws -> Track {
        let trimmed = query.trimmingCharacters(in: .whitespacesAndNewlines)
        let url = try buildURL(path: "/api/match-youtube", items: [URLQueryItem(name: "q", value: trimmed)])
        let data = try await get(url)
        return try decode(Track.self, from: data)
    }

    public func importSpotify(
        url targetURL: String,
        clientId: String = "",
        clientSecret: String = ""
    ) async throws -> SpotifyImportPreview {
        var items = [URLQueryItem(name: "url", value: targetURL.trimmingCharacters(in: .whitespacesAndNewlines))]
        let cleanId = clientId.trimmingCharacters(in: .whitespacesAndNewlines)
        let cleanSecret = clientSecret.trimmingCharacters(in: .whitespacesAndNewlines)
        if !cleanId.isEmpty && !cleanSecret.isEmpty {
            items.append(URLQueryItem(name: "clientId", value: cleanId))
            items.append(URLQueryItem(name: "clientSecret", value: cleanSecret))
        }
        let url = try buildURL(path: "/api/spotify-import", items: items)
        let data = try await get(url)
        return try decode(SpotifyImportPreview.self, from: data)
    }

    private func buildURL(path: String, items: [URLQueryItem]) throws -> URL {
        guard var components = URLComponents(url: baseURL, resolvingAgainstBaseURL: false) else {
            throw CisumAPIError.invalidURL
        }
        components.path = path
        if !items.isEmpty {
            components.queryItems = items
        }
        guard let url = components.url else {
            throw CisumAPIError.invalidURL
        }
        return url
    }

    private func get(_ url: URL) async throws -> Data {
        let (data, response) = try await session.data(from: url)
        guard let http = response as? HTTPURLResponse else {
            throw CisumAPIError.httpError(statusCode: 0, message: "Phản hồi mạng không hợp lệ.")
        }
        guard (200...299).contains(http.statusCode) else {
            let errMsg = (try? JSONDecoder().decode(ErrorResponse.self, from: data))?.error
            throw CisumAPIError.httpError(
                statusCode: http.statusCode,
                message: errMsg ?? "Lỗi máy chủ (HTTP \(http.statusCode))."
            )
        }
        return data
    }

    private func decode<T: Decodable>(_ type: T.Type, from data: Data) throws -> T {
        do {
            return try JSONDecoder().decode(type, from: data)
        } catch {
            throw CisumAPIError.decodingError(error.localizedDescription)
        }
    }
}
