import Foundation

/// Times are milliseconds on a continuous clock so device sleep counts as elapsed play.
struct ChessClock {
    enum Side: Int { case white, black
        var opponent: Side { self == .white ? .black : .white }
    }

    private(set) var remaining = [300_000.0, 300_000.0]
    private var initial = [300_000.0, 300_000.0]
    private var increment = 0.0
    private var delay = 0.0
    private var usedDelay = 0.0
    private var startedAt: Double?
    private(set) var side = Side.white
    private(set) var flagged: Side?
    var running: Bool { startedAt != nil }

    mutating func configure(white: Double, black: Double, increment: Double, delay: Double, first: Side) {
        guard [white, black, increment, delay].allSatisfy({ $0.isFinite && $0 >= 0 }),
              white > 0, black > 0, white <= 86_400, black <= 86_400,
              increment <= 3_600, delay <= 3_600 else { return }
        initial = [white * 1_000, black * 1_000]
        self.increment = increment * 1_000
        self.delay = delay * 1_000
        reset(first: first)
    }

    mutating func reset(first: Side) {
        remaining = initial
        usedDelay = 0
        startedAt = nil
        flagged = nil
        side = first
    }

    mutating func start(at now: Double) {
        guard !running, flagged == nil else { return }
        startedAt = now
    }

    mutating func settle(at now: Double) {
        guard let startedAt else { return }
        let elapsed = max(0, now - startedAt)
        let free = min(elapsed, max(0, delay - usedDelay))
        usedDelay += free
        remaining[side.rawValue] = max(0, remaining[side.rawValue] - (elapsed - free))
        if remaining[side.rawValue] == 0 {
            flagged = side
            self.startedAt = nil
        } else {
            self.startedAt = now
        }
    }

    mutating func pause(at now: Double) {
        settle(at: now)
        startedAt = nil
    }

    mutating func press(_ pressed: Side, at now: Double) {
        settle(at: now)
        guard running, pressed == side else { return }
        remaining[side.rawValue] += increment
        usedDelay = 0
        side = side.opponent
    }
}
