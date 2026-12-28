import XCTest
@testable import Cisum

final class PlaybackQueueEngineTests: XCTestCase {
    private func makeTracks(_ count: Int) -> [Track] {
        (0..<count).map { i in
            Track(id: "t-\(i)", title: "Track \(i)", artist: "Artist", duration: 180, durationStr: "3:00")
        }
    }

    func testShuffleDeckVisitsEveryOtherTrackWithoutRepeats() {
        let deck = PlaybackQueueEngine.buildShuffleDeck(count: 10, excludeIndex: 3)
        XCTAssertEqual(deck.count, 9)
        XCTAssertFalse(deck.contains(3))
        XCTAssertEqual(Set(deck).count, 9)
    }

    func testShuffleWrapAvoidsImmediateRepeatWhenPossible() {
        for _ in 0..<20 {
            let deck = PlaybackQueueEngine.buildShuffleDeck(count: 5, excludeIndex: -1, avoidFirstIndex: 2)
            XCTAssertNotEqual(deck.first, 2)
        }
    }

    func testPreviousSeeksToZeroAfterThreeSeconds() {
        var engine = PlaybackQueueEngine()
        engine.setQueue(makeTracks(3), currentIndex: 1)
        XCTAssertEqual(engine.previousAction(currentTime: 3.5), .seekToZero)
        XCTAssertEqual(engine.previousAction(currentTime: 2.0), .playIndex(0))
    }

    func testShuffleHistoryRestoresPreviousTrack() {
        var engine = PlaybackQueueEngine()
        let tracks = makeTracks(4)
        engine.setQueue(tracks, currentIndex: 0)
        engine.setShuffle(true)

        guard let next1 = engine.nextIndex(isManualSkip: true) else {
            return XCTFail("Expected first shuffled next index")
        }
        guard let next2 = engine.nextIndex(isManualSkip: true) else {
            return XCTFail("Expected second shuffled next index")
        }
        XCTAssertNotEqual(next1, next2)
        XCTAssertEqual(engine.previousAction(currentTime: 0), .playIndex(next1))
        XCTAssertEqual(engine.nextIndex(isManualSkip: true), next2)
    }

    func testRepeatModesBehavior() {
        var engine = PlaybackQueueEngine()
        engine.setQueue(makeTracks(2), currentIndex: 1)
        XCTAssertNil(engine.nextIndex(isManualSkip: false))

        XCTAssertEqual(engine.cycleRepeat(), .all)
        XCTAssertEqual(engine.nextIndex(isManualSkip: false), 0)

        XCTAssertEqual(engine.cycleRepeat(), .one)
        XCTAssertEqual(engine.nextIndex(isManualSkip: false), 0)
        XCTAssertEqual(engine.nextIndex(isManualSkip: true), 1)
    }
}
