import XCTest
@testable import Cisum

final class FirestoreValueCodecTests: XCTestCase {
    func testTrackRoundTripPreservesFields() {
        let original = Track(
            id: "sp-track-1",
            title: "Chạy Ngay Đi",
            artist: "Sơn Tùng M-TP",
            duration: 248,
            durationStr: "4:08",
            thumbnail: "https://i.ytimg.com/vi/xypzmu5mMPY/hq720.jpg",
            url: "https://www.youtube.com/watch?v=xypzmu5mMPY",
            youtubeId: "xypzmu5mMPY",
            isSpotify: true,
            spotifyUri: "spotify:track:123",
            query: "Chạy Ngay Đi Sơn Tùng M-TP"
        )

        let encoded = FirestoreValueCodec.encodeTrack(original)
        let decoded = FirestoreValueCodec.decodeTrack(from: encoded)
        XCTAssertEqual(decoded, original)
    }

    func testPlaylistRoundTripPreservesFieldsAndArrayOrder() {
        let original = Playlist(
            id: "pl-123",
            name: "Đêm khuya",
            description: "Nhạc chill nhẹ nhàng",
            coverUrl: "https://example.com/cover.jpg",
            trackIds: ["t3", "t1", "t2"],
            isSystem: false,
            createdAt: 1_700_000_000_000
        )

        let encoded = FirestoreValueCodec.encodePlaylist(original)
        let decoded = FirestoreValueCodec.decodePlaylist(from: encoded)
        XCTAssertEqual(decoded, original)
    }
}
