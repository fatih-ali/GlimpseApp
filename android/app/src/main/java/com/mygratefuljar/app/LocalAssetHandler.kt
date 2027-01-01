package com.mygratefuljar.app

import android.content.res.AssetManager
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import java.io.ByteArrayInputStream
import java.io.File
import java.io.FileInputStream
import java.io.IOException
import java.util.Locale

/**
 * Serves bundled assets/www/ files under a secure HTTPS origin so IndexedDB,
 * localStorage, Web Audio, Canvas, and bundled .woff2 fonts behave reliably
 * without file:// origin restrictions.
 */
object LocalAssetHandler {
    const val APP_HOST = "appassets.androidplatform.net"
    const val APP_ORIGIN = "https://$APP_HOST"
    const val START_URL = "$APP_ORIGIN/index.html"

    private const val ASSET_ROOT = "www"

    fun shouldIntercept(request: WebResourceRequest): Boolean {
        val uri = request.url ?: return false
        return uri.scheme == "https" && uri.host == APP_HOST
    }

    fun handle(assets: AssetManager, request: WebResourceRequest, filesDir: File? = null): WebResourceResponse? {
        if (!shouldIntercept(request)) return null

        val rawPath = request.url.path ?: "/"
        if (rawPath.startsWith("/media/") && filesDir != null) {
            return handleMediaFile(filesDir, rawPath.removePrefix("/media/"), request)
        }
        if (rawPath == "/favicon.ico") {
            return WebResourceResponse(
                "image/x-icon",
                null,
                204,
                "No Content",
                baseHeaders("public, max-age=86400"),
                ByteArrayInputStream(ByteArray(0))
            )
        }

        val normalized = normalizePath(rawPath) ?: return notFound()
        val assetPath = "$ASSET_ROOT/$normalized"
        val mimeType = mimeTypeFor(normalized)
        val encoding = if (isTextMime(mimeType)) "utf-8" else null
        val cacheControl = if (isStaticAsset(normalized)) {
            "public, max-age=86400"
        } else {
            "no-cache"
        }

        val bytes = try {
            assets.open(assetPath).use { it.readBytes() }
        } catch (_: IOException) {
            return notFound()
        }

        val rangeHeader = request.requestHeaders?.entries
            ?.firstOrNull { it.key.equals("Range", ignoreCase = true) }
            ?.value

        if (rangeHeader != null && mimeType.startsWith("audio/")) {
            val rangeResp = handleRangeRequest(bytes, mimeType, rangeHeader, cacheControl)
            if (rangeResp != null) return rangeResp
        }

        val headers = baseHeaders(cacheControl).apply {
            put("Content-Length", bytes.size.toString())
            if (mimeType.startsWith("audio/")) {
                put("Accept-Ranges", "bytes")
            }
        }
        return WebResourceResponse(
            mimeType,
            encoding,
            200,
            "OK",
            headers,
            ByteArrayInputStream(bytes)
        )
    }

    private fun handleMediaFile(filesDir: File, rawFileName: String, request: WebResourceRequest): WebResourceResponse {
        val safeName = MemoryStore.sanitizeFileName(rawFileName)
        if (safeName.isEmpty()) return notFound()
        val mediaFile = File(File(filesDir, MemoryStore.MEDIA_DIR_NAME), safeName)
        if (!mediaFile.exists() || !mediaFile.isFile) return notFound()

        val mimeType = mimeTypeFor(safeName)
        val rangeHeader = request.requestHeaders?.entries
            ?.firstOrNull { it.key.equals("Range", ignoreCase = true) }
            ?.value

        if (rangeHeader != null && mimeType.startsWith("audio/")) {
            return try {
                val bytes = mediaFile.readBytes()
                handleRangeRequest(bytes, mimeType, rangeHeader, "private, max-age=86400")
                    ?: WebResourceResponse(
                        mimeType, null, 200, "OK",
                        baseHeaders("private, max-age=86400").apply {
                            put("Content-Length", bytes.size.toString())
                            put("Accept-Ranges", "bytes")
                        },
                        ByteArrayInputStream(bytes)
                    )
            } catch (_: IOException) {
                notFound()
            }
        }

        val headers = baseHeaders("private, max-age=86400").apply {
            put("Content-Length", mediaFile.length().toString())
            if (mimeType.startsWith("audio/")) {
                put("Accept-Ranges", "bytes")
            }
        }
        return try {
            WebResourceResponse(
                mimeType,
                null,
                200,
                "OK",
                headers,
                FileInputStream(mediaFile)
            )
        } catch (_: IOException) {
            notFound()
        }
    }

    private fun handleRangeRequest(
        bytes: ByteArray,
        mimeType: String,
        rangeHeader: String,
        cacheControl: String
    ): WebResourceResponse? {
        if (!rangeHeader.startsWith("bytes=")) return null
        val spec = rangeHeader.removePrefix("bytes=").substringBefore(",").trim()
        val parts = spec.split("-", limit = 2)
        if (parts.size != 2 || bytes.isEmpty()) return null

        val total = bytes.size
        val start = if (parts[0].isBlank()) {
            val suffix = parts[1].toIntOrNull() ?: return null
            (total - suffix).coerceAtLeast(0)
        } else {
            parts[0].toIntOrNull() ?: return null
        }
        val end = if (parts[1].isBlank() || parts[0].isBlank()) {
            total - 1
        } else {
            (parts[1].toIntOrNull() ?: return null).coerceAtMost(total - 1)
        }
        if (start < 0 || start > end || start >= total) {
            val errHeaders = baseHeaders(cacheControl).apply {
                put("Content-Range", "bytes */$total")
            }
            return WebResourceResponse(
                mimeType,
                null,
                416,
                "Range Not Satisfiable",
                errHeaders,
                ByteArrayInputStream(ByteArray(0))
            )
        }

        val slice = bytes.copyOfRange(start, end + 1)
        val headers = baseHeaders(cacheControl).apply {
            put("Accept-Ranges", "bytes")
            put("Content-Range", "bytes $start-$end/$total")
            put("Content-Length", slice.size.toString())
        }
        return WebResourceResponse(
            mimeType,
            null,
            206,
            "Partial Content",
            headers,
            ByteArrayInputStream(slice)
        )
    }

    private fun normalizePath(rawPath: String): String? {
        val cleaned = rawPath.replace('\\', '/').trimStart('/')
        val target = if (cleaned.isEmpty()) "index.html" else cleaned
        val segments = target.split('/')
        if (segments.any { it == ".." || it.contains('\u0000') }) return null
        return segments.filter { it.isNotEmpty() && it != "." }.joinToString("/")
            .ifEmpty { "index.html" }
    }

    private fun baseHeaders(cacheControl: String): MutableMap<String, String> = mutableMapOf(
        "Access-Control-Allow-Origin" to APP_ORIGIN,
        "Cache-Control" to cacheControl,
        "X-Content-Type-Options" to "nosniff"
    )

    private fun notFound(): WebResourceResponse = WebResourceResponse(
        "text/plain",
        "utf-8",
        404,
        "Not Found",
        baseHeaders("no-cache"),
        ByteArrayInputStream("Not found".toByteArray(Charsets.UTF_8))
    )

    private fun mimeTypeFor(path: String): String {
        return when (path.substringAfterLast('.', "").lowercase(Locale.ROOT)) {
            "html", "htm" -> "text/html"
            "css" -> "text/css"
            "js", "mjs" -> "application/javascript"
            "json" -> "application/json"
            "mp3" -> "audio/mpeg"
            "wav" -> "audio/wav"
            "ogg", "opus" -> "audio/ogg"
            "webm" -> "audio/webm"
            "m4a", "mp4" -> "audio/mp4"
            "aac" -> "audio/aac"
            "woff2" -> "font/woff2"
            "woff" -> "font/woff"
            "ttf" -> "font/ttf"
            "svg" -> "image/svg+xml"
            "png" -> "image/png"
            "jpg", "jpeg" -> "image/jpeg"
            "webp" -> "image/webp"
            "ico" -> "image/x-icon"
            else -> "application/octet-stream"
        }
    }

    private fun isTextMime(mime: String): Boolean {
        return mime.startsWith("text/") ||
            mime == "application/javascript" ||
            mime == "application/json" ||
            mime == "image/svg+xml"
    }

    private fun isStaticAsset(path: String): Boolean {
        val ext = path.substringAfterLast('.', "").lowercase(Locale.ROOT)
        return ext == "woff2" || ext == "woff" || ext == "ttf" || ext == "mp3"
    }
}
