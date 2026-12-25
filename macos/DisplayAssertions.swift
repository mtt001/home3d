import Foundation
import Darwin
import IOKit.ps

// The SDK exposes these C functions without Swift imports.
@_silgen_name("IOPMCopyAssertionsByProcess")
private func copyAssertionsByProcess(_ result: UnsafeMutablePointer<Unmanaged<CFDictionary>?>) -> Int32
@_silgen_name("proc_name")
private func processName(_ pid: Int32, _ buffer: UnsafeMutablePointer<CChar>, _ size: UInt32) -> Int32

enum DisplayAssertions {
    static func read() -> [DisplayAssertion]? {
        var raw: Unmanaged<CFDictionary>?
        guard copyAssertionsByProcess(&raw) == kIOReturnSuccess,
              let dictionary = raw?.takeRetainedValue() as? [NSNumber: [[String: Any]]]
        else { return nil }
        return dictionary.flatMap { pid, entries -> [DisplayAssertion] in
            let relevant = entries.filter {
                ["PreventUserIdleDisplaySleep", "NoDisplaySleepAssertion"].contains($0["AssertType"] as? String ?? "")
                    && ($0["AssertLevel"] as? NSNumber)?.intValue != 0
            }
            guard !relevant.isEmpty else { return [] }
            var buffer = [CChar](repeating: 0, count: 1024)
            let count = processName(pid.int32Value, &buffer, UInt32(buffer.count))
            let name = count > 0 ? String(cString: buffer) : ""
            return relevant.compactMap { entry in
                guard let type = entry["AssertType"] as? String,
                      let level = entry["AssertLevel"] as? NSNumber else { return nil }
                return DisplayAssertion(pid: pid.int32Value, process: name, type: type, level: level.intValue)
            }
        }
    }
}
