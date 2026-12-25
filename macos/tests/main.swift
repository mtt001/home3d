import Foundation
import IOKit.ps

func expect(_ value: Bool, _ label: String) {
    if !value { fatalError(label) }
    print("PASS \(label)")
}
let own: Int32 = 42
func assertion(_ pid: Int32, _ name: String, _ type: String = "PreventUserIdleDisplaySleep", _ level: Int = 1) -> DisplayAssertion {
    DisplayAssertion(pid: pid, process: name, type: type, level: level)
}
var policy = AmbientPolicy()
let chrome = assertion(7, "Google Chrome")
expect(policy.observe([chrome], ownPID: own, now: 100), "Chrome blocks")
expect(!policy.allow(manual:false, idle:500, now:100, blocked:true), "automatic denied")
expect(policy.observe([chrome], ownPID: own, now:110), "ongoing playback extends cooldown")
let paused = policy.observe([], ownPID:own, now:111)
expect(!policy.allow(manual:false, idle:500, now:290, blocked:paused), "paused before 180 seconds")
expect(policy.allow(manual:false, idle:500, now:291, blocked:paused), "paused after 180 seconds")
expect(!policy.observe([assertion(8,"caffeinate")], ownPID:own, now:300), "caffeinate ignored")
expect(!policy.observe([assertion(own,"Home3D")], ownPID:own, now:300), "own ignored")
expect(!policy.observe([assertion(9,"powerd","PreventUserIdleSystemSleep")], ownPID:own, now:300), "system sleep ignored")
expect(!policy.observe([assertion(9,"Safari","NoDisplaySleepAssertion",0)], ownPID:own, now:300), "inactive ignored")
expect(policy.observe([assertion(9,"Safari","NoDisplaySleepAssertion")], ownPID:own, now:301), "display assertion blocks")
expect(policy.allow(manual:true, idle:0, now:301, blocked:true), "manual bypass")
expect(!policy.observe(nil, ownPID:own, now:302), "read failure permissive")
var fresh = AmbientPolicy()
expect(!fresh.observe(nil, ownPID:own, now:500) && fresh.allow(manual:false,idle:180,now:500,blocked:false), "failed read uses idle")

// Compare the original idle gate with the new gate on the same input.
for idle in [0.0, 179.0, 180.0, 500.0] {
    var baselinePolicy = AmbientPolicy()
    let blocked = baselinePolicy.observe([], ownPID:own, now:1000)
    expect(baselinePolicy.allow(manual:false,idle:idle,now:1000,blocked:blocked) == (idle >= 180),
           "baseline idle \(idle)")
}
// A video starting between the request and the WebKit callback cancels entry.
var pendingPolicy = AmbientPolicy()
let initial = pendingPolicy.observe([], ownPID:own, now:1000)
expect(pendingPolicy.allow(manual:false,idle:500,now:1000,blocked:initial), "pending initially eligible")
let callback = pendingPolicy.observe([chrome], ownPID:own, now:1001)
expect(!pendingPolicy.allow(manual:false,idle:500,now:1001,blocked:callback), "pending recheck denies playback")
let clear = pendingPolicy.observe([], ownPID:own, now:1002)
expect(!pendingPolicy.allow(manual:false,idle:500,now:1181,blocked:clear), "full 180 after first clear")
expect(pendingPolicy.allow(manual:false,idle:500,now:1182,blocked:clear), "rearmed at 180")
var comparison = AmbientPolicy()
let playing = comparison.observe([chrome], ownPID:own, now:2000)
expect(500.0 >= 180 && !comparison.allow(manual:false,idle:500,now:2000,blocked:playing),
       "baseline starts during playback; new gate prevents it")
