import AppKit
import WebKit

private let siteURL = URL(string: "https://mtt001.github.io/home3d/?device=ipad13")!

@main
final class Home3DApp: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate {
    // Owner 2026-12-14: the Mac app must show exactly the iPad Pro 13" landscape page.
    // The web view always lays out at 1376x1032 CSS px; pageZoom scales it to the window.
    private static let ipadViewport = NSSize(width: 1376, height: 1032)
    private var window: NSWindow!
    private var webView: WKWebView!
    private var ambient: Ambient?
    private var errorPanel: NSVisualEffectView!
    private static var sharedDelegate: Home3DApp?

    // No main nib: create and retain the delegate ourselves, otherwise NSApplicationMain
    // starts an app with no delegate and therefore no window (Dock icon only).
    static func main() {
        let app = NSApplication.shared
        let delegate = Home3DApp()
        sharedDelegate = delegate
        app.delegate = delegate
        app.run()
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.setActivationPolicy(.regular)
        buildMenu()
        let configuration = WKWebViewConfiguration()
        webView = WKWebView(frame: .zero, configuration: configuration)
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsMagnification = false
        webView.customUserAgent = nil
        webView.evaluateJavaScript("navigator.userAgent") { [weak self] result, _ in
            if let ua = result as? String, !ua.contains("Home3DMac") { self?.webView.customUserAgent = ua + " Home3DMac" }
        }
        webView.translatesAutoresizingMaskIntoConstraints = false

        let root = NSView()
        root.addSubview(webView)
        NSLayoutConstraint.activate([
            webView.leadingAnchor.constraint(equalTo: root.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: root.trailingAnchor),
            webView.topAnchor.constraint(equalTo: root.topAnchor),
            webView.bottomAnchor.constraint(equalTo: root.bottomAnchor)
        ])
        errorPanel = makeErrorPanel()
        root.addSubview(errorPanel)
        NSLayoutConstraint.activate([
            errorPanel.centerXAnchor.constraint(equalTo: root.centerXAnchor),
            errorPanel.centerYAnchor.constraint(equalTo: root.centerYAnchor),
            errorPanel.widthAnchor.constraint(lessThanOrEqualTo: root.widthAnchor, constant: -40)
        ])
        let vp = Home3DApp.ipadViewport
        let visible = NSScreen.main?.visibleFrame.size ?? vp
        let fit = min(1.0, (visible.width - 40) / vp.width, (visible.height - 60) / vp.height)
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: (vp.width * fit).rounded(), height: (vp.height * fit).rounded()),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable],
                          backing: .buffered, defer: false)
        window.title = "3D Home - 內湖-金湖路4C"
        window.contentAspectRatio = vp
        window.contentMinSize = NSSize(width: vp.width * 0.4, height: vp.height * 0.4)
        window.delegate = self
        window.center()
        window.contentView = root
        let background = CommandLine.arguments.contains("--background")
        if background { window.orderBack(nil) }
        else { window.makeKeyAndOrderFront(nil) }
        applyIPadZoom()
        loadSite()
        ambient = Ambient(home: window, web: webView)
        if !background { NSApp.activate(ignoringOtherApps: true) }
    }

    func windowDidResize(_ notification: Notification) { applyIPadZoom() }

    private func applyIPadZoom() {
        guard let content = window?.contentView else { return }
        content.layoutSubtreeIfNeeded()
        let width = max(content.bounds.width, 1)
        webView.pageZoom = width / Home3DApp.ipadViewport.width
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        if !flag { window?.makeKeyAndOrderFront(nil) }
        return true
    }

    private func buildMenu() {
        let bar = NSMenu()
        let appMenuItem = NSMenuItem(); bar.addItem(appMenuItem)
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "關於 3D Home", action: #selector(showAbout), keyEquivalent: "")
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "結束 3D Home", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appMenuItem.submenu = appMenu
        let viewItem = NSMenuItem(); bar.addItem(viewItem)
        let viewMenu = NSMenu(title: "檢視")
        viewMenu.addItem(withTitle: "重新整理", action: #selector(reloadPage), keyEquivalent: "r")
        viewMenu.addItem(withTitle: "重新載入（略過快取）", action: #selector(reloadIgnoringCache), keyEquivalent: "")
        viewMenu.addItem(.separator())
        viewMenu.addItem(withTitle: "放大", action: #selector(zoomIn), keyEquivalent: "+")
        viewMenu.addItem(withTitle: "縮小", action: #selector(zoomOut), keyEquivalent: "-")
        viewMenu.addItem(withTitle: "實際大小", action: #selector(resetZoom), keyEquivalent: "0")
        viewItem.submenu = viewMenu
        let siteItem = NSMenuItem(); bar.addItem(siteItem)
        let siteMenu = NSMenu(title: "網站")
        siteMenu.addItem(withTitle: "在瀏覽器開啟正式站", action: #selector(openSiteExternally), keyEquivalent: "")
        siteItem.submenu = siteMenu
        NSApp.mainMenu = bar
    }

    private func makeErrorPanel() -> NSVisualEffectView {
        let panel = NSVisualEffectView()
        panel.material = .hudWindow
        panel.blendingMode = .withinWindow
        panel.state = .active
        panel.wantsLayer = true
        panel.layer?.cornerRadius = 12
        panel.translatesAutoresizingMaskIntoConstraints = false
        let title = NSTextField(labelWithString: "無法載入 3D Home")
        title.font = .boldSystemFont(ofSize: 18)
        let detail = NSTextField(wrappingLabelWithString: "請檢查網路連線後重試。")
        detail.alignment = .center
        let retry = NSButton(title: "重新嘗試", target: self, action: #selector(reloadPage))
        retry.bezelStyle = .rounded
        let stack = NSStackView(views: [title, detail, retry])
        stack.orientation = .vertical
        stack.spacing = 12
        stack.translatesAutoresizingMaskIntoConstraints = false
        panel.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.leadingAnchor.constraint(equalTo: panel.leadingAnchor, constant: 24),
            stack.trailingAnchor.constraint(equalTo: panel.trailingAnchor, constant: -24),
            stack.topAnchor.constraint(equalTo: panel.topAnchor, constant: 20),
            stack.bottomAnchor.constraint(equalTo: panel.bottomAnchor, constant: -20)
        ])
        panel.isHidden = true
        return panel
    }

    private func loadSite() { errorPanel.isHidden = true; webView.load(URLRequest(url: siteURL)) }
    @objc private func reloadPage() { loadSite() }
    @objc private func reloadIgnoringCache() { errorPanel.isHidden = true; webView.reloadFromOrigin() }
    @objc private func zoomIn() { webView.magnification = min(webView.magnification + 0.1, 3.0) }
    @objc private func zoomOut() { webView.magnification = max(webView.magnification - 0.1, 0.5) }
    @objc private func resetZoom() { webView.magnification = 1.0 }
    @objc private func openSiteExternally() { NSWorkspace.shared.open(siteURL) }
    @objc private func showAbout() {
        NSApp.orderFrontStandardAboutPanel(options: [.applicationName: "3D Home - 內湖-金湖路4C"])
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { errorPanel.isHidden = true }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { errorPanel.isHidden = false }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { errorPanel.isHidden = false }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = navigationAction.request.url else { decisionHandler(.cancel); return }
        let isSameSite = url.host == siteURL.host
        if navigationAction.navigationType == .linkActivated && !isSameSite {
            NSWorkspace.shared.open(url)
            decisionHandler(.cancel)
        } else if ["http", "https"].contains(url.scheme?.lowercased() ?? "") {
            decisionHandler(.allow)
        } else {
            decisionHandler(.cancel)
        }
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = navigationAction.request.url { NSWorkspace.shared.open(url) }
        return nil
    }
}
