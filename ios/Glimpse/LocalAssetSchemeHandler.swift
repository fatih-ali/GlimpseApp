import Foundation
import WebKit

/// Serves bundled www/ files under glimpse://localhost/ so IndexedDB, localStorage,
/// Canvas, Web Audio, and bundled .woff2 fonts work cleanly offline with no file:// limits.
/// Also handles HTTP byte-range requests for smooth audio playback and tracks stopped
/// tasks to prevent WKURLSchemeTask NSException crashes.
final class LocalAssetSchemeHandler: NSObject, WKURLSchemeHandler {

    static let scheme = "glimpse"
    static let host = "localhost"
    static let origin = "\(scheme)://\(host)"
    static let startURL = URL(string: "\(origin)/index.html")!

    private let wwwRootURL: URL? = Bundle.main.resourceURL?.appendingPathComponent("www", isDirectory: true)
    private var activeTasks = Set<ObjectIdentifier>()

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        let taskId = ObjectIdentifier(urlSchemeTask)
        activeTasks.insert(taskId)

        guard let url = urlSchemeTask.request.url,
              url.scheme == Self.scheme,
              url.host == Self.host else {
            sendTextResponse(to: urlSchemeTask, id: taskId, url: urlSchemeTask.request.url ?? Self.startURL, status: 404, body: "Not found")
            return
        }

        let rawPath = url.path
        if rawPath == "/favicon.ico" {
            let headers = baseHeaders(cacheControl: "public, max-age=86400", contentType: "image/x-icon", contentLength: 0)
            sendResponse(to: urlSchemeTask, id: taskId, url: url, status: 204, headers: headers, body: Data())
            return
        }

        guard let normalized = normalizePath(rawPath),
              let root = wwwRootURL else {
            sendTextResponse(to: urlSchemeTask, id: taskId, url: url, status: 404, body: "Not found")
            return
        }

        let fileURL = root.appendingPathComponent(normalized)
        guard FileManager.default.fileExists(atPath: fileURL.path),
              let data = try? Data(contentsOf: fileURL, options: .mappedIfSafe) else {
            sendTextResponse(to: urlSchemeTask, id: taskId, url: url, status: 404, body: "Not found")
            return
        }

        let mime = mimeType(for: normalized)
        let contentType = isTextMime(mime) ? "\(mime); charset=utf-8" : mime
        let cacheControl = isStaticAsset(normalized) ? "public, max-age=86400" : "no-cache"

        if let rangeHeader = urlSchemeTask.request.value(forHTTPHeaderField: "Range"),
           mime.hasPrefix("audio/") {
            if sendRangeResponse(to: urlSchemeTask, id: taskId, url: url, data: data, contentType: contentType, rangeHeader: rangeHeader, cacheControl: cacheControl) {
                return
            }
        }

        var headers = baseHeaders(cacheControl: cacheControl, contentType: contentType, contentLength: data.count)
        if mime.hasPrefix("audio/") {
            headers["Accept-Ranges"] = "bytes"
        }
        sendResponse(to: urlSchemeTask, id: taskId, url: url, status: 200, headers: headers, body: data)
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {
        activeTasks.remove(ObjectIdentifier(urlSchemeTask))
    }

    private func sendRangeResponse(
        to task: WKURLSchemeTask,
        id: ObjectIdentifier,
        url: URL,
        data: Data,
        contentType: String,
        rangeHeader: String,
        cacheControl: String
    ) -> Bool {
        guard rangeHeader.hasPrefix("bytes="), !data.isEmpty else { return false }
        let spec = String(rangeHeader.dropFirst("bytes=".count)).split(separator: ",", maxSplits: 1).first.map(String.init)?.trimmingCharacters(in: .whitespaces) ?? ""
        let parts = spec.split(separator: "-", maxSplits: 1, omittingEmptySubsequences: false).map(String.init)
        guard parts.count == 2 else { return false }

        let total = data.count
        let start: Int
        let end: Int

        if parts[0].isEmpty {
            guard let suffix = Int(parts[1]), suffix > 0 else { return false }
            start = max(0, total - suffix)
            end = total - 1
        } else {
            guard let parsedStart = Int(parts[0]) else { return false }
            start = parsedStart
            if parts[1].isEmpty {
                end = total - 1
            } else {
                guard let parsedEnd = Int(parts[1]) else { return false }
                end = min(parsedEnd, total - 1)
            }
        }

        guard start >= 0, start <= end, start < total else {
            var headers = baseHeaders(cacheControl: cacheControl, contentType: contentType, contentLength: 0)
            headers["Content-Range"] = "bytes */\(total)"
            sendResponse(to: task, id: id, url: url, status: 416, headers: headers, body: Data())
            return true
        }

        let slice = data.subdata(in: start..<(end + 1))
        var headers = baseHeaders(cacheControl: cacheControl, contentType: contentType, contentLength: slice.count)
        headers["Accept-Ranges"] = "bytes"
        headers["Content-Range"] = "bytes \(start)-\(end)/\(total)"
        sendResponse(to: task, id: id, url: url, status: 206, headers: headers, body: slice)
        return true
    }

    private func sendTextResponse(to task: WKURLSchemeTask, id: ObjectIdentifier, url: URL, status: Int, body: String) {
        let data = Data(body.utf8)
        let headers = baseHeaders(cacheControl: "no-cache", contentType: "text/plain; charset=utf-8", contentLength: data.count)
        sendResponse(to: task, id: id, url: url, status: status, headers: headers, body: data)
    }

    private func sendResponse(to task: WKURLSchemeTask, id: ObjectIdentifier, url: URL, status: Int, headers: [String: String], body: Data) {
        guard activeTasks.contains(id) else { return }
        guard let response = HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: headers) else {
            activeTasks.remove(id)
            return
        }
        task.didReceive(response)
        guard activeTasks.contains(id) else { return }
        if !body.isEmpty {
            task.didReceive(body)
        }
        guard activeTasks.contains(id) else { return }
        activeTasks.remove(id)
        task.didFinish()
    }

    private func baseHeaders(cacheControl: String, contentType: String, contentLength: Int) -> [String: String] {
        return [
            "Content-Type": contentType,
            "Content-Length": String(contentLength),
            "Cache-Control": cacheControl,
            "Access-Control-Allow-Origin": Self.origin,
            "X-Content-Type-Options": "nosniff"
        ]
    }

    private func normalizePath(_ rawPath: String) -> String? {
        let cleaned = rawPath.replacingOccurrences(of: "\\", with: "/").trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        let target = cleaned.isEmpty ? "index.html" : cleaned
        let segments = target.split(separator: "/", omittingEmptySubsequences: false).map(String.init)
        if segments.contains(where: { $0 == ".." || $0.contains("\0") }) {
            return nil
        }
        let filtered = segments.filter { !$0.isEmpty && $0 != "." }
        return filtered.isEmpty ? "index.html" : filtered.joined(separator: "/")
    }

    private func mimeType(for path: String) -> String {
        let ext = (path as NSString).pathExtension.lowercased()
        switch ext {
        case "html", "htm": return "text/html"
        case "css": return "text/css"
        case "js", "mjs": return "application/javascript"
        case "json": return "application/json"
        case "mp3": return "audio/mpeg"
        case "wav": return "audio/wav"
        case "ogg": return "audio/ogg"
        case "woff2": return "font/woff2"
        case "woff": return "font/woff"
        case "ttf": return "font/ttf"
        case "svg": return "image/svg+xml"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "webp": return "image/webp"
        case "ico": return "image/x-icon"
        default: return "application/octet-stream"
        }
    }

    private func isTextMime(_ mime: String) -> Bool {
        return mime.hasPrefix("text/") ||
            mime == "application/javascript" ||
            mime == "application/json" ||
            mime == "image/svg+xml"
    }

    private func isStaticAsset(_ path: String) -> Bool {
        let ext = (path as NSString).pathExtension.lowercased()
        return ext == "woff2" || ext == "woff" || ext == "ttf" || ext == "mp3"
    }
}
