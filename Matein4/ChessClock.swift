import Foundation

/// Times are milliseconds on a continuous clock so device sleep counts as elapsed play.
struct ChessClock {
    enum Side: Int { case white, black
        var opponent: Side { self == .white ? .black : .white }
    }

    private(set) var remaining = [300_000.0, 300_000.0]
    private var initial = [300_000.0, 300_000.0]
    private var increment = [0.0, 0.0]
    private var delay = [0.0, 0.0]
    private var usedDelay = 0.0
    private var startedAt: Double?
    private(set) var side = Side.white
    private(set) var flagged: Side?
    var running: Bool { startedAt != nil }

    private(set) var hasStarted = false

    mutating func configure(seconds: [Double], increment: [Double], delay: [Double]) {
        guard seconds.count == 2, increment.count == 2, delay.count == 2,
              seconds.allSatisfy({ $0.isFinite && $0 > 0 && $0 <= 86_400 }),
              (increment + delay).allSatisfy({ $0.isFinite && $0 >= 0 && $0 <= 3_600 }) else { return }
        initial = seconds.map { $0 * 1_000 }
        self.increment = increment.map { $0 * 1_000 }
        self.delay = delay.map { $0 * 1_000 }
        reset()
    }

    mutating func reset() {
        remaining = initial
        usedDelay = 0
        startedAt = nil
        flagged = nil
        side = .white
        hasStarted = false
    }

    mutating func settle(at now: Double) {
        guard let startedAt else { return }
        let elapsed = max(0, now - startedAt)
        let free = min(elapsed, max(0, delay[side.rawValue] - usedDelay))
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
        guard flagged == nil else { return }
        if !hasStarted {
            side = pressed.opponent
            hasStarted = true
            startedAt = now
            return
        }
        guard pressed == side else { return }
        if !running {
            startedAt = now
            return
        }
        remaining[side.rawValue] += increment[side.rawValue]
        usedDelay = 0
        side = side.opponent
    }
}
