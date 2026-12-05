import Foundation

@main
struct ClockChecks {
    static func main() {
        var clock = ChessClock()
        clock.configure(white: 60, black: 90, increment: 2, delay: 3, first: .black)
        clock.start(at: 0)
        clock.pause(at: 1_000)
        precondition(clock.remaining == [60_000, 90_000])
        clock.start(at: 5_000)
        clock.press(.white, at: 6_000)
        precondition(clock.side == .black)
        clock.press(.black, at: 9_000)
        precondition(clock.remaining == [60_000, 90_000] && clock.side == .white)

        // A long gap simulates suspension. The active side still flags before a late press.
        clock.press(.white, at: 80_000)
        precondition(clock.flagged == .white && clock.remaining[0] == 0 && !clock.running)
        clock.start(at: 81_000)
        precondition(!clock.running)

        clock.reset(first: .white)
        clock.start(at: 100_000)
        clock.press(.white, at: 101_000)
        precondition(clock.remaining == [62_000, 90_000] && clock.side == .black)
        clock.pause(at: 103_000)
        clock.start(at: 110_000)
        clock.settle(at: 112_000)
        precondition(clock.remaining == [62_000, 89_000])
        print("Clock checks passed")
    }
}
