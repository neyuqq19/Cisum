import Foundation

public enum PreviousAction: Equatable, Sendable {
    case seekToZero
    case playIndex(Int)
    case none
}

public struct PlaybackQueueEngine: Sendable {
    public private(set) var queue: [Track] = []
    public private(set) var currentIndex: Int = -1
    public private(set) var isShuffle: Bool = false
    public private(set) var repeatMode: RepeatMode = .off
    public private(set) var shuffleDeck: [Int] = []
    public private(set) var historyStack: [Int] = []

    public init() {}

    public var currentTrack: Track? {
        guard currentIndex >= 0, currentIndex < queue.count else { return nil }
        return queue[currentIndex]
    }

    public static func shuffleIndices(_ indices: [Int]) -> [Int] {
        var result = indices
        guard result.count > 1 else { return result }
        for i in stride(from: result.count - 1, through: 1, by: -1) {
            let j = Int.random(in: 0...i)
            result.swapAt(i, j)
        }
        return result
    }

    public static func buildShuffleDeck(
        count: Int,
        excludeIndex: Int = -1,
        avoidFirstIndex: Int = -1
    ) -> [Int] {
        guard count > 0 else { return [] }
        let candidates = (0..<count).filter { $0 != excludeIndex }
        guard candidates.count > 1 else { return candidates }

        var shuffled = shuffleIndices(candidates)
        if avoidFirstIndex != -1, shuffled.count > 1, shuffled[0] == avoidFirstIndex {
            let swapTarget = Int.random(in: 1..<shuffled.count)
            shuffled.swapAt(0, swapTarget)
        }
        return shuffled
    }

    public mutating func setQueue(
        _ newQueue: [Track],
        currentIndex newIndex: Int,
        keepShuffleDeck: Bool = false
    ) {
        self.queue = newQueue
        self.currentIndex = newIndex
        if !keepShuffleDeck {
            historyStack = []
            if isShuffle {
                shuffleDeck = Self.buildShuffleDeck(count: newQueue.count, excludeIndex: newIndex)
            } else {
                shuffleDeck = []
            }
        }
    }

    public mutating func updateTrack(at index: Int, track: Track) {
        guard index >= 0, index < queue.count else { return }
        queue[index] = track
    }

    public mutating func setShuffle(_ enabled: Bool) {
        isShuffle = enabled
        historyStack = []
        if enabled {
            shuffleDeck = Self.buildShuffleDeck(count: queue.count, excludeIndex: currentIndex)
        } else {
            shuffleDeck = []
        }
    }

    @discardableResult
    public mutating func toggleShuffle() -> Bool {
        setShuffle(!isShuffle)
        return isShuffle
    }

    @discardableResult
    public mutating func cycleRepeat() -> RepeatMode {
        repeatMode = repeatMode.next()
        return repeatMode
    }

    public mutating func nextIndex(isManualSkip: Bool) -> Int? {
        guard !queue.isEmpty else { return nil }

        if !isManualSkip && repeatMode == .one {
            return currentIndex >= 0 ? currentIndex : 0
        }

        if isShuffle {
            if queue.count <= 1 {
                return repeatMode == .all ? 0 : nil
            }

            if currentIndex >= 0 {
                historyStack.append(currentIndex)
            }

            if shuffleDeck.isEmpty {
                if repeatMode == .all {
                    shuffleDeck = Self.buildShuffleDeck(
                        count: queue.count,
                        excludeIndex: currentIndex,
                        avoidFirstIndex: currentIndex
                    )
                } else {
                    return nil
                }
            }

            guard !shuffleDeck.isEmpty else { return nil }
            let nextIdx = shuffleDeck.removeFirst()
            currentIndex = nextIdx
            return nextIdx
        } else {
            var nextIdx = currentIndex + 1
            if nextIdx >= queue.count {
                if repeatMode == .all {
                    nextIdx = 0
                } else {
                    return nil
                }
            }
            currentIndex = nextIdx
            return nextIdx
        }
    }

    public mutating func previousAction(currentTime: Double) -> PreviousAction {
        if currentTime > 3.0 {
            return .seekToZero
        }
        guard !queue.isEmpty else { return .none }

        let prevIdx: Int
        if isShuffle, let last = historyStack.popLast() {
            if currentIndex >= 0 {
                shuffleDeck.insert(currentIndex, at: 0)
            }
            prevIdx = last
        } else {
            let candidate = currentIndex - 1
            prevIdx = candidate < 0 ? (queue.count - 1) : candidate
        }
        currentIndex = prevIdx
        return .playIndex(prevIdx)
    }
}
