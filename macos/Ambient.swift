import AppKit
import WebKit
import IOKit.ps

// Non-activating: the user's document and its key window keep focus.
@MainActor final class Ambient: NSObject {
    private unowned let home: NSWindow
    private unowned let web: WKWebView
    private var overlay: NSPanel?
    private var timer: Timer?
    // Optional local installation check. Only timings and window metrics are logged.
    private func verify(_ line:String){
        guard CommandLine.arguments.contains("--ambient-verify") else {return}
        let file=FileManager.default.temporaryDirectory.appendingPathComponent("Home3D-ambient-\(ProcessInfo.processInfo.processIdentifier).txt")
        let entry="\(Date().timeIntervalSince1970) \(line)\n"
        let data=Data(entry.utf8)
        if let handle=try? FileHandle(forWritingTo:file){
            defer {try? handle.close()}
            _ = try? handle.seekToEnd()
            try? handle.write(contentsOf:data)
        } else {try? data.write(to:file,options:.withoutOverwriting)}
    }
    private var policy = AmbientPolicy()
    private var automatic = false
    private var pending = false
    private var generation = 0
    private var nextCheck = 0.0
    private var rearmAt = 0.0
    private var anchor = NSPoint.zero
    private var started = 0.0
    private var asleep = false
    private var locked = false
    private var now: Double { ProcessInfo.processInfo.systemUptime }
    private let defaults = UserDefaults.standard
    private let key = "ambientEnabled"
    private let clockKey = "ambientClock"
    // kCGAnyInputEventType also counts background system events on this Mac.
    // Query ages only; never subscribe to keystrokes or record their contents.
    private let inputs: [CGEventType] = [.keyDown,.keyUp,.flagsChanged,.mouseMoved,
        .leftMouseDown,.leftMouseUp,.leftMouseDragged,.rightMouseDown,.rightMouseUp,
        .rightMouseDragged,.otherMouseDown,.otherMouseUp,.otherMouseDragged,
        .scrollWheel,.tabletPointer,.tabletProximity]
    private var idle: Double {
        inputs.reduce(Double.infinity) {
            min($0, CGEventSource.secondsSinceLastEventType(.combinedSessionState, eventType:$1))
        }
    }
    private var power: Bool {
        guard let info = IOPSCopyPowerSourcesInfo()?.takeRetainedValue() else { return false }
        return IOPSGetProvidingPowerSourceType(info).takeUnretainedValue() as String == "AC Power"
    }
    private var safe: Bool {
        guard !locked, !asleep, let session = CGSessionCopyCurrentDictionary() as? [String:Any],
              session["kCGSSessionOnConsoleKey"] as? Bool == true,
              session["CGSSessionScreenIsLocked"] as? Bool != true else { return false }
        return power && NSApp.modalWindow == nil && home.attachedSheet == nil
    }
    init(home: NSWindow, web: WKWebView) {
        self.home=home; self.web=web
        super.init()
        defaults.register(defaults:[key:true,clockKey:false])
        let menu=NSMenu(title:"生活展示")
        let top=NSMenuItem()
        top.submenu=menu
        NSApp.mainMenu?.addItem(top)
        for (label,pref) in [("接電閒置 3 分鐘後展示",key),("顯示時鐘",clockKey)] {
            let item=menu.addItem(withTitle:label,action:#selector(toggle(_:)),keyEquivalent:"")
            item.target=self; item.representedObject=pref
            item.state=defaults.bool(forKey:pref) ? .on : .off
        }
        menu.addItem(.separator())
        menu.addItem(withTitle:"立即預覽",action:#selector(preview),keyEquivalent:"").target=self
        let nc=NSWorkspace.shared.notificationCenter
        for name in [NSWorkspace.screensDidSleepNotification, NSWorkspace.sessionDidResignActiveNotification, NSWorkspace.willSleepNotification] {
            nc.addObserver(self,selector:#selector(sleeping),name:name,object:nil)
        }
        for name in [NSWorkspace.screensDidWakeNotification, NSWorkspace.sessionDidBecomeActiveNotification, NSWorkspace.didWakeNotification] {
            nc.addObserver(self,selector:#selector(waking),name:name,object:nil)
        }
        let dist=DistributedNotificationCenter.default()
        dist.addObserver(self,selector:#selector(lock),name:NSNotification.Name("com.apple.screenIsLocked"),object:nil)
        dist.addObserver(self,selector:#selector(unlock),name:NSNotification.Name("com.apple.screenIsUnlocked"),object:nil)
        NotificationCenter.default.addObserver(self,selector:#selector(stop),name:NSApplication.didChangeScreenParametersNotification,object:nil)
        verify("ready home=\(home.windowNumber) powered=\(power) safe=\(safe)")
        schedule(1)
    }
    @objc private func sleeping(){ asleep=true; stop() }
    @objc private func waking(){ asleep=false; stop() }
    @objc private func lock(){ locked=true; stop() }
    @objc private func unlock(){ locked=false; stop() }
    @objc private func toggle(_ item:NSMenuItem){
        guard let name=item.representedObject as? String else { return }
        let on = !defaults.bool(forKey:name)
        defaults.set(on,forKey:name); item.state=on ? .on : .off
        stop()
    }
    @objc private func preview(){ start(manual:true) }
    private func schedule(_ seconds:Double){
        timer?.invalidate()
        let t=Timer(timeInterval:seconds,target:self,selector:#selector(check),userInfo:nil,repeats:true)
        RunLoop.main.add(t,forMode:.common);timer=t
    }
    private func displayBlocked() -> Bool {
        policy.observe(DisplayAssertions.read(), ownPID: ProcessInfo.processInfo.processIdentifier, now: now)
    }
    @objc private func check(){
        // While visible the timer also checks pointer movement at 20 Hz.
        // Query power assertions only once per second.
        if overlay != nil {
            if NSEvent.mouseLocation != anchor || idle + 0.01 < now-started { stop(); return }
            if now>=nextCheck {
                nextCheck=now+1
                let blocked = displayBlocked()
                if !safe || (automatic && blocked) { stop() }
            }
        } else {
            let blocked = displayBlocked()
            if !pending && defaults.bool(forKey:key) && now>=max(nextCheck,rearmAt)
                && policy.allow(manual:false, idle:idle, now:now, blocked:blocked) {
                start(manual:false)
            }
        }
    }
    private func start(manual:Bool){
        guard overlay==nil, !pending, safe, let url=web.url,
              url.scheme=="https",url.host=="mtt001.github.io",["/home3d","/home3d/","/home3d/index.html"].contains(url.path) else { return }
        let blocked = displayBlocked()
        guard policy.allow(manual:manual, idle:idle, now:now, blocked:blocked) else { return }
        verify("trigger manual=\(manual) idle=\(idle) background=\(!NSApp.isActive)")
        pending=true
        let token=generation
        web.evaluateJavaScript("!!(document.documentElement.dataset.home3dDrawn && document.querySelector('#view3d')?.clientWidth && !document.querySelector('dialog[open]'))") { [weak self] value,_ in
            guard let self=self, self.generation==token else { return }
            self.pending=false; self.nextCheck=self.now+10
            // Playback can begin during the asynchronous WebKit check.
            let blocked = self.displayBlocked()
            guard value as? Bool==true, self.safe,
                  self.policy.allow(manual:manual, idle:self.idle, now:self.now, blocked:blocked),
                  manual || (self.defaults.bool(forKey:self.key) && self.now>=self.rearmAt),
                  let screen=NSScreen.screens.first(where: { $0.frame.contains(NSEvent.mouseLocation) }) ?? NSScreen.main,let root=self.home.contentView else {return}
            let panel=NSPanel(contentRect:screen.frame,styleMask:[.borderless,.nonactivatingPanel],backing:.buffered,defer:false)
            panel.isReleasedWhenClosed=false; panel.hidesOnDeactivate=false
            panel.level=NSWindow.Level(rawValue:NSWindow.Level.statusBar.rawValue+1)
            panel.collectionBehavior=[.canJoinAllSpaces,.fullScreenAuxiliary,.stationary,.ignoresCycle]
            panel.backgroundColor = .black
            panel.hasShadow=false
            panel.setFrame(screen.frame,display:false)
            self.automatic = !manual
            self.overlay=panel
            self.home.contentView=nil
            panel.contentView=root
            root.frame=NSRect(origin:.zero,size:screen.frame.size)
            self.web.pageZoom=1
            self.web.setAllMediaPlaybackSuspended(true,completionHandler:nil)
            self.web.evaluateJavaScript(Self.enter.replacingOccurrences(of:"CLOCK_ENABLED",with:self.defaults.bool(forKey:self.clockKey) ? "true":"false"), completionHandler:nil)
            self.anchor=NSEvent.mouseLocation;self.started=self.now;self.nextCheck=self.now+1
            panel.orderFrontRegardless()
            self.verify("panel=\(panel.windowNumber) screen=\(screen.frame) bounds=\(panel.frame) visible=\(panel.isVisible) idle=\(self.idle)")
            if CommandLine.arguments.contains("--ambient-verify"){
                DispatchQueue.main.asyncAfter(deadline:.now()+1) { [weak self] in
                    guard let self=self, self.overlay != nil else {return}
                    self.web.evaluateJavaScript("JSON.stringify([innerWidth,innerHeight,...['width','height','visibility'].map(k=>getComputedStyle(document.querySelector('#view3d'))[k]),document.hidden, !!window.endHomeAmbient,document.querySelector('#stage').dataset.fpvLife])") { value,_ in
                        self.verify("canvas=\(value as? String ?? "-")")
                    }
                }
            }
            self.schedule(0.05)
        }
    }
    @objc func stop(){
        // Pointer warps do not reset Quartz event ages. A dismissal must
        // always buy a complete idle period, including on wake/unlock.
        generation+=1;pending=false;rearmAt=now+180
        guard let panel=overlay,let root=panel.contentView else {return}
        verify("dismiss moved=\(NSEvent.mouseLocation != anchor) idle=\(idle)")
        panel.orderOut(nil)
        panel.contentView=nil
        home.contentView=root
        root.frame=NSRect(origin:.zero,size:home.contentRect(forFrameRect:home.frame).size)
        web.pageZoom=max(1,root.bounds.width)/1376
        web.evaluateJavaScript("window.endHomeAmbient?.()",completionHandler:nil)
        web.setAllMediaPlaybackSuspended(false,completionHandler:nil)
        overlay=nil
        verify("restored home=\(home.windowNumber) bounds=\(home.frame) background=\(!NSApp.isActive)")
        schedule(1)
    }

    private static let enter = #"""
    (()=>{
      const style=document.createElement('style'), clock=document.createElement('time');
      style.textContent=`
        html, body {overflow:hidden!important;background:black!important}
        body * {visibility:hidden!important}
        html body #stage,html body #stage canvas#view3d {
          position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;
          border:0!important;border-radius:0!important;margin:0!important;max-height:none!important;
          padding:0!important;transform:none!important;z-index:2147483645!important;pointer-events:none!important}
        html body #stage canvas#view3d,html body time#ambientClock {visibility:visible!important}
        #ambientClock {position:fixed;right:4vw;bottom:5vh;z-index:2147483647;
          font:300 5vw system-ui;color:#fffd;text-shadow:0 2px 16px #0009}
      `;
      document.head.append(style);
      // Limit rendering to about 30 fps while the ambient scene is visible.
      const raf=window.requestAnimationFrame;
      let last=-Infinity, active=true;
      window.requestAnimationFrame=function(callback){
        return raf.call(window,function frame(t){
          if(active && last!==t && t-last<32) {raf.call(window,frame);return}
          last=t;callback(t);
        });
      };
      const resize=()=>window.dispatchEvent(new Event('resize'));
      const tick=()=>clock.textContent=new Date().toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});
      clock.id='ambientClock';
      if(CLOCK_ENABLED){document.body.append(clock);tick()}
      const seconds=setInterval(tick,10000);
      const selected=()=>document.querySelector('[data-camera][aria-pressed=true]')?.dataset.camera;
      const original=selected();
      const choose=id=>document.querySelector('[data-camera="'+id+'"]:not([aria-disabled=true])')?.click();
      let i=0;
      const cuts=setInterval(()=>{
        if(original && document.querySelector('#stage')?.dataset.fpvLife==='1' && !matchMedia('(prefers-reduced-motion: reduce)').matches)
          choose(['owner','maji','sara','auto'][i++%4]);
      },60000);
      window.endHomeAmbient=()=>{
        active=false;window.requestAnimationFrame=raf;
        clearInterval(cuts);clearInterval(seconds);
        if(i && original!==selected()) choose(original);
        style.remove();clock.remove();resize();delete window.endHomeAmbient;
      };
      resize();
    })()
    """#
}
