import UIKit
import UIKit.UIGestureRecognizerSubclass
import WebKit
import AVFoundation

/// Weak proxy preventing WKUserContentController from strongly retaining ViewController.
private final class WeakScriptMessageHandler: NSObject, WKScriptMessageHandler {
    weak var delegate: WKScriptMessageHandler?

    init(_ delegate: WKScriptMessageHandler) {
        self.delegate = delegate
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        delegate?.userContentController(userContentController, didReceive: message)
    }
}

/// Passive touch observer matching Android's dispatchTouchEvent shake-suppression window.
private final class TouchActivityRecognizer: UIGestureRecognizer, UIGestureRecognizerDelegate {
    private let onTouch: () -> Void

    init(onTouch: @escaping () -> Void) {
        self.onTouch = onTouch
        super.init(target: nil, action: nil)
        cancelsTouchesInView = false
        delaysTouchesBegan = false
        delaysTouchesEnded = false
        delegate = self
    }

    override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) {
        onTouch()
        state = .possible
    }

    override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent) {
        onTouch()
        state = .failed
    }

    override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent) {
        onTouch()
        state = .failed
    }

    func gestureRecognizer(
        _ gestureRecognizer: UIGestureRecognizer,
        shouldRecognizeSimultaneouslyWith otherGestureRecognizer: UIGestureRecognizer
    ) -> Bool {
        return true
    }
}

final class ViewController: UIViewController {

    static let sageBackgroundColor = UIColor(red: 207.0 / 255.0, green: 216.0 / 255.0, blue: 212.0 / 255.0, alpha: 1.0)
    private static let touchShakeSuppressMs: Double = 650.0
    private static let messageHandlerName = "glimpseBridge"

    private let haptics = HapticsManager()
    private let schemeHandler = LocalAssetSchemeHandler()
    private var shakeDetector: ShakeDetector?
    private var catPlayer: AVAudioPlayer?
    private var webView: WKWebView!
    private var webViewBottomConstraint: NSLayoutConstraint!

    private var pageReady = false
    private var keyboardVisible = false
    private var lastTouchUptimeMs: Double = 0

    override var preferredStatusBarStyle: UIStatusBarStyle {
        return .darkContent
    }

    override var prefersHomeIndicatorAutoHidden: Bool {
        return false
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = Self.sageBackgroundColor

        configureAudioSession()
        preloadCatMeow()
        haptics.prepareAll()

        let wv = makeWebView()
        webView = wv
        wv.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(wv)

        webViewBottomConstraint = wv.bottomAnchor.constraint(equalTo: view.bottomAnchor)
        NSLayoutConstraint.activate([
            wv.topAnchor.constraint(equalTo: view.topAnchor),
            wv.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            wv.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            webViewBottomConstraint
        ])

        let touchTracker = TouchActivityRecognizer { [weak self] in
            self?.lastTouchUptimeMs = ProcessInfo.processInfo.systemUptime * 1000.0
        }
        wv.addGestureRecognizer(touchTracker)

        shakeDetector = ShakeDetector { [weak self] strength in
            guard let self = self, self.pageReady else { return }
            let nowMs = ProcessInfo.processInfo.systemUptime * 1000.0
            if nowMs - self.lastTouchUptimeMs < Self.touchShakeSuppressMs { return }
            self.evalJS("window.MemoryJarAndroid && window.MemoryJarAndroid.onDeviceShake(\(strength));")
        }

        registerKeyboardNotifications()
        wv.load(URLRequest(url: LocalAssetSchemeHandler.startURL))
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        shakeDetector?.start()
        haptics.prepareAll()
        pushSafeAreaInsetsToJS()
    }

    override func viewWillDisappear(_ animated: Bool) {
        super.viewWillDisappear(animated)
        shakeDetector?.stop()
    }

    override func viewSafeAreaInsetsDidChange() {
        super.viewSafeAreaInsetsDidChange()
        if pageReady {
            pushSafeAreaInsetsToJS()
        }
    }

    override func didReceiveMemoryWarning() {
        super.didReceiveMemoryWarning()
        catPlayer?.prepareToPlay()
    }

    deinit {
        NotificationCenter.default.removeObserver(self)
        shakeDetector?.stop()
        webView?.configuration.userContentController.removeScriptMessageHandler(forName: Self.messageHandlerName)
    }

    func handleAppResumed() {
        guard isViewLoaded else { return }
        try? AVAudioSession.sharedInstance().setActive(true, options: [])
        haptics.prepareAll()
        shakeDetector?.start()
        if pageReady {
            pushSafeAreaInsetsToJS()
            evalJS("window.MemoryJarAndroid && window.MemoryJarAndroid.onAppResumed();")
        }
    }

    func handleAppPaused() {
        shakeDetector?.stop()
        if let player = catPlayer, player.isPlaying {
            player.stop()
            player.currentTime = 0
        }
        if pageReady {
            evalJS("window.MemoryJarAndroid && window.MemoryJarAndroid.onAppPaused();")
        }
    }

    // MARK: - Audio (Ambient: respects silent switch & mixes with music)

    private func configureAudioSession() {
        do {
            try AVAudioSession.sharedInstance().setCategory(.ambient, mode: .default, options: [.mixWithOthers])
            try AVAudioSession.sharedInstance().setActive(true, options: [])
        } catch {
            // Non-fatal; Web Audio will still run gracefully if available
        }
    }

    private func preloadCatMeow() {
        guard let url = Bundle.main.url(forResource: "cat-meow", withExtension: "mp3", subdirectory: "www") else {
            return
        }
        do {
            let player = try AVAudioPlayer(contentsOf: url)
            player.volume = 0.72
            player.prepareToPlay()
            catPlayer = player
        } catch {
            catPlayer = nil
        }
    }

    private func playCatMeow() {
        guard let player = catPlayer else { return }
        if player.isPlaying {
            player.stop()
        }
        player.currentTime = 0
        player.play()
    }

    private func stopCatMeow() {
        guard let player = catPlayer, player.isPlaying else { return }
        player.stop()
        player.currentTime = 0
    }

    // MARK: - WKWebView Setup

    private func makeWebView() -> WKWebView {
        let contentController = WKUserContentController()
        contentController.add(WeakScriptMessageHandler(self), name: Self.messageHandlerName)

        // Inject platform flag & native bridge synchronously at document start before app scripts run.
        let bridgeSource = """
        (function () {
          var markIos = function () {
            if (document.documentElement) {
              document.documentElement.setAttribute('data-platform', 'ios');
            }
          };
          markIos();
          if (!document.documentElement) {
            document.addEventListener('DOMContentLoaded', markIos, { once: true });
          }
          window.__GLIMPSE_IOS = true;
          window.__MGJ_IS_TOUCH = true;
          var post = function (payload) {
            try {
              window.webkit && window.webkit.messageHandlers &&
              window.webkit.messageHandlers.glimpseBridge &&
              window.webkit.messageHandlers.glimpseBridge.postMessage(payload);
            } catch (e) {}
          };
          window.AndroidBridge = {
            hapticLight: function () { post({ type: 'hapticLight' }); },
            hapticMedium: function () { post({ type: 'hapticMedium' }); },
            hapticShake: function () { post({ type: 'hapticShake' }); },
            hapticTick: function () { post({ type: 'hapticTick' }); },
            saveBackupJson: function (filename, json) {
              post({ type: 'saveBackupJson', filename: String(filename || ''), json: String(json || '') });
            },
            playCatMeow: function () { post({ type: 'playCatMeow' }); },
            stopCatMeow: function () { post({ type: 'stopCatMeow' }); }
          };
        })();
        """
        let bridgeScript = WKUserScript(source: bridgeSource, injectionTime: .atDocumentStart, forMainFrameOnly: true)
        contentController.addUserScript(bridgeScript)

        let config = WKWebViewConfiguration()
        config.userContentController = contentController
        config.websiteDataStore = .default()
        config.setURLSchemeHandler(schemeHandler, forURLScheme: LocalAssetSchemeHandler.scheme)
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.preferences.javaScriptCanOpenWindowsAutomatically = false
        config.defaultWebpagePreferences.allowsContentJavaScript = true

        let wv = WKWebView(frame: .zero, configuration: config)
        wv.navigationDelegate = self
        wv.uiDelegate = self
        wv.isOpaque = false
        wv.backgroundColor = Self.sageBackgroundColor
        wv.allowsBackForwardNavigationGestures = false
        wv.allowsLinkPreview = false

        let sv = wv.scrollView
        sv.delegate = self
        sv.backgroundColor = Self.sageBackgroundColor
        sv.contentInsetAdjustmentBehavior = .never
        sv.bounces = false
        sv.alwaysBounceVertical = false
        sv.alwaysBounceHorizontal = false
        sv.showsVerticalScrollIndicator = false
        sv.showsHorizontalScrollIndicator = false
        sv.minimumZoomScale = 1.0
        sv.maximumZoomScale = 1.0
        sv.isScrollEnabled = false

        #if DEBUG
        if #available(iOS 16.4, *) {
            wv.isInspectable = true
        }
        #endif

        return wv
    }

    // MARK: - Insets & Keyboard

    private func pushSafeAreaInsetsToJS() {
        let insets = view.safeAreaInsets
        let top = Int(insets.top.rounded())
        let right = Int(insets.right.rounded())
        let bottom = keyboardVisible ? 0 : Int(insets.bottom.rounded())
        let left = Int(insets.left.rounded())
        evalJS("window.MemoryJarAndroid && window.MemoryJarAndroid.setSafeAreaInsets(\(top),\(right),\(bottom),\(left));")
    }

    private func registerKeyboardNotifications() {
        let nc = NotificationCenter.default
        nc.addObserver(
            self,
            selector: #selector(handleKeyboardWillChange(_:)),
            name: UIResponder.keyboardWillChangeFrameNotification,
            object: nil
        )
        nc.addObserver(
            self,
            selector: #selector(handleKeyboardWillHide(_:)),
            name: UIResponder.keyboardWillHideNotification,
            object: nil
        )
    }

    @objc private func handleKeyboardWillChange(_ notification: Notification) {
        guard let userInfo = notification.userInfo,
              let endFrameValue = userInfo[UIResponder.keyboardFrameEndUserInfoKey] as? NSValue else {
            return
        }
        let converted = view.convert(endFrameValue.cgRectValue, from: nil)
        let overlap = max(0, view.bounds.maxY - converted.minY)
        keyboardVisible = overlap > 60
        animateKeyboardOverlap(overlap, userInfo: userInfo)
    }

    @objc private func handleKeyboardWillHide(_ notification: Notification) {
        keyboardVisible = false
        animateKeyboardOverlap(0, userInfo: notification.userInfo ?? [:])
    }

    private func animateKeyboardOverlap(_ overlap: CGFloat, userInfo: [AnyHashable: Any]) {
        let duration = (userInfo[UIResponder.keyboardAnimationDurationUserInfoKey] as? Double) ?? 0.25
        let curveRaw = (userInfo[UIResponder.keyboardAnimationCurveUserInfoKey] as? UInt) ?? 7
        let options = UIView.AnimationOptions(rawValue: curveRaw << 16).union(.beginFromCurrentState)

        webViewBottomConstraint.constant = -overlap
        UIView.animate(withDuration: duration, delay: 0, options: options) {
            self.view.layoutIfNeeded()
        } completion: { _ in
            self.webView.scrollView.setContentOffset(.zero, animated: false)
            if self.pageReady {
                self.pushSafeAreaInsetsToJS()
            }
        }
    }

    // MARK: - Backup Export (Native iOS Share Sheet / Save to Files)

    private func exportBackup(filename: String, json: String) {
        let rawName = filename.trimmingCharacters(in: .whitespacesAndNewlines)
        let fallbackName = rawName.isEmpty ? "glimpse-2027-backup.json" : rawName
        let safeName = fallbackName.replacingOccurrences(
            of: "[^a-zA-Z0-9._-]",
            with: "-",
            options: .regularExpression
        )
        let tempURL = FileManager.default.temporaryDirectory.appendingPathComponent(safeName)

        do {
            try Data(json.utf8).write(to: tempURL, options: .atomic)
        } catch {
            notifyBackupResult(success: false, message: "Couldn't prepare backup file.")
            return
        }

        let activityVC = UIActivityViewController(activityItems: [tempURL], applicationActivities: nil)
        if let popover = activityVC.popoverPresentationController {
            popover.sourceView = view
            popover.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
            popover.permittedArrowDirections = []
        }

        activityVC.completionWithItemsHandler = { [weak self] _, completed, _, error in
            try? FileManager.default.removeItem(at: tempURL)
            guard let self = self else { return }
            if let _ = error {
                self.notifyBackupResult(success: false, message: "Couldn't save backup file.")
            } else if completed {
                self.notifyBackupResult(success: true, message: "Backup exported.")
            }
        }

        present(activityVC, animated: true)
    }

    private func notifyBackupResult(success: Bool, message: String) {
        let quoted = jsonQuoted(message)
        evalJS("window.MemoryJarAndroid && window.MemoryJarAndroid.onBackupResult(\(success),\(quoted));")
    }

    private func jsonQuoted(_ string: String) -> String {
        guard let data = try? JSONSerialization.data(withJSONObject: [string], options: []),
              let arr = String(data: data, encoding: .utf8),
              arr.count >= 2 else {
            return "\"\""
        }
        return String(arr.dropFirst().dropLast())
    }

    private func evalJS(_ script: String) {
        DispatchQueue.main.async { [weak self] in
            self?.webView?.evaluateJavaScript(script, completionHandler: nil)
        }
    }
}

// MARK: - WKScriptMessageHandler

extension ViewController: WKScriptMessageHandler {
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == Self.messageHandlerName,
              let body = message.body as? [String: Any],
              let type = body["type"] as? String else {
            return
        }

        switch type {
        case "hapticLight":
            haptics.light()
        case "hapticMedium":
            haptics.medium()
        case "hapticShake":
            haptics.shake()
        case "hapticTick":
            haptics.tick()
        case "playCatMeow":
            playCatMeow()
        case "stopCatMeow":
            stopCatMeow()
        case "saveBackupJson":
            let filename = (body["filename"] as? String) ?? "glimpse-2027-backup.json"
            let json = (body["json"] as? String) ?? "{}"
            exportBackup(filename: filename, json: json)
        default:
            break
        }
    }
}

// MARK: - UIScrollViewDelegate (prevent iOS outer offset shift on focus)

extension ViewController: UIScrollViewDelegate {
    func scrollViewDidScroll(_ scrollView: UIScrollView) {
        if scrollView.contentOffset != .zero {
            scrollView.contentOffset = .zero
        }
    }
}

// MARK: - WKNavigationDelegate

extension ViewController: WKNavigationDelegate {
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        pageReady = true
        pushSafeAreaInsetsToJS()
    }

    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        guard let url = navigationAction.request.url else {
            decisionHandler(.cancel)
            return
        }
        if url.scheme == LocalAssetSchemeHandler.scheme && url.host == LocalAssetSchemeHandler.host {
            decisionHandler(.allow)
            return
        }
        if url.scheme == "http" || url.scheme == "https" {
            UIApplication.shared.open(url, options: [:], completionHandler: nil)
        }
        decisionHandler(.cancel)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        pageReady = false
        webView.load(URLRequest(url: LocalAssetSchemeHandler.startURL))
    }
}

// MARK: - WKUIDelegate (Glimpse-branded native alerts & confirms)

extension ViewController: WKUIDelegate {
    func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for navigationAction: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        if let url = navigationAction.request.url,
           url.scheme == "http" || url.scheme == "https" {
            UIApplication.shared.open(url, options: [:], completionHandler: nil)
        }
        return nil
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptAlertPanelWithMessage message: String,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping () -> Void
    ) {
        let alert = UIAlertController(title: "Glimpse", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        present(alert, animated: true)
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptConfirmPanelWithMessage message: String,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping (Bool) -> Void
    ) {
        let alert = UIAlertController(title: "Glimpse", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
        alert.addAction(UIAlertAction(title: "Confirm", style: .default) { _ in completionHandler(true) })
        present(alert, animated: true)
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptTextInputPanelWithPrompt prompt: String,
        defaultText: String?,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping (String?) -> Void
    ) {
        let alert = UIAlertController(title: "Glimpse", message: prompt, preferredStyle: .alert)
        alert.addTextField { tf in tf.text = defaultText }
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(nil) })
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in
            completionHandler(alert.textFields?.first?.text)
        })
        present(alert, animated: true)
    }
}
