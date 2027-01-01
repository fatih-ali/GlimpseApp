package com.mygratefuljar.app

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Build
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.io.IOException

/**
 * Lightweight pure-Android SQLite + compact disk-backed WebP photo store.
 * - Zero external dependencies, tiny APK footprint
 * - Avoids base64 bloat in WebView RAM & IndexedDB
 * - Automatically deletes replaced/removed photo files (zero orphan waste)
 * - Eligible for Android Auto Backup (glimpse_memories.db + files/memories_media/)
 */
class MemoryStore(private val context: Context) :
    SQLiteOpenHelper(context, DB_NAME, null, DB_VERSION) {

    private val mediaDir: File by lazy {
        File(context.filesDir, MEDIA_DIR_NAME).apply { mkdirs() }
    }

    private val prefs by lazy {
        context.getSharedPreferences(SETTINGS_PREFS, Context.MODE_PRIVATE)
    }

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS $TABLE_MEMORIES (
                id TEXT PRIMARY KEY,
                week INTEGER NOT NULL,
                date TEXT NOT NULL,
                title TEXT NOT NULL,
                text TEXT NOT NULL,
                paper_tone TEXT NOT NULL,
                fold_style TEXT NOT NULL,
                image_file TEXT,
                mood TEXT NOT NULL DEFAULT '',
                audio_file TEXT,
                audio_duration INTEGER NOT NULL DEFAULT 0,
                sealed INTEGER NOT NULL DEFAULT 0,
                created_at INTEGER NOT NULL,
                updated_at INTEGER NOT NULL,
                seed INTEGER NOT NULL
            )
            """.trimIndent()
        )
        db.execSQL(
            "CREATE INDEX IF NOT EXISTS idx_memories_week_created ON $TABLE_MEMORIES(week, created_at)"
        )
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        onCreate(db)
        if (oldVersion < 2) {
            try { db.execSQL("ALTER TABLE $TABLE_MEMORIES ADD COLUMN mood TEXT NOT NULL DEFAULT ''") } catch (_: Exception) {}
            try { db.execSQL("ALTER TABLE $TABLE_MEMORIES ADD COLUMN audio_file TEXT") } catch (_: Exception) {}
            try { db.execSQL("ALTER TABLE $TABLE_MEMORIES ADD COLUMN audio_duration INTEGER NOT NULL DEFAULT 0") } catch (_: Exception) {}
        }
        if (oldVersion < 3) {
            try { db.execSQL("ALTER TABLE $TABLE_MEMORIES ADD COLUMN sealed INTEGER NOT NULL DEFAULT 0") } catch (_: Exception) {}
        }
    }

    @Synchronized
    fun getAllMemoriesJson(): String {
        val arr = JSONArray()
        val db = readableDatabase
        db.rawQuery(
            """
            SELECT id, week, date, title, text, paper_tone, fold_style, image_file, mood, audio_file, audio_duration, sealed, created_at, updated_at, seed
            FROM $TABLE_MEMORIES
            ORDER BY week ASC, created_at ASC
            """.trimIndent(),
            null
        ).use { c ->
            while (c.moveToNext()) {
                val imageFile = if (c.isNull(7)) null else c.getString(7)?.takeIf { it.isNotBlank() }
                val mood = if (c.isNull(8)) "" else c.getString(8) ?: ""
                val audioFile = if (c.isNull(9)) null else c.getString(9)?.takeIf { it.isNotBlank() }
                val audioDur = if (c.isNull(10)) 0 else c.getInt(10)
                val isSealed = !c.isNull(11) && c.getInt(11) != 0
                val obj = JSONObject().apply {
                    put("id", c.getString(0))
                    put("week", c.getInt(1))
                    put("date", c.getString(2))
                    put("title", c.getString(3))
                    put("text", c.getString(4))
                    put("paperTone", c.getString(5))
                    put("foldStyle", c.getString(6))
                    if (imageFile != null && File(mediaDir, sanitizeFileName(imageFile)).exists()) {
                        put("imageDataUrl", "$MEDIA_URL_PREFIX${sanitizeFileName(imageFile)}")
                    } else {
                        put("imageDataUrl", JSONObject.NULL)
                    }
                    put("mood", mood)
                    if (audioFile != null && File(mediaDir, sanitizeFileName(audioFile)).exists()) {
                        put("audioDataUrl", "$MEDIA_URL_PREFIX${sanitizeFileName(audioFile)}")
                        put("audioDuration", audioDur)
                    } else {
                        put("audioDataUrl", JSONObject.NULL)
                        put("audioDuration", 0)
                    }
                    put("sealed", isSealed)
                    put("createdAt", c.getLong(12))
                    put("updatedAt", c.getLong(13))
                    put("seed", c.getInt(14))
                }
                arr.put(obj)
            }
        }
        return arr.toString()
    }

    @Synchronized
    fun putMemoryJson(rawJson: String): String {
        val obj = JSONObject(rawJson)
        val id = obj.optString("id").trim().ifEmpty {
            "mem-${System.currentTimeMillis()}"
        }
        val week = obj.optInt("week", 1).coerceIn(1, 52)
        val date = obj.optString("date", "2027-01-01").ifBlank { "2027-01-01" }
        val title = obj.optString("title", "")
        val text = obj.optString("text", "")
        val paperTone = obj.optString("paperTone", "alabaster").ifBlank { "alabaster" }
        val foldStyle = obj.optString("foldStyle", "folded").ifBlank { "folded" }
        val mood = if (obj.isNull("mood")) "" else obj.optString("mood", "")
        val audioDuration = obj.optInt("audioDuration", 0).coerceIn(0, 60)
        val isSealed = obj.optBoolean("sealed", false)
        val createdAt = obj.optLong("createdAt", System.currentTimeMillis())
        val updatedAt = obj.optLong("updatedAt", System.currentTimeMillis())
        val seed = obj.optInt("seed", 1)

        val incomingImg = if (obj.isNull("imageDataUrl")) null else obj.optString("imageDataUrl", "").takeIf { it.isNotBlank() }
        val existingImgFile = findMediaColumnForId(id, "image_file")

        val nextImgFile: String? = when {
            incomingImg == null -> {
                if (existingImgFile != null) deleteMediaFileQuietly(existingImgFile)
                null
            }
            incomingImg.startsWith(MEDIA_URL_PREFIX) -> {
                val kept = sanitizeFileName(incomingImg.removePrefix(MEDIA_URL_PREFIX))
                if (existingImgFile != null && existingImgFile != kept) {
                    deleteMediaFileQuietly(existingImgFile)
                }
                if (File(mediaDir, kept).exists()) kept else null
            }
            incomingImg.startsWith("data:image/") -> {
                val saved = saveCompactWebpFromDataUrl(id, incomingImg)
                if (saved != null && existingImgFile != null && existingImgFile != saved) {
                    deleteMediaFileQuietly(existingImgFile)
                }
                saved ?: existingImgFile
            }
            else -> existingImgFile
        }

        val incomingAudio = if (obj.isNull("audioDataUrl")) null else obj.optString("audioDataUrl", "").takeIf { it.isNotBlank() }
        val existingAudioFile = findMediaColumnForId(id, "audio_file")

        val nextAudioFile: String? = when {
            incomingAudio == null -> {
                if (existingAudioFile != null) deleteMediaFileQuietly(existingAudioFile)
                null
            }
            incomingAudio.startsWith(MEDIA_URL_PREFIX) -> {
                val kept = sanitizeFileName(incomingAudio.removePrefix(MEDIA_URL_PREFIX))
                if (existingAudioFile != null && existingAudioFile != kept) {
                    deleteMediaFileQuietly(existingAudioFile)
                }
                if (File(mediaDir, kept).exists()) kept else null
            }
            incomingAudio.startsWith("data:audio/") -> {
                val saved = saveAudioFromDataUrl(id, incomingAudio)
                if (saved != null && existingAudioFile != null && existingAudioFile != saved) {
                    deleteMediaFileQuietly(existingAudioFile)
                }
                saved ?: existingAudioFile
            }
            else -> existingAudioFile
        }

        val values = ContentValues().apply {
            put("id", id)
            put("week", week)
            put("date", date)
            put("title", title)
            put("text", text)
            put("paper_tone", paperTone)
            put("fold_style", foldStyle)
            if (nextImgFile != null) put("image_file", nextImgFile) else putNull("image_file")
            put("mood", mood)
            if (nextAudioFile != null) put("audio_file", nextAudioFile) else putNull("audio_file")
            put("audio_duration", if (nextAudioFile != null) audioDuration else 0)
            put("sealed", if (isSealed) 1 else 0)
            put("created_at", createdAt)
            put("updated_at", updatedAt)
            put("seed", seed)
        }

        writableDatabase.insertWithOnConflict(
            TABLE_MEMORIES,
            null,
            values,
            SQLiteDatabase.CONFLICT_REPLACE
        )

        return JSONObject().apply {
            put("id", id)
            put("week", week)
            put("date", date)
            put("title", title)
            put("text", text)
            put("paperTone", paperTone)
            put("foldStyle", foldStyle)
            if (nextImgFile != null) put("imageDataUrl", "$MEDIA_URL_PREFIX$nextImgFile") else put("imageDataUrl", JSONObject.NULL)
            put("mood", mood)
            if (nextAudioFile != null) {
                put("audioDataUrl", "$MEDIA_URL_PREFIX$nextAudioFile")
                put("audioDuration", audioDuration)
            } else {
                put("audioDataUrl", JSONObject.NULL)
                put("audioDuration", 0)
            }
            put("sealed", isSealed)
            put("createdAt", createdAt)
            put("updatedAt", updatedAt)
            put("seed", seed)
        }.toString()
    }

    @Synchronized
    fun deleteMemory(id: String): Boolean {
        val existingImg = findMediaColumnForId(id, "image_file")
        val existingAudio = findMediaColumnForId(id, "audio_file")
        val removed = writableDatabase.delete(TABLE_MEMORIES, "id = ?", arrayOf(id)) > 0
        if (existingImg != null) deleteMediaFileQuietly(existingImg)
        if (existingAudio != null) deleteMediaFileQuietly(existingAudio)
        return removed
    }

    @Synchronized
    fun clearAllMemories(): Boolean {
        writableDatabase.delete(TABLE_MEMORIES, null, null)
        mediaDir.listFiles()?.forEach { f ->
            try { f.delete() } catch (_: Exception) {}
        }
        return true
    }

    @Synchronized
    fun getStorageStatsJson(): String {
        var count = 0
        var photoCount = 0
        var voiceCount = 0
        readableDatabase.rawQuery(
            "SELECT COUNT(*), SUM(CASE WHEN image_file IS NOT NULL AND image_file != '' THEN 1 ELSE 0 END), SUM(CASE WHEN audio_file IS NOT NULL AND audio_file != '' THEN 1 ELSE 0 END) FROM $TABLE_MEMORIES",
            null
        ).use { c ->
            if (c.moveToFirst()) {
                count = c.getInt(0)
                photoCount = if (c.isNull(1)) 0 else c.getInt(1)
                voiceCount = if (c.isNull(2)) 0 else c.getInt(2)
            }
        }
        var totalBytes = 0L
        val dbFile = context.getDatabasePath(DB_NAME)
        if (dbFile.exists()) totalBytes += dbFile.length()
        mediaDir.listFiles()?.forEach { if (it.isFile) totalBytes += it.length() }
        return JSONObject().apply {
            put("count", count)
            put("photoCount", photoCount)
            put("voiceCount", voiceCount)
            put("bytes", totalBytes)
            put("engine", "sqlite")
        }.toString()
    }

    @Synchronized
    fun readMediaDataUrl(fileUrl: String): String {
        val name = sanitizeFileName(fileUrl.removePrefix(MEDIA_URL_PREFIX))
        if (name.isEmpty()) return ""
        val file = File(mediaDir, name)
        if (!file.exists() || !file.isFile) return ""
        return try {
            val bytes = file.readBytes()
            val lower = name.lowercase()
            val mime = when {
                lower.endsWith(".webp") -> "image/webp"
                lower.endsWith(".png") -> "image/png"
                lower.endsWith(".webm") -> "audio/webm"
                lower.endsWith(".m4a") -> "audio/mp4"
                lower.endsWith(".ogg") || lower.endsWith(".opus") -> "audio/ogg"
                lower.endsWith(".mp3") -> "audio/mpeg"
                else -> "image/jpeg"
            }
            "data:$mime;base64,${Base64.encodeToString(bytes, Base64.NO_WRAP)}"
        } catch (_: IOException) {
            ""
        }
    }

    fun loadSettingsJson(): String {
        val obj = JSONObject()
        prefs.getString("ownerName", null)?.takeIf { it.isNotBlank() }?.let { obj.put("ownerName", it) }
        if (prefs.contains("soundEnabled")) obj.put("soundEnabled", prefs.getBoolean("soundEnabled", true))
        prefs.getString("tagText", null)?.takeIf { it.isNotBlank() }?.let { obj.put("tagText", it) }
        if (prefs.contains("yearLocked")) obj.put("yearLocked", prefs.getBoolean("yearLocked", false))
        if (prefs.contains("reminderEnabled")) obj.put("reminderEnabled", prefs.getBoolean("reminderEnabled", false))
        if (prefs.contains("reminderDay")) obj.put("reminderDay", prefs.getInt("reminderDay", 0))
        if (prefs.contains("reminderHour")) obj.put("reminderHour", prefs.getInt("reminderHour", 20))
        if (prefs.contains("reminderMinute")) obj.put("reminderMinute", prefs.getInt("reminderMinute", 0))
        prefs.getString("pinHash", null)?.let { obj.put("pinHash", it) }
        prefs.getString("pinSalt", null)?.let { obj.put("pinSalt", it) }
        if (prefs.contains("biometricEnabled")) obj.put("biometricEnabled", prefs.getBoolean("biometricEnabled", false))
        prefs.getString("bgTheme", null)?.takeIf { it.isNotBlank() }?.let { obj.put("bgTheme", it) }
        prefs.getString("catType", null)?.takeIf { it.isNotBlank() }?.let { obj.put("catType", it) }
        return obj.toString()
    }

    fun saveSettingsJson(rawJson: String) {
        try {
            val obj = JSONObject(rawJson)
            val editor = prefs.edit()
            if (obj.has("ownerName") && !obj.isNull("ownerName")) {
                editor.putString("ownerName", obj.optString("ownerName", "Glimpse").trim())
            }
            if (obj.has("soundEnabled")) {
                editor.putBoolean("soundEnabled", obj.optBoolean("soundEnabled", true))
            }
            if (obj.has("tagText") && !obj.isNull("tagText")) {
                editor.putString("tagText", obj.optString("tagText", "2027 MEMORIES").trim().take(20))
            }
            if (obj.has("yearLocked")) {
                editor.putBoolean("yearLocked", obj.optBoolean("yearLocked", false))
            }
            if (obj.has("reminderEnabled")) {
                editor.putBoolean("reminderEnabled", obj.optBoolean("reminderEnabled", false))
            }
            if (obj.has("reminderDay")) editor.putInt("reminderDay", obj.optInt("reminderDay", 0).coerceIn(0, 6))
            if (obj.has("reminderHour")) editor.putInt("reminderHour", obj.optInt("reminderHour", 20).coerceIn(0, 23))
            if (obj.has("reminderMinute")) editor.putInt("reminderMinute", obj.optInt("reminderMinute", 0).coerceIn(0, 59))
            if (obj.has("pinHash") && !obj.isNull("pinHash")) editor.putString("pinHash", obj.optString("pinHash", ""))
            if (obj.has("pinSalt") && !obj.isNull("pinSalt")) editor.putString("pinSalt", obj.optString("pinSalt", ""))
            if (obj.has("biometricEnabled")) editor.putBoolean("biometricEnabled", obj.optBoolean("biometricEnabled", false))
            if (obj.has("bgTheme") && !obj.isNull("bgTheme")) editor.putString("bgTheme", obj.optString("bgTheme", "studio").trim().take(24))
            if (obj.has("catType") && !obj.isNull("catType")) editor.putString("catType", obj.optString("catType", "black").trim().take(24))
            editor.apply()
        } catch (_: Exception) {
            // ignore malformed JSON
        }
    }

    private fun findMediaColumnForId(id: String, column: String): String? {
        val safeCol = if (column == "audio_file") "audio_file" else "image_file"
        readableDatabase.rawQuery("SELECT $safeCol FROM $TABLE_MEMORIES WHERE id = ? LIMIT 1", arrayOf(id)).use { c ->
            if (c.moveToFirst() && !c.isNull(0)) {
                return c.getString(0)?.takeIf { it.isNotBlank() }?.let(::sanitizeFileName)
            }
        }
        return null
    }

    private fun saveAudioFromDataUrl(id: String, dataUrl: String): String? {
        val commaIdx = dataUrl.indexOf(',')
        if (commaIdx <= 0) return null
        val header = dataUrl.substring(0, commaIdx).lowercase()
        val b64 = dataUrl.substring(commaIdx + 1)
        val rawBytes = try {
            Base64.decode(b64, Base64.DEFAULT)
        } catch (_: IllegalArgumentException) {
            return null
        }
        if (rawBytes.isEmpty() || rawBytes.size > 4_000_000) return null

        val ext = when {
            header.contains("audio/mp4") || header.contains("m4a") || header.contains("aac") -> "m4a"
            header.contains("audio/ogg") || header.contains("opus") -> "ogg"
            header.contains("audio/mpeg") || header.contains("mp3") -> "mp3"
            else -> "webm"
        }
        val safeId = id.replace(Regex("[^a-zA-Z0-9_-]"), "").ifEmpty { "m" }
        val fileName = "${safeId}-voice-${System.currentTimeMillis()}.$ext"
        val outFile = File(mediaDir, fileName)
        return try {
            FileOutputStream(outFile).use { it.write(rawBytes); it.flush() }
            fileName
        } catch (_: IOException) {
            try { outFile.delete() } catch (_: Exception) {}
            null
        }
    }

    private fun saveCompactWebpFromDataUrl(id: String, dataUrl: String): String? {
        val commaIdx = dataUrl.indexOf(',')
        if (commaIdx <= 0) return null
        val b64 = dataUrl.substring(commaIdx + 1)
        val rawBytes = try {
            Base64.decode(b64, Base64.DEFAULT)
        } catch (_: IllegalArgumentException) {
            return null
        }

        val decoded = BitmapFactory.decodeByteArray(rawBytes, 0, rawBytes.size) ?: return null
        val scaled = scaleDownIfNeeded(decoded, MAX_PHOTO_DIM)
        val safeId = id.replace(Regex("[^a-zA-Z0-9_-]"), "").ifEmpty { "m" }
        val fileName = "${safeId}-${System.currentTimeMillis()}.webp"
        val outFile = File(mediaDir, fileName)

        return try {
            FileOutputStream(outFile).use { stream ->
                val fmt = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    Bitmap.CompressFormat.WEBP_LOSSY
                } else {
                    @Suppress("DEPRECATION")
                    Bitmap.CompressFormat.WEBP
                }
                scaled.compress(fmt, WEBP_QUALITY, stream)
                stream.flush()
            }
            if (scaled !== decoded) scaled.recycle()
            decoded.recycle()
            fileName
        } catch (_: IOException) {
            if (scaled !== decoded) scaled.recycle()
            decoded.recycle()
            try { outFile.delete() } catch (_: Exception) {}
            null
        }
    }

    private fun scaleDownIfNeeded(bmp: Bitmap, maxDim: Int): Bitmap {
        val w = bmp.width
        val h = bmp.height
        if (w <= maxDim && h <= maxDim) return bmp
        val ratio = minOf(maxDim.toFloat() / w, maxDim.toFloat() / h)
        val nw = (w * ratio).toInt().coerceAtLeast(1)
        val nh = (h * ratio).toInt().coerceAtLeast(1)
        return Bitmap.createScaledBitmap(bmp, nw, nh, true)
    }

    private fun deleteMediaFileQuietly(fileName: String) {
        val safe = sanitizeFileName(fileName)
        if (safe.isEmpty()) return
        try {
            File(mediaDir, safe).delete()
        } catch (_: Exception) {
            // ignore
        }
    }

    companion object {
        const val DB_NAME = "glimpse_memories.db"
        const val DB_VERSION = 3
        const val TABLE_MEMORIES = "memories"
        const val MEDIA_DIR_NAME = "memories_media"
        const val MEDIA_URL_PREFIX = "${LocalAssetHandler.APP_ORIGIN}/media/"
        private const val SETTINGS_PREFS = "glimpse_settings"
        private const val MAX_PHOTO_DIM = 1080
        private const val WEBP_QUALITY = 76

        fun sanitizeFileName(raw: String): String {
            val base = raw.substringAfterLast('/').substringAfterLast('\\')
            if (base.contains("..") || base.contains('\u0000')) return ""
            return base.replace(Regex("[^a-zA-Z0-9._-]"), "")
        }
    }
}
