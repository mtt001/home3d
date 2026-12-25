import Foundation

struct DisplayAssertion {
    let pid: Int32
    let process: String
    let type: String
    let level: Int
}

// A missing read is deliberately permissive. Keep any cooldown already earned.
struct AmbientPolicy {
    var resumeAt = 0.0
    private var wasBlocked = false

    static func blocks(_ assertion: DisplayAssertion, ownPID: Int32) -> Bool {
        guard assertion.pid != ownPID, assertion.level != 0,
              ["PreventUserIdleDisplaySleep", "NoDisplaySleepAssertion"].contains(assertion.type)
        else { return false }
        let name = assertion.process.lowercased()
        return !["caffeinate", "amphetamine", "amphetamine helper", "keepingyouawake",
                 "keepingyouawake helper", "theine", "keepingyouawakehelper"].contains(name)
    }

    mutating func observe(_ assertions: [DisplayAssertion]?, ownPID: Int32, now: Double) -> Bool {
        let blocked = assertions?.contains { Self.blocks($0, ownPID: ownPID) } ?? false
        if blocked {
            resumeAt = now + 180
            wasBlocked = true
        } else if wasBlocked {
            // The first clear sample is the earliest known end of playback.
            resumeAt = now + 180
            wasBlocked = false
        }
        return blocked
    }

    func allow(manual: Bool, idle: Double, now: Double, blocked: Bool) -> Bool {
        manual || (!blocked && idle >= 180 && now >= resumeAt)
    }
}
