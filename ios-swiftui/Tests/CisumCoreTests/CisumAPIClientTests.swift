import XCTest
@testable import Cisum

final class CisumAPIClientTests: XCTestCase {
    override func tearDown() {
        MockURLProtocol.requestHandler = nil
        super.tearDown()
    }

    func testSearchDecodesTracks() async throws {
        let session = MockURLProtocol.makeSession()
        let client = CisumAPIClient(session: session)

        MockURLProtocol.requestHandler = { request in
            XCTAssertTrue(request.url?.absoluteString.contains("/api/search") == true)
            XCTAssertTrue(request.url?.absoluteString.contains("q=Lofi") == true)
            let json = """
            {
              "results": [
                {
                  "id": "abc123",
                  "title": "Lofi Night",
                  "artist": "Chill Studio",
                  "duration": 185,
                  "durationStr": "3:05",
                  "thumbnail": "https://i.ytimg.com/vi/abc123/hqdefault.jpg"
                }
              ]
            }
            """
            let response = HTTPURLResponse(url: request.url!, statusCode: 200, httpVersion: nil, headerFields: nil)!
            return (response, Data(json.utf8))
        }

        let results = try await client.search(query: "Lofi")
        XCTAssertEqual(results.count, 1)
        XCTAssertEqual(results[0].id, "abc123")
        XCTAssertEqual(results[0].duration, 185)
    }

    func testSpotifyImportDecodesPreviewAndPassesCredentials() async throws {
        let session = MockURLProtocol.makeSession()
        let client = CisumAPIClient(session: session)

        MockURLProtocol.requestHandler = { request in
            let urlStr = request.url?.absoluteString ?? ""
            XCTAssertTrue(urlStr.contains("/api/spotify-import"))
            XCTAssertTrue(urlStr.contains("clientId=cid"))
            XCTAssertTrue(urlStr.contains("clientSecret=csec"))
            let json = """
            {
              "id": "spotify-pl1",
              "name": "My Playlist",
              "description": "From Spotify",
              "coverUrl": "https://example.com/cover.jpg",
              "total": 1,
              "isFullList": true,
              "tracks": [
                {
                  "id": "sp-1",
                  "title": "Song 1",
                  "artist": "Artist 1",
                  "duration": 200,
                  "durationStr": "3:20",
                  "thumbnail": "https://example.com/cover.jpg",
                  "isSpotify": true,
                  "query": "Song 1 Artist 1"
                }
              ]
            }
            """
            let response = HTTPURLResponse(url: request.url!, statusCode: 200, httpVersion: nil, headerFields: nil)!
            return (response, Data(json.utf8))
        }

        let preview = try await client.importSpotify(
            url: "https://open.spotify.com/playlist/pl1",
            clientId: "cid",
            clientSecret: "csec"
        )
        XCTAssertEqual(preview.name, "My Playlist")
        XCTAssertEqual(preview.isFullList, true)
        XCTAssertEqual(preview.tracks.first?.needsYouTubeMatch, true)
    }
}
