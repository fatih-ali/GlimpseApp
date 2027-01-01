package com.mygratefuljar.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.app.DownloadManager
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.graphics.Color
import android.hardware.biometrics.BiometricManager
import android.hardware.biometrics.BiometricPrompt
import android.media.MediaRecorder
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.CancellationSignal
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.print.PrintAttributes
import android.print.PrintManager
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.webkit.JavascriptInterface
import android.webkit.JsResult
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import org.json.JSONObject
import java.io.File
import java.io.IOException

class MainActivity : Activity() {

    private lateinit var rootLayout: FrameLayout
    private lateinit var webView: WebView
    private lateinit var shakeDetector: ShakeDetector
    private lateinit var memoryStore: MemoryStore

    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private var pendingBackupJson: String? = null
    private var pendingAudioRequest: PermissionRequest? = null
    private var pendingVoiceTarget: String? = null
    private var voiceRecorder: MediaRecorder? = null
    private var voiceOutputFile: File? = null
    private var voiceStartedAtMs = 0L
    private var pendingReminderArgs: IntArray? = null
    private var pausedAtMs = 0L
    private var printWebView: WebView? = null
    private var lastTickHapticMs = 0L
    private var lastTouchAtMs = 0L
    private var pageReady = false

    private var lastInsetTop = 0
    private var lastInsetRight = 0
    private var lastInsetBottom = 0
    private var lastInsetLeft = 0

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        configureEdgeToEdge()
        memoryStore = MemoryStore(this)

        rootLayout = FrameLayout(this).apply {
            setBackgroundColor(COLOR_SAGE_BG)
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        }

        webView = createWebView()
        rootLayout.addView(
            webView,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        )
        setContentView(rootLayout)

        setupWindowInsets()

        shakeDetector = ShakeDetector(this) { strength ->
            // Ignore accelerometer impulses caused by tapping/touching the screen.
            if (System.currentTimeMillis() - lastTouchAtMs < TOUCH_SHAKE_SUPPRESS_MS) return@ShakeDetector
            runOnUiThread {
                if (pageReady) {
                    webView.evaluateJavascript(
                        "window.MemoryJarAndroid && window.MemoryJarAndroid.onDeviceShake($strength);",
                        null
                    )
                }
            }
        }

        if (savedInstanceState == null) {
            webView.loadUrl(LocalAssetHandler.START_URL)
        } else {
            webView.restoreState(savedInstanceState)
        }
    }

    private fun configureEdgeToEdge() {
        window.statusBarColor = Color.TRANSPARENT
        window.navigationBarColor = Color.TRANSPARENT
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.setDecorFitsSystemWindows(false)
        } else {
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility = (
                View.SYSTEM_UI_FLAG_LAYOUT_STABLE or
                    View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or
                    View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                )
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun createWebView(): WebView {
        val isDebuggable = (applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0
        WebView.setWebContentsDebuggingEnabled(isDebuggable)

        return WebView(this).apply {
            setBackgroundColor(COLOR_SAGE_BG)
            setLayerType(View.LAYER_TYPE_HARDWARE, null)
            overScrollMode = View.OVER_SCROLL_NEVER
            isVerticalScrollBarEnabled = false
            isHorizontalScrollBarEnabled = false

            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = true
                mediaPlaybackRequiresUserGesture = false
                allowFileAccess = false
                allowContentAccess = false
                setSupportZoom(false)
                builtInZoomControls = false
                displayZoomControls = false
                useWideViewPort = true
                loadWithOverviewMode = false
                textZoom = 100
                cacheMode = WebSettings.LOAD_DEFAULT
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    safeBrowsingEnabled = true
                }
            }

            addJavascriptInterface(JarBridge(), "AndroidBridge")

            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView,
                    request: WebResourceRequest
                ): WebResourceResponse? {
                    return LocalAssetHandler.handle(assets, request, filesDir)
                }

                override fun shouldOverrideUrlLoading(
                    view: WebView,
                    request: WebResourceRequest
                ): Boolean {
                    val uri = request.url ?: return false
                    if (uri.scheme == "https" && uri.host == LocalAssetHandler.APP_HOST) {
                        return false
                    }
                    // Open any external link in the system browser instead of inside WebView.
                    if (uri.scheme == "http" || uri.scheme == "https") {
                        try {
                            startActivity(Intent(Intent.ACTION_VIEW, uri))
                        } catch (_: ActivityNotFoundException) {
                            // No browser available
                        }
                    }
                    return true
                }

                override fun onPageFinished(view: WebView, url: String?) {
                    super.onPageFinished(view, url)
                    pageReady = true
                    pushSafeAreaInsetsToJs()
                }
            }

            webChromeClient = object : WebChromeClient() {
                override fun onShowFileChooser(
                    view: WebView,
                    callback: ValueCallback<Array<Uri>>,
                    params: FileChooserParams
                ): Boolean {
                    filePathCallback?.onReceiveValue(null)
                    filePathCallback = callback

                    val accepts = params.acceptTypes.joinToString(",").lowercase()
                    val wantsJson = accepts.contains("json")
                    val intent = if (wantsJson) {
                        Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                            addCategory(Intent.CATEGORY_OPENABLE)
                            type = "*/*"
                            putExtra(
                                Intent.EXTRA_MIME_TYPES,
                                arrayOf("application/json", "text/plain", "application/octet-stream")
                            )
                        }
                    } else {
                        Intent(Intent.ACTION_GET_CONTENT).apply {
                            addCategory(Intent.CATEGORY_OPENABLE)
                            type = "image/*"
                            putExtra(
                                Intent.EXTRA_MIME_TYPES,
                                arrayOf("image/jpeg", "image/png", "image/webp", "image/gif", "image/*")
                            )
                        }
                    }

                    val title = if (wantsJson) "Import backup (.json)" else "Choose a memory photo"
                    return try {
                        @Suppress("DEPRECATION")
                        startActivityForResult(
                            Intent.createChooser(intent, title),
                            REQ_FILE_CHOOSER
                        )
                        true
                    } catch (_: ActivityNotFoundException) {
                        filePathCallback?.onReceiveValue(null)
                        filePathCallback = null
                        false
                    }
                }

                override fun onPermissionRequest(request: PermissionRequest) {
                    val uri = request.origin
                    val wantsAudio = request.resources.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)
                    if (!wantsAudio || uri?.host != LocalAssetHandler.APP_HOST) {
                        request.deny()
                        return
                    }
                    runOnUiThread {
                        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M ||
                            checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
                        ) {
                            request.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
                        } else {
                            pendingAudioRequest?.deny()
                            pendingAudioRequest = request
                            requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), REQ_RECORD_AUDIO)
                        }
                    }
                }

                override fun onJsConfirm(
                    view: WebView,
                    url: String?,
                    message: String?,
                    result: JsResult
                ): Boolean {
                    AlertDialog.Builder(this@MainActivity)
                        .setTitle("Glimpse")
                        .setMessage(message ?: "Are you sure?")
                        .setPositiveButton("Confirm") { _, _ -> result.confirm() }
                        .setNegativeButton("Cancel") { _, _ -> result.cancel() }
                        .setOnCancelListener { result.cancel() }
                        .show()
                    return true
                }

                override fun onJsAlert(
                    view: WebView,
                    url: String?,
                    message: String?,
                    result: JsResult
                ): Boolean {
                    AlertDialog.Builder(this@MainActivity)
                        .setTitle("Glimpse")
                        .setMessage(message ?: "")
                        .setPositiveButton("OK") { _, _ -> result.confirm() }
                        .setOnCancelListener { result.confirm() }
                        .show()
                    return true
                }
            }
        }
    }

    private fun setupWindowInsets() {
        rootLayout.setOnApplyWindowInsetsListener { view, insets ->
            val density = resources.displayMetrics.density.coerceAtLeast(1f)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                val sysBars = insets.getInsets(
                    WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout()
                )
                val ime = insets.getInsets(WindowInsets.Type.ime())
                val imeVisible = insets.isVisible(WindowInsets.Type.ime())

                // Apply bottom IME padding natively so the composer rises cleanly above the keyboard.
                val bottomPad = if (imeVisible) ime.bottom else 0
                view.setPadding(0, 0, 0, bottomPad)

                lastInsetTop = (sysBars.top / density).toInt()
                lastInsetRight = (sysBars.right / density).toInt()
                lastInsetBottom = if (imeVisible) 0 else (sysBars.bottom / density).toInt()
                lastInsetLeft = (sysBars.left / density).toInt()
            } else {
                @Suppress("DEPRECATION")
                val top = insets.systemWindowInsetTop
                @Suppress("DEPRECATION")
                val right = insets.systemWindowInsetRight
                @Suppress("DEPRECATION")
                val bottom = insets.systemWindowInsetBottom
                @Suppress("DEPRECATION")
                val left = insets.systemWindowInsetLeft

                val likelyKeyboard = bottom > (160 * density)
                view.setPadding(0, 0, 0, if (likelyKeyboard) bottom else 0)

                lastInsetTop = (top / density).toInt()
                lastInsetRight = (right / density).toInt()
                lastInsetBottom = if (likelyKeyboard) 0 else (bottom / density).toInt()
                lastInsetLeft = (left / density).toInt()
            }

            if (pageReady) {
                pushSafeAreaInsetsToJs()
            }
            insets
        }
        rootLayout.requestApplyInsets()
    }

    private fun pushSafeAreaInsetsToJs() {
        webView.evaluateJavascript(
            "window.MemoryJarAndroid && window.MemoryJarAndroid.setSafeAreaInsets($lastInsetTop,$lastInsetRight,$lastInsetBottom,$lastInsetLeft);",
            null
        )
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        @Suppress("DEPRECATION")
        super.onActivityResult(requestCode, resultCode, data)

        when (requestCode) {
            REQ_FILE_CHOOSER -> {
                val callback = filePathCallback ?: return
                filePathCallback = null
                val uris = if (resultCode == RESULT_OK && data != null) {
                    WebChromeClient.FileChooserParams.parseResult(resultCode, data)
                        ?: data.data?.let { arrayOf(it) }
                } else {
                    null
                }
                callback.onReceiveValue(uris)
            }

            REQ_SAVE_BACKUP -> {
                val json = pendingBackupJson
                pendingBackupJson = null
                if (resultCode != RESULT_OK || data?.data == null || json == null) {
                    return
                }
                val uri = data.data!!
                try {
                    contentResolver.openOutputStream(uri)?.use { stream ->
                        stream.write(json.toByteArray(Charsets.UTF_8))
                        stream.flush()
                    } ?: throw IOException("Unable to open output stream")
                    notifyBackupResult(true, "Backup exported.")
                } catch (_: IOException) {
                    notifyBackupResult(false, "Couldn't save backup file.")
                }
            }
        }
    }

    private fun notifyBackupResult(success: Boolean, message: String) {
        val quoted = JSONObject.quote(message)
        runOnUiThread {
            webView.evaluateJavascript(
                "window.MemoryJarAndroid && window.MemoryJarAndroid.onBackupResult($success,$quoted);",
                null
            )
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (!pageReady) {
            @Suppress("DEPRECATION")
            super.onBackPressed()
            return
        }
        webView.evaluateJavascript(
            "window.MemoryJarAndroid ? window.MemoryJarAndroid.handleBackPress() : false"
        ) { result ->
            if (result != "true") {
                runOnUiThread { finish() }
            }
        }
    }

    override fun dispatchTouchEvent(ev: MotionEvent?): Boolean {
        if (ev != null) {
            val action = ev.actionMasked
            if (action == MotionEvent.ACTION_DOWN ||
                action == MotionEvent.ACTION_UP ||
                action == MotionEvent.ACTION_CANCEL
            ) {
                lastTouchAtMs = System.currentTimeMillis()
            }
        }
        return super.dispatchTouchEvent(ev)
    }

    override fun onResume() {
        super.onResume()
        webView.onResume()
        shakeDetector.start()
        val elapsedMs = if (pausedAtMs > 0L) (System.currentTimeMillis() - pausedAtMs).coerceAtLeast(0L) else 0L
        pausedAtMs = 0L
        if (pageReady) {
            webView.evaluateJavascript(
                "window.MemoryJarAndroid && window.MemoryJarAndroid.onAppResumed(); window.GlimpseFeatures && window.GlimpseFeatures.onAppResume($elapsedMs);",
                null
            )
        }
    }

    override fun onPause() {
        pausedAtMs = System.currentTimeMillis()
        shakeDetector.stop()
        if (pageReady) {
            webView.evaluateJavascript(
                "window.MemoryJarAndroid && window.MemoryJarAndroid.onAppPaused();",
                null
            )
        }
        webView.onPause()
        super.onPause()
    }

    override fun onRequestPermissionsResult(
        requestCode: Int,
        permissions: Array<out String>,
        grantResults: IntArray
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        val granted = grantResults.isNotEmpty() && grantResults[0] == PackageManager.PERMISSION_GRANTED
        if (requestCode == REQ_RECORD_AUDIO) {
            val req = pendingAudioRequest
            pendingAudioRequest = null
            if (req != null) {
                if (granted) req.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
                else {
                    req.deny()
                    notifyBackupResult(false, "Microphone permission is needed for voice notes.")
                }
            }
            val vt = pendingVoiceTarget
            pendingVoiceTarget = null
            if (vt != null) {
                if (granted) {
                    val ok = beginNativeVoiceRecordInternal()
                    val safeT = if (vt == "edit") "edit" else "composer"
                    webView.evaluateJavascript(
                        "window.GlimpseFeatures && window.GlimpseFeatures.onNativeRecordResult('$safeT', $ok);",
                        null
                    )
                } else {
                    notifyBackupResult(false, "Microphone permission is needed for voice notes.")
                }
            }
        } else if (requestCode == REQ_POST_NOTIF) {
            val args = pendingReminderArgs
            pendingReminderArgs = null
            if (args != null && args.size == 3) {
                ReminderScheduler.schedule(this, granted, args[0], args[1], args[2])
                if (!granted) {
                    webView.evaluateJavascript(
                        "window.GlimpseFeatures && window.GlimpseFeatures.onReminderPermDenied();",
                        null
                    )
                }
            }
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
    }

    override fun onDestroy() {
        cancelNativeVoiceRecordInternal()
        filePathCallback?.onReceiveValue(null)
        filePathCallback = null
        shakeDetector.stop()
        printWebView?.destroy()
        printWebView = null
        memoryStore.close()
        webView.removeJavascriptInterface("AndroidBridge")
        (webView.parent as? ViewGroup)?.removeView(webView)
        webView.destroy()
        super.onDestroy()
    }

    private fun vibratorOrNull(): Vibrator? {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val manager = getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
            manager?.defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
        }
    }

    private fun pulseVibration(durationMs: Long, amplitude: Int) {
        val vib = vibratorOrNull() ?: return
        if (!vib.hasVibrator()) return
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vib.vibrate(VibrationEffect.createOneShot(durationMs, amplitude))
            } else {
                @Suppress("DEPRECATION")
                vib.vibrate(durationMs)
            }
        } catch (_: SecurityException) {
            // Device policy blocked vibration
        }
    }

    private fun beginNativeVoiceRecordInternal(): Boolean {
        cancelNativeVoiceRecordInternal()
        return try {
            val dir = File(filesDir, MemoryStore.MEDIA_DIR_NAME).apply { mkdirs() }
            val out = File(dir, "voice-${System.currentTimeMillis()}.m4a")
            val rec = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                MediaRecorder(this)
            } else {
                @Suppress("DEPRECATION")
                MediaRecorder()
            }
            rec.apply {
                setAudioSource(MediaRecorder.AudioSource.MIC)
                setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
                setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
                setAudioChannels(1)
                setAudioSamplingRate(22050)
                setAudioEncodingBitRate(32000)
                setMaxDuration(15_500)
                setOutputFile(out.absolutePath)
                prepare()
                start()
            }
            voiceRecorder = rec
            voiceOutputFile = out
            voiceStartedAtMs = System.currentTimeMillis()
            true
        } catch (_: Exception) {
            cancelNativeVoiceRecordInternal()
            false
        }
    }

    private fun stopNativeVoiceRecordInternal(): String {
        val rec = voiceRecorder ?: return JSONObject().put("error", "not_recording").toString()
        val out = voiceOutputFile
        val elapsedSec = ((System.currentTimeMillis() - voiceStartedAtMs) / 1000L).toInt().coerceIn(1, 15)
        voiceRecorder = null
        voiceOutputFile = null
        return try {
            rec.stop()
            rec.release()
            if (out != null && out.exists() && out.length() > 300L) {
                JSONObject()
                    .put("url", "${MemoryStore.MEDIA_URL_PREFIX}${out.name}")
                    .put("duration", elapsedSec)
                    .toString()
            } else {
                try { out?.delete() } catch (_: Exception) {}
                JSONObject().put("error", "too_short").toString()
            }
        } catch (_: Exception) {
            try { rec.release() } catch (_: Exception) {}
            try { out?.delete() } catch (_: Exception) {}
            JSONObject().put("error", "stop_failed").toString()
        }
    }

    private fun cancelNativeVoiceRecordInternal() {
        val rec = voiceRecorder
        val out = voiceOutputFile
        voiceRecorder = null
        voiceOutputFile = null
        if (rec != null) {
            try { rec.stop() } catch (_: Exception) {}
            try { rec.release() } catch (_: Exception) {}
        }
        try { out?.delete() } catch (_: Exception) {}
    }

    inner class JarBridge {
        @JavascriptInterface
        fun hasNativeStore(): Boolean = true

        @JavascriptInterface
        fun getAppVersionCode(): Int = try {
            val info = packageManager.getPackageInfo(packageName, 0)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                info.longVersionCode.toInt()
            } else {
                @Suppress("DEPRECATION")
                info.versionCode
            }
        } catch (_: Exception) {
            1
        }

        @JavascriptInterface
        fun getAppVersionName(): String = try {
            packageManager.getPackageInfo(packageName, 0).versionName ?: "1.0.0"
        } catch (_: Exception) {
            "1.0.0"
        }

        @JavascriptInterface
        fun openExternalUrl(url: String): Boolean {
            return try {
                val uri = Uri.parse(url.trim())
                if (uri.scheme != "https") return false
                runOnUiThread {
                    try {
                        val intent = Intent(Intent.ACTION_VIEW, uri).apply {
                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        }
                        startActivity(intent)
                    } catch (_: ActivityNotFoundException) {
                        // No browser installed
                    }
                }
                true
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun downloadApkUpdate(url: String, versionName: String): Boolean {
            val cleanVer = versionName.replace(Regex("[^a-zA-Z0-9._-]"), "").ifEmpty { "latest" }
            val fileName = "Glimpse-$cleanVer.apk"
            return try {
                val uri = Uri.parse(url.trim())
                if (uri.scheme != "https") return false
                val dm = getSystemService(Context.DOWNLOAD_SERVICE) as? DownloadManager
                    ?: return openExternalUrl("https://github.com/fatih-ali/GlimpseApp/releases/latest")
                val req = DownloadManager.Request(uri)
                    .setTitle("Glimpse $cleanVer update")
                    .setDescription("Downloading update — tap when done to install")
                    .setMimeType("application/vnd.android.package-archive")
                    .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                    .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName)
                dm.enqueue(req)
                notifyBackupResult(true, "Downloading in notification bar — tap when done to install.")
                true
            } catch (_: Exception) {
                openExternalUrl("https://github.com/fatih-ali/GlimpseApp/releases/latest")
            }
        }

        @JavascriptInterface
        fun getAllMemoriesJson(): String = try {
            memoryStore.getAllMemoriesJson()
        } catch (_: Exception) {
            "[]"
        }

        @JavascriptInterface
        fun putMemoryJson(json: String): String = try {
            memoryStore.putMemoryJson(json)
        } catch (e: Exception) {
            JSONObject().put("error", e.message ?: "save_failed").toString()
        }

        @JavascriptInterface
        fun deleteMemory(id: String): Boolean = try {
            memoryStore.deleteMemory(id)
        } catch (_: Exception) {
            false
        }

        @JavascriptInterface
        fun clearAllMemories(): Boolean = try {
            memoryStore.clearAllMemories()
        } catch (_: Exception) {
            false
        }

        @JavascriptInterface
        fun getStorageStatsJson(): String = try {
            memoryStore.getStorageStatsJson()
        } catch (_: Exception) {
            """{"count":0,"photoCount":0,"bytes":0,"engine":"sqlite"}"""
        }

        @JavascriptInterface
        fun readMediaDataUrl(fileUrl: String): String = try {
            memoryStore.readMediaDataUrl(fileUrl)
        } catch (_: Exception) {
            ""
        }

        @JavascriptInterface
        fun loadSettingsJson(): String = memoryStore.loadSettingsJson()

        @JavascriptInterface
        fun saveSettingsJson(json: String) {
            memoryStore.saveSettingsJson(json)
        }

        @JavascriptInterface
        fun printYearbookHtml(html: String, jobName: String) {
            val safeJob = jobName.ifBlank { "Glimpse-2027-Yearbook" }
                .replace(Regex("[^a-zA-Z0-9._ -]"), "-")
            runOnUiThread {
                try {
                    printWebView?.destroy()
                    val pwv = WebView(this@MainActivity).apply {
                        settings.javaScriptEnabled = false
                        settings.allowFileAccess = false
                        settings.allowContentAccess = false
                        webViewClient = object : WebViewClient() {
                            override fun shouldInterceptRequest(
                                view: WebView,
                                request: WebResourceRequest
                            ): WebResourceResponse? {
                                return LocalAssetHandler.handle(assets, request, filesDir)
                            }

                            override fun onPageFinished(view: WebView, url: String?) {
                                Handler(Looper.getMainLooper()).postDelayed({
                                    if (isFinishing || isDestroyed) return@postDelayed
                                    val pm = getSystemService(Context.PRINT_SERVICE) as? PrintManager
                                        ?: run {
                                            notifyBackupResult(false, "Printing isn't available on this device.")
                                            return@postDelayed
                                        }
                                    val adapter = view.createPrintDocumentAdapter(safeJob)
                                    val attrs = PrintAttributes.Builder()
                                        .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                                        .setResolution(PrintAttributes.Resolution("pdf", "PDF", 200, 200))
                                        .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                                        .build()
                                    pm.print(safeJob, adapter, attrs)
                                }, 260L)
                            }
                        }
                    }
                    printWebView = pwv
                    pwv.loadDataWithBaseURL(
                        LocalAssetHandler.START_URL,
                        html,
                        "text/html",
                        "UTF-8",
                        null
                    )
                } catch (_: Exception) {
                    notifyBackupResult(false, "Couldn't prepare PDF yearbook.")
                }
            }
        }

        @JavascriptInterface
        fun saveBackupJson(filename: String, json: String) {
            val safeName = filename.ifBlank { "memory-jar-2027-backup.json" }
                .replace(Regex("[^a-zA-Z0-9._-]"), "-")
            runOnUiThread {
                pendingBackupJson = json
                val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "application/json"
                    putExtra(Intent.EXTRA_TITLE, safeName)
                }
                try {
                    @Suppress("DEPRECATION")
                    startActivityForResult(intent, REQ_SAVE_BACKUP)
                } catch (_: ActivityNotFoundException) {
                    pendingBackupJson = null
                    notifyBackupResult(false, "No file picker available on this device.")
                }
            }
        }

        @JavascriptInterface
        fun hapticLight() {
            runOnUiThread {
                webView.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
            }
        }

        @JavascriptInterface
        fun hapticMedium() {
            pulseVibration(18L, 120)
        }

        @JavascriptInterface
        fun hapticShake() {
            pulseVibration(38L, 215)
        }

        @JavascriptInterface
        fun hapticTick() {
            val now = System.currentTimeMillis()
            if (now - lastTickHapticMs < 150L) return
            lastTickHapticMs = now
            pulseVibration(9L, 70)
        }

        @JavascriptInterface
        fun hasNativeVoiceRecorder(): Boolean = true

        @JavascriptInterface
        fun startNativeVoiceRecord(target: String): String {
            val safeTarget = if (target == "edit") "edit" else "composer"
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M &&
                checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED
            ) {
                pendingVoiceTarget = safeTarget
                runOnUiThread {
                    requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), REQ_RECORD_AUDIO)
                }
                return "pending"
            }
            return if (beginNativeVoiceRecordInternal()) "started" else "error"
        }

        @JavascriptInterface
        fun stopNativeVoiceRecord(): String = stopNativeVoiceRecordInternal()

        @JavascriptInterface
        fun cancelNativeVoiceRecord() {
            cancelNativeVoiceRecordInternal()
        }

        @JavascriptInterface
        fun setWeeklyReminder(enabled: Boolean, dayOfWeek: Int, hour: Int, minute: Int): Boolean {
            if (enabled && Build.VERSION.SDK_INT >= 33 &&
                checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
            ) {
                pendingReminderArgs = intArrayOf(dayOfWeek, hour, minute)
                runOnUiThread {
                    requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), REQ_POST_NOTIF)
                }
                return true
            }
            ReminderScheduler.schedule(this@MainActivity, enabled, dayOfWeek, hour, minute)
            return true
        }

        @JavascriptInterface
        fun canUseBiometric(): Boolean {
            return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                try {
                    val bm = getSystemService(BiometricManager::class.java) ?: return false
                    bm.canAuthenticate() == BiometricManager.BIOMETRIC_SUCCESS
                } catch (_: Exception) {
                    false
                }
            } else {
                false
            }
        }

        @JavascriptInterface
        fun promptBiometricUnlock() {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) {
                runOnUiThread {
                    webView.evaluateJavascript(
                        "window.GlimpseFeatures && window.GlimpseFeatures.onBiometricResult(false);",
                        null
                    )
                }
                return
            }
            runOnUiThread {
                try {
                    val prompt = BiometricPrompt.Builder(this@MainActivity)
                        .setTitle("Unlock Glimpse")
                        .setSubtitle("Use biometrics to open your memory jar")
                        .setNegativeButton("Use PIN", mainExecutor) { _, _ ->
                            webView.evaluateJavascript(
                                "window.GlimpseFeatures && window.GlimpseFeatures.onBiometricResult(false);",
                                null
                            )
                        }
                        .build()
                    prompt.authenticate(
                        CancellationSignal(),
                        mainExecutor,
                        object : BiometricPrompt.AuthenticationCallback() {
                            override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult?) {
                                webView.evaluateJavascript(
                                    "window.GlimpseFeatures && window.GlimpseFeatures.onBiometricResult(true);",
                                    null
                                )
                            }

                            override fun onAuthenticationError(errorCode: Int, errString: CharSequence?) {
                                webView.evaluateJavascript(
                                    "window.GlimpseFeatures && window.GlimpseFeatures.onBiometricResult(false);",
                                    null
                                )
                            }
                        }
                    )
                } catch (_: Exception) {
                    webView.evaluateJavascript(
                        "window.GlimpseFeatures && window.GlimpseFeatures.onBiometricResult(false);",
                        null
                    )
                }
            }
        }
    }

    private companion object {
        val COLOR_SAGE_BG: Int = Color.parseColor("#CFD8D4")
        const val REQ_FILE_CHOOSER = 1001
        const val REQ_SAVE_BACKUP = 1002
        const val REQ_RECORD_AUDIO = 1003
        const val REQ_POST_NOTIF = 1004
        const val TOUCH_SHAKE_SUPPRESS_MS = 650L
    }
}
