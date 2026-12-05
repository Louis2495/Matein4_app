import AuthenticationServices
import PhotosUI
import SwiftUI
import UIKit
import WebKit

@main
@MainActor
struct Matein4App: App {
    @StateObject private var workspace = Workspace()

    var body: some Scene {
        WindowGroup {
            WebWorkspace(workspace: workspace)
                .onOpenURL { workspace.openWebsiteLink($0) }
                .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) {
                    if let url = $0.webpageURL { workspace.openWebsiteLink(url) }
                }
        }
    }
}

struct WebWorkspace: UIViewControllerRepresentable {
    let workspace: Workspace
    func makeUIViewController(context: Context) -> Workspace { workspace }
    func updateUIViewController(_ controller: Workspace, context: Context) {}
}

final class Workspace: UIViewController, ObservableObject, WKNavigationDelegate, WKUIDelegate,
    WKScriptMessageHandler, WKDownloadDelegate, UIImagePickerControllerDelegate,
    UINavigationControllerDelegate, PHPickerViewControllerDelegate, ASWebAuthenticationPresentationContextProviding {

    private let site = URL(string: "https://matein4.com/")!
    private let siteHosts: Set<String> = ["matein4.com", "www.matein4.com"]
    private var web: WKWebView!
    private var clock = ChessClock()
    private let timeSource = ContinuousClock()
    private lazy var timeOrigin = timeSource.now
    private var clockTimer: Timer?
    private var authentication: ASWebAuthenticationSession?
    private var downloads: [ObjectIdentifier: URL] = [:]
    private var photoSide = "white"
    private var pendingLink: URL?
    private var awaitingPhoto = false
    private var lastPhoto: UIImage?

    override func loadView() {
        let configuration = WKWebViewConfiguration()
        configuration.allowsInlineMediaPlayback = true
        configuration.websiteDataStore = .default()
        configuration.limitsNavigationsToAppBoundDomains = true
        let bridge = configuration.userContentController
        if let url = Bundle.main.url(forResource: "Workspace", withExtension: "js"),
           let source = try? String(contentsOf: url, encoding: .utf8) {
            bridge.addUserScript(WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        bridge.add(self, name: "matein4")
        web = WKWebView(frame: .zero, configuration: configuration)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsBackForwardNavigationGestures = true
        web.backgroundColor = UIColor(red: 8.0 / 255, green: 15.0 / 255, blue: 26.0 / 255, alpha: 1)
        web.underPageBackgroundColor = web.backgroundColor
        let container = UIView()
        container.backgroundColor = web.backgroundColor
        container.addSubview(web)
        web.translatesAutoresizingMaskIntoConstraints = false
        let safe = container.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            web.topAnchor.constraint(equalTo: safe.topAnchor),
            web.bottomAnchor.constraint(equalTo: container.bottomAnchor),
            web.leadingAnchor.constraint(equalTo: safe.leadingAnchor),
            web.trailingAnchor.constraint(equalTo: safe.trailingAnchor)
        ])
        view = container
        web.load(URLRequest(url: pendingLink ?? site))
        pendingLink = nil
    }

    private func isWebsite(_ url: URL?) -> Bool {
        url?.scheme == "https" && (url?.port == nil || url?.port == 443)
            && siteHosts.contains(url?.host?.lowercased() ?? "")
    }

    func openWebsiteLink(_ url: URL) {
        guard isWebsite(url) else { return }
        if isViewLoaded { web.load(URLRequest(url: url)) }
        else { pendingLink = url }
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if action.targetFrame?.isMainFrame == false {
            decisionHandler(.allow)
            return
        }
        guard let url = action.request.url else { decisionHandler(.cancel); return }
        if action.shouldPerformDownload && (url.scheme == "blob" || isWebsite(url)) {
            decisionHandler(.download)
            return
        }
        if isWebsite(url) {
            decisionHandler(.allow)
            return
        }
        decisionHandler(.cancel)
        if isOAuthStart(url) { authenticate(url) }
        else if ["https", "http", "mailto", "tel"].contains(url.scheme ?? "") {
            UIApplication.shared.open(url)
        }
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url {
            if isWebsite(url) { webView.load(action.request) }
            else if isOAuthStart(url) { authenticate(url) }
            else if ["https", "http", "mailto", "tel"].contains(url.scheme ?? "") { UIApplication.shared.open(url) }
        }
        return nil
    }

    private func isOAuthStart(_ url: URL) -> Bool {
        guard url.scheme == "https", url.host?.hasSuffix(".supabase.co") == true,
              url.path == "/auth/v1/authorize",
              let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems,
              let target = items.first(where: { $0.name == "redirect_to" })?.value,
              let redirect = URL(string: target) else { return false }
        return isWebsite(redirect) && items.contains {
            $0.name == "provider" && ["google", "github"].contains($0.value ?? "")
        }
    }

    private func authenticate(_ url: URL) {
        guard authentication == nil,
              let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems,
              let target = items.first(where: { $0.name == "redirect_to" })?.value,
              let callback = URL(string: target), let host = callback.host else { return }
        let session = ASWebAuthenticationSession(url: url, callback: .https(host: host, path: callback.path.isEmpty ? "/" : callback.path)) { [weak self] result, error in
            DispatchQueue.main.async {
                guard let self else { return }
                self.authentication = nil
                if let result { self.openWebsiteLink(result) }
                else if (error as? ASWebAuthenticationSessionError)?.code != .canceledLogin {
                    self.showError("Sign-in could not return to Matein4.")
                }
            }
        }
        session.presentationContextProvider = self
        authentication = session
        if !session.start() {
            authentication = nil
            showError("Sign-in could not start.")
        }
    }

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        view.window ?? ASPresentationAnchor()
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        guard (error as NSError).code != NSURLErrorCancelled else { return }
        let alert = UIAlertController(title: "Matein4 could not load", message: "Check your connection and try again.", preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Retry", style: .default) { [weak self] _ in
            guard let self else { return }
            if self.web.url == nil { self.openWebsiteLink(self.site) } else { self.web.reload() }
        })
        alert.addAction(UIAlertAction(title: "Close", style: .cancel))
        if presentedViewController == nil { present(alert, animated: true) }
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse,
                 decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        let http = response.response as? HTTPURLResponse
        let attachment = http?.value(forHTTPHeaderField: "Content-Disposition")?
            .lowercased().hasPrefix("attachment") == true
        let shouldDownload = isWebsite(response.response.url) && (attachment || !response.canShowMIMEType)
        decisionHandler(shouldDownload ? .download : .allow)
    }

    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
        download.delegate = self
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String,
                  completionHandler: @escaping (URL?) -> Void) {
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        do {
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            let filename = (suggestedFilename as NSString).lastPathComponent
            guard !["", ".", "..", "/"].contains(filename) else { completionHandler(nil); return }
            let url = folder.appendingPathComponent(filename)
            downloads[ObjectIdentifier(download)] = url
            completionHandler(url)
        } catch { completionHandler(nil) }
    }

    func downloadDidFinish(_ download: WKDownload) {
        guard let url = downloads.removeValue(forKey: ObjectIdentifier(download)) else { return }
        let share = UIActivityViewController(activityItems: [url], applicationActivities: nil)
        share.completionWithItemsHandler = { _, _, _, _ in
            try? FileManager.default.removeItem(at: url.deletingLastPathComponent())
        }
        share.popoverPresentationController?.sourceView = view
        present(share, animated: true)
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        if let url = downloads.removeValue(forKey: ObjectIdentifier(download)) {
            try? FileManager.default.removeItem(at: url.deletingLastPathComponent())
        }
        showError("The file could not be exported.")
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, isWebsite(message.frameInfo.request.url),
              let body = message.body as? [String: Any], let action = body["action"] as? String else { return }
        switch action {
        case "clockOpen": showClock()
        case "clockClose":
            clockTimer?.invalidate()
            clockTimer = nil
        case "clockStart": clock.start(at: now); updateClock()
        case "clockPause": clock.pause(at: now); updateClock()
        case "clockReset":
            guard let white = body["white"] as? Double, let black = body["black"] as? Double,
                let increment = body["increment"] as? Double, let delay = body["delay"] as? Double else { return }
            clock.configure(white: white, black: black, increment: increment, delay: delay,
                            first: body["first"] as? String == "black" ? .black : .white)
            updateClock()
        case "clockPress":
            if let raw = body["side"] as? Int, let side = ChessClock.Side(rawValue: raw) { clock.press(side, at: now) }
            updateClock()
        case "adjustCorners": adjustCorners()
        case "discardPhoto": lastPhoto = nil
        case "photo":
            guard let side = body["side"] as? String, ["white", "black"].contains(side) else { return }
            pickPhoto(camera: body["camera"] as? Bool == true, side: side)
        default: break
        }
    }

    private var now: Double {
        let elapsed = timeOrigin.duration(to: timeSource.now).components
        return Double(elapsed.seconds) * 1_000 + Double(elapsed.attoseconds) / 1e15
    }

    private func showClock() {
        clockTimer?.invalidate()
        let timer = Timer(timeInterval: 0.1, repeats: true) { [weak self] _ in
            MainActor.assumeIsolated { self?.updateClock() }
        }
        RunLoop.main.add(timer, forMode: .common)
        clockTimer = timer
        updateClock()
    }

    private func updateClock() {
        clock.settle(at: now)
        send("clock", ["times": clock.remaining, "side": clock.side.rawValue, "running": clock.running, "flagged": clock.flagged.map { $0.rawValue as Any } ?? NSNull()])
    }

    private func send(_ type: String, _ payload: [String: Any]) {
        guard isWebsite(web.url) else { return }
        web.callAsyncJavaScript("window.Matein4Native?.receive(type, payload)",
                                arguments: ["type": type, "payload": payload], in: nil, in: .page) { _ in }
    }

    private func pickPhoto(camera: Bool, side: String) {
        guard !awaitingPhoto, presentedViewController == nil else { return }
        guard scannerEndpoint != nil else {
            send("scan", ["error": "Photo recognition is unavailable in this build."])
            return
        }
        photoSide = side
        lastPhoto = nil
        if camera {
            guard UIImagePickerController.isSourceTypeAvailable(.camera) else {
                send("scan", ["error": "Camera unavailable. Choose a photo instead."])
                return
            }
            let picker = UIImagePickerController()
            picker.sourceType = .camera
            picker.delegate = self
            awaitingPhoto = true
            present(picker, animated: true)
        } else {
            var config = PHPickerConfiguration(photoLibrary: .shared())
            config.filter = .images
            config.selectionLimit = 1
            let picker = PHPickerViewController(configuration: config)
            picker.delegate = self
            awaitingPhoto = true
            present(picker, animated: true)
        }
    }

    func imagePickerControllerDidCancel(_ picker: UIImagePickerController) {
        picker.dismiss(animated: true) { self.finishPhoto(nil) }
    }

    func imagePickerController(_ picker: UIImagePickerController,
                               didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
        let image = info[.originalImage] as? UIImage
        picker.dismiss(animated: true) { self.finishPhoto(image) }
    }

    func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
        picker.dismiss(animated: true) {
            guard let provider = results.first?.itemProvider else { self.finishPhoto(nil); return }
            provider.loadObject(ofClass: UIImage.self) { [weak self] image, _ in
                DispatchQueue.main.async { self?.finishPhoto(image as? UIImage, failed: image == nil) }
            }
        }
    }

    private var scannerEndpoint: URL? {
        guard let value = Bundle.main.object(forInfoDictionaryKey: "Matein4ScannerURL") as? String,
              let url = URL(string: value), url.scheme == "https", url.host != nil,
              url.user == nil, url.password == nil else { return nil }
        return url
    }

    private func finishPhoto(_ image: UIImage?, failed: Bool = false) {
        guard let image else {
            awaitingPhoto = false
            send("scan", failed ? ["error": "This photo could not be opened."] : ["cancelled": true])
            return
        }
        let scale = min(1, 1_600 / max(1, image.size.width, image.size.height))
        let size = CGSize(width: image.size.width * scale, height: image.size.height * scale)
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        let upright = UIGraphicsImageRenderer(size: size, format: format).image { _ in
            image.draw(in: CGRect(origin: .zero, size: size))
        }
        lastPhoto = upright
        recognize(upright)
    }

    private func adjustCorners() {
        guard !awaitingPhoto, let lastPhoto, presentedViewController == nil else { return }
        let marks = CornerSelection(photo: lastPhoto) { [weak self] corners in
            guard let self else { return }
            self.dismiss(animated: true) {
                if let corners {
                    self.awaitingPhoto = true
                    self.send("scan", ["waiting": true])
                    self.recognize(lastPhoto, corners: corners)
                }
            }
        }
        let controller = UIHostingController(rootView: marks)
        controller.isModalInPresentation = true
        present(controller, animated: true)
    }

    private func recognize(_ upright: UIImage, corners: [[Double]]? = nil) {
        guard let endpoint = scannerEndpoint else {
            awaitingPhoto = false
            send("scan", ["error": "Photo recognition is unavailable in this build."])
            return
        }
        guard let jpeg = upright.jpegData(compressionQuality: 0.88) else {
            awaitingPhoto = false
            send("scan", ["error": "This photo could not be encoded."])
            return
        }
        var request = URLRequest(url: endpoint, timeoutInterval: 60)
        request.httpMethod = "POST"
        request.httpBody = jpeg
        request.setValue("image/jpeg", forHTTPHeaderField: "Content-Type")
        request.setValue(photoSide, forHTTPHeaderField: "X-Board-Near-Side")
        if let corners, let encoded = try? JSONEncoder().encode(corners) {
            request.setValue(String(decoding: encoded, as: UTF8.self), forHTTPHeaderField: "X-Board-Corners")
        }
        let configuration = URLSessionConfiguration.ephemeral
        configuration.httpShouldSetCookies = false
        let session = URLSession(configuration: configuration, delegate: NoPhotoRedirect(), delegateQueue: nil)
        Task {
            defer { awaitingPhoto = false; session.finishTasksAndInvalidate() }
            do {
                let (data, response) = try await session.data(for: request)
                guard let response = response as? HTTPURLResponse,
                      let payload = try JSONSerialization.jsonObject(with: data) as? [String: Any] else {
                    throw URLError(.cannotParseResponse)
                }
                if response.statusCode == 200 {
                    var result = payload
                    result["canAdjust"] = lastPhoto != nil
                    send("scan", result)
                } else {
                    send("scan", ["error": payload["error"] as? String ?? "The board could not be recognized.",
                                  "canAdjust": lastPhoto != nil])
                }
            } catch {
                send("scan", ["error": "Photo recognition could not finish. Check your connection and try again."])
            }
        }
    }

    private func showError(_ message: String) {
        guard presentedViewController == nil else { return }
        let alert = UIAlertController(title: "Matein4", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default))
        present(alert, animated: true)
    }
}

private final class NoPhotoRedirect: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
                    completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

private struct CornerSelection: View {
    let photo: UIImage
    let complete: ([[Double]]?) -> Void
    @State private var marks: [CGPoint] = []
    private let names = ["far-left", "far-right", "near-right", "near-left"]

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Adjust board corners").font(.headline)
            Text(marks.count == 4
                 ? "Use these corners or clear them to try again."
                 : "Tap the \(names[marks.count]) corner of the playing squares.")
            GeometryReader { geometry in
                let scale = min(geometry.size.width / photo.size.width, geometry.size.height / photo.size.height)
                let width = photo.size.width * scale
                let height = photo.size.height * scale
                Image(uiImage: photo)
                    .resizable()
                    .frame(width: width, height: height)
                    .overlay {
                        ForEach(marks.indices, id: \.self) { index in
                            Text("\(index + 1)")
                                .font(.caption.bold())
                                .padding(6)
                                .background(.regularMaterial, in: Circle())
                                .position(x: marks[index].x * width, y: marks[index].y * height)
                        }
                    }
                    .contentShape(Rectangle())
                    .gesture(DragGesture(minimumDistance: 0).onEnded { gesture in
                        guard marks.count < 4, width > 0, height > 0 else { return }
                        let x = min(max(gesture.location.x / width, 0), 1)
                        let y = min(max(gesture.location.y / height, 0), 1)
                        marks.append(CGPoint(x: x, y: y))
                    })
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
            HStack {
                Button("Cancel") { complete(nil) }
                Button("Clear") { marks.removeAll() }.disabled(marks.isEmpty)
                Spacer()
                Button("Recognize") {
                    complete(marks.map { [Double($0.x), Double($0.y)] })
                }
                .buttonStyle(.borderedProminent)
                .disabled(marks.count != 4)
            }
        }
        .padding()
    }
}
