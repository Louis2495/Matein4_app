import Foundation

@main
struct ClockChecks {
    static func main() {
        var clock = ChessClock()
        clock.configure(seconds: [60, 90], increment: [2, 5], delay: [1, 3])

        // The first press starts the other clock without awarding an increment.
        clock.press(.white, at: 0)
        precondition(clock.running && clock.side == .black && clock.remaining == [60_000, 90_000])
        clock.pause(at: 1_000)
        precondition(clock.remaining == [60_000, 90_000])
        clock.press(.white, at: 4_000)
        precondition(!clock.running)
        clock.press(.black, at: 5_000)
        clock.press(.black, at: 9_000)
        precondition(clock.remaining == [60_000, 93_000] && clock.side == .white)

        clock.press(.white, at: 11_000)
        precondition(clock.remaining == [61_000, 93_000] && clock.side == .black)

        // A long gap simulates suspension. The active side flags before a late press.
        clock.press(.black, at: 120_000)
        precondition(clock.flagged == .black && clock.remaining[1] == 0 && !clock.running)
        clock.press(.white, at: 121_000)
        precondition(!clock.running)

        clock.reset()
        precondition(!clock.hasStarted && clock.flagged == nil)
        clock.press(.black, at: 130_000)
        precondition(clock.side == .white && clock.remaining == [60_000, 90_000])
        print("Clock checks passed")
    }
}
