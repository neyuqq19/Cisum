import XCTest
@testable import Cisum

final class YouTubeExtractorTests: XCTestCase {
    override func tearDown() {
        MockURLProtocol.requestHandler = nil
        super.tearDown()
    }

    func testPrioritizesAudioOnlyHLSGroup234AndCachesResults() async {
        var playerRequestCount = 0
        let session = MockURLProtocol.makeSession()
        let extractor = YouTubeExtractor(session: session)

        MockURLProtocol.requestHandler = { request in
            let urlStr = request.url?.absoluteString ?? ""
            let response = HTTPURLResponse(url: request.url!, statusCode: 200, httpVersion: nil, headerFields: nil)!

            if urlStr.contains("/visitor_id") {
                let json = #"{"responseContext":{"visitorData":"vd-123"}}"#
                return (response, Data(json.utf8))
            }
            if urlStr.contains("/player") {
                playerRequestCount += 1
                let json = """
                {
                  "streamingData": {
                    "hlsManifestUrl": "https://cdn.example.com/master.m3u8",
                    "adaptiveFormats": [
                      {"itag": 140, "mimeType": "audio/mp4", "url": "https://cdn.example.com/audio140.m4a"}
                    ]
                  }
                }
                """
                return (response, Data(json.utf8))
            }
            if urlStr == "https://cdn.example.com/master.m3u8" {
                let m3u8 = """
                #EXTM3U
                #EXT-X-MEDIA:URI="https://cdn.example.com/audio-low.m3u8",TYPE=AUDIO,GROUP-ID="233"
                #EXT-X-MEDIA:URI="https://cdn.example.com/audio-234.m3u8",TYPE=AUDIO,GROUP-ID="234"
                """
                return (response, Data(m3u8.utf8))
            }
            return (response, Data())
        }

        let first = await extractor.extractCandidates(videoId: "vid12345678")
        XCTAssertNil(first.error)
        XCTAssertEqual(first.urls.first?.absoluteString, "https://cdn.example.com/audio-234.m3u8")
        XCTAssertTrue(first.urls.contains(URL(string: "https://cdn.example.com/audio140.m4a")!))
        XCTAssertEqual(playerRequestCount, 1)

        // Second call hits 30-min cache without calling /player again
        let second = await extractor.extractCandidates(videoId: "vid12345678")
        XCTAssertEqual(second.urls, first.urls)
        XCTAssertEqual(playerRequestCount, 1)
    }

    func testFallsBackAcrossInnerTubeClients() async {
        var seenClients: [String] = []
        let session = MockURLProtocol.makeSession()
        let extractor = YouTubeExtractor(session: session)

        MockURLProtocol.requestHandler = { request in
            let urlStr = request.url?.absoluteString ?? ""
            let response = HTTPURLResponse(url: request.url!, statusCode: 200, httpVersion: nil, headerFields: nil)!

            if urlStr.contains("/visitor_id") {
                return (response, Data(#"{"responseContext":{"visitorData":"vd-fallback"}}"#.utf8))
            }
            if urlStr.contains("/player") {
                let clientId = request.value(forHTTPHeaderField: "X-YouTube-Client-Name") ?? ""
                seenClients.append(clientId)
                if clientId == "101" {
                    return (response, Data(#"{"playabilityStatus":{"status":"UNPLAYABLE","reason":"Denied"}}"#.utf8))
                }
                let json = """
                {
                  "streamingData": {
                    "adaptiveFormats": [
                      {"itag": 140, "mimeType": "audio/mp4; codecs=\\"mp4a.40.2\\"", "url": "https://cdn.example.com/ios140.m4a"}
                    ]
                  }
                }
                """
                return (response, Data(json.utf8))
            }
            return (response, Data())
        }

        let result = await extractor.extractCandidates(videoId: "fallbackVid1")
        XCTAssertEqual(seenClients, ["101", "5"])
        XCTAssertEqual(result.urls.first?.absoluteString, "https://cdn.example.com/ios140.m4a")
    }
}
