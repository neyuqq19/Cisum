import Foundation

public struct YouTubeExtractionResult: Sendable {
    public let urls: [URL]
    public let error: String?

    public init(urls: [URL], error: String?) {
        self.urls = urls
        self.error = error
    }
}

public actor YouTubeExtractor {
    private struct InnerTubeClient: Sendable {
        let name: String
        let clientId: String
        let version: String
        let userAgent: String
        let deviceMake: String?
        let deviceModel: String
        let osName: String?
        let osVersion: String?
        let androidSdkVersion: Int?
        let hl: String
        let gl: String

        func makeContextDictionary() -> [String: Any] {
            var dict: [String: Any] = [
                "clientName": name,
                "clientVersion": version,
                "deviceModel": deviceModel,
                "hl": hl,
                "gl": gl
            ]
            if let deviceMake = deviceMake { dict["deviceMake"] = deviceMake }
            if let osName = osName { dict["osName"] = osName }
            if let osVersion = osVersion { dict["osVersion"] = osVersion }
            if let androidSdkVersion = androidSdkVersion { dict["androidSdkVersion"] = androidSdkVersion }
            return dict
        }
    }

    private struct CacheEntry: Sendable {
        let urls: [URL]
        let timestamp: Date
    }

    private static let cacheTTL: TimeInterval = 30 * 60
    private static let clients: [InnerTubeClient] = [
        InnerTubeClient(
            name: "VISIONOS",
            clientId: "101",
            version: "1.02",
            userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15",
            deviceMake: "Apple",
            deviceModel: "RealityDevice17,1",
            osName: "visionOS",
            osVersion: "26.5.23O471",
            androidSdkVersion: nil,
            hl: "vi",
            gl: "VN"
        ),
        InnerTubeClient(
            name: "IOS",
            clientId: "5",
            version: "20.11.6",
            userAgent: "com.google.ios.youtube/20.11.6 (iPhone10,4; U; CPU iOS 16_7_7 like Mac OS X)",
            deviceMake: nil,
            deviceModel: "iPhone10,4",
            osName: "iOS",
            osVersion: "16.7.7.20H330",
            androidSdkVersion: nil,
            hl: "vi",
            gl: "VN"
        ),
        InnerTubeClient(
            name: "ANDROID_VR",
            clientId: "28",
            version: "1.65.10",
            userAgent: "com.google.android.apps.youtube.vr.oculus/1.65.10 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip",
            deviceMake: "Oculus",
            deviceModel: "Quest 3",
            osName: nil,
            osVersion: nil,
            androidSdkVersion: 32,
            hl: "vi",
            gl: "VN"
        )
    ]

    private let session: URLSession
    private var cache: [String: CacheEntry] = [:]
    private var cachedVisitorData: String?

    public init(session: URLSession = .shared) {
        self.session = session
    }

    public func clearCache(videoId: String? = nil) {
        if let videoId = videoId {
            cache.removeValue(forKey: videoId)
        } else {
            cache.removeAll()
            cachedVisitorData = nil
        }
    }

    public func extractCandidates(videoId: String, forceRefresh: Bool = false) async -> YouTubeExtractionResult {
        guard !videoId.isEmpty else {
            return YouTubeExtractionResult(urls: [], error: "Thiếu mã video YouTube.")
        }

        if !forceRefresh, let entry = cache[videoId], Date().timeIntervalSince(entry.timestamp) < Self.cacheTTL, !entry.urls.isEmpty {
            return YouTubeExtractionResult(urls: entry.urls, error: nil)
        }
        if forceRefresh {
            cache.removeValue(forKey: videoId)
        }

        let visitorData = await fetchVisitorData(forceRefresh: forceRefresh)
        var errors: [String] = []

        for client in Self.clients {
            do {
                guard let endpoint = URL(string: "https://www.youtube.com/youtubei/v1/player?prettyPrint=false") else {
                    continue
                }
                var request = URLRequest(url: endpoint)
                request.httpMethod = "POST"
                request.setValue("application/json", forHTTPHeaderField: "Content-Type")
                request.setValue(client.userAgent, forHTTPHeaderField: "User-Agent")
                request.setValue(client.clientId, forHTTPHeaderField: "X-YouTube-Client-Name")
                request.setValue(client.version, forHTTPHeaderField: "X-YouTube-Client-Version")
                if let visitorData = visitorData {
                    request.setValue(visitorData, forHTTPHeaderField: "X-Goog-Visitor-Id")
                }

                var clientPayload = client.makeContextDictionary()
                clientPayload["userAgent"] = client.userAgent
                if let visitorData = visitorData {
                    clientPayload["visitorData"] = visitorData
                }

                let body: [String: Any] = [
                    "videoId": videoId,
                    "context": ["client": clientPayload],
                    "contentCheckOk": true,
                    "racyCheckOk": true
                ]
                request.httpBody = try JSONSerialization.data(withJSONObject: body)

                let (data, _) = try await session.data(for: request)
                let json = try JSONSerialization.jsonObject(with: data) as? [String: Any]
                let streamingData = json?["streamingData"] as? [String: Any]
                let urls = await collectAudioCandidates(from: streamingData)

                if !urls.isEmpty {
                    cache[videoId] = CacheEntry(urls: urls, timestamp: Date())
                    return YouTubeExtractionResult(urls: urls, error: nil)
                }

                let playability = json?["playabilityStatus"] as? [String: Any]
                let status = (playability?["status"] as? String) ?? "UNKNOWN"
                let reason = (playability?["reason"] as? String) ?? ""
                errors.append(reason.isEmpty ? "\(client.name): \(status)" : "\(client.name): \(status) (\(reason))")
            } catch {
                errors.append("\(client.name): \(error.localizedDescription)")
            }
        }

        return YouTubeExtractionResult(
            urls: [],
            error: errors.isEmpty ? "Không tìm thấy luồng âm thanh khả dụng." : errors.joined(separator: "; ")
        )
    }

    private func fetchVisitorData(forceRefresh: Bool) async -> String? {
        if let existing = cachedVisitorData, !forceRefresh {
            return existing
        }
        guard let primary = Self.clients.first,
              let url = URL(string: "https://www.youtube.com/youtubei/v1/visitor_id?prettyPrint=false") else {
            return nil
        }

        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(primary.userAgent, forHTTPHeaderField: "User-Agent")

        let payload: [String: Any] = ["context": ["client": primary.makeContextDictionary()]]
        guard let body = try? JSONSerialization.data(withJSONObject: payload) else {
            return nil
        }
        request.httpBody = body

        do {
            let (data, _) = try await session.data(for: request)
            if let json = try JSONSerialization.jsonObject(with: data) as? [String: Any],
               let context = json["responseContext"] as? [String: Any],
               let visitorData = context["visitorData"] as? String,
               !visitorData.isEmpty {
                cachedVisitorData = visitorData
                return visitorData
            }
        } catch {
            return nil
        }
        return nil
    }

    private func resolveAudioOnlyHLSURL(from masterURLString: String) async -> URL? {
        guard let url = URL(string: masterURLString) else { return nil }
        var request = URLRequest(url: url)
        request.httpMethod = "GET"
        request.setValue(
            "AppleCoreMedia/1.0.0.22B83 (iPhone; U; CPU OS 18_1 like Mac OS X; vi_vn)",
            forHTTPHeaderField: "User-Agent"
        )

        do {
            let (data, _) = try await session.data(for: request)
            guard let text = String(data: data, encoding: .utf8),
                  text.contains("#EXTM3U") else {
                return nil
            }

            if let match234 = Self.firstCapture(
                pattern: #"#EXT-X-MEDIA:URI="([^"]+)",TYPE=AUDIO,GROUP-ID="234""#,
                in: text
            ), let resolved = URL(string: match234) {
                return resolved
            }

            if let matchAny = Self.firstCapture(
                pattern: #"#EXT-X-MEDIA:URI="([^"]+)",TYPE=AUDIO"#,
                in: text
            ), let resolved = URL(string: matchAny) {
                return resolved
            }
        } catch {
            return nil
        }
        return nil
    }

    private func collectAudioCandidates(from streamingData: [String: Any]?) async -> [URL] {
        guard let streamingData = streamingData else { return [] }
        var candidates: [URL] = []

        func add(_ urlString: String?) {
            guard let urlString = urlString,
                  !urlString.isEmpty,
                  let url = URL(string: urlString),
                  !candidates.contains(url) else { return }
            candidates.append(url)
        }

        // 1. Pure audio-only Apple HLS (.m3u8)
        if let masterHls = streamingData["hlsManifestUrl"] as? String {
            if let audioOnly = await resolveAudioOnlyHLSURL(from: masterHls) {
                candidates.append(audioOnly)
            }
            // 2. Master HLS fallback
            add(masterHls)
        }

        let adaptive = (streamingData["adaptiveFormats"] as? [[String: Any]]) ?? []
        let progressive = (streamingData["formats"] as? [[String: Any]]) ?? []
        let audioFormats = adaptive.filter { format in
            guard let mime = format["mimeType"] as? String,
                  let url = format["url"] as? String else { return false }
            return mime.hasPrefix("audio/") && !url.isEmpty
        }

        // 3. Direct audio/mp4 (itag 140)
        if let a140 = audioFormats.first(where: { ($0["itag"] as? Int) == 140 }) {
            add(a140["url"] as? String)
        }

        // 4. Other audio/mp4
        if let otherMp4 = audioFormats.first(where: {
            ($0["itag"] as? Int) != 140 && (($0["mimeType"] as? String)?.contains("audio/mp4") == true)
        }) {
            add(otherMp4["url"] as? String)
        }

        // 5. Progressive mp4 fallback (itag 18)
        if let prog18 = progressive.first(where: { ($0["itag"] as? Int) == 18 }) {
            add(prog18["url"] as? String)
        }

        // 6. Any remaining audio format
        add(audioFormats.first?["url"] as? String)

        return candidates
    }

    private static func firstCapture(pattern: String, in text: String) -> String? {
        guard let regex = try? NSRegularExpression(pattern: pattern) else { return nil }
        let nsRange = NSRange(text.startIndex..<text.endIndex, in: text)
        guard let match = regex.firstMatch(in: text, range: nsRange),
              match.numberOfRanges > 1,
              let captureRange = Range(match.range(at: 1), in: text) else {
            return nil
        }
        return String(text[captureRange])
    }
}
