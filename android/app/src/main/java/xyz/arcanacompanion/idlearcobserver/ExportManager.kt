package xyz.arcanacompanion.idlearcobserver

import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import androidx.core.content.FileProvider
import java.io.File

object ExportManager {
    private const val SUB_DIR = "Download/IdleArcObserver/"

    fun sanitizeFilename(raw: String): String {
        val cleaned = raw
            .replace(Regex("[^a-zA-Z0-9._-]"), "_")
            .replace(Regex("\\.{2,}"), ".")
            .take(120)
        return cleaned.ifBlank { "aetherlens-collector.json" }
    }

    fun saveExport(context: Context, rawFilename: String, mime: String, content: String): Result<String> {
        val safeName = sanitizeFilename(rawFilename)
        val safeMime = mime.ifBlank { "application/json" }
        val bytes = content.toByteArray(Charsets.UTF_8)

        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            runCatching {
                val values = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, safeName)
                    put(MediaStore.Downloads.MIME_TYPE, safeMime)
                    put(MediaStore.Downloads.RELATIVE_PATH, SUB_DIR)
                    put(MediaStore.Downloads.IS_PENDING, 1)
                }
                val resolver = context.contentResolver
                val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                    ?: error("Failed to create MediaStore download entry")
                resolver.openOutputStream(uri)?.use { it.write(bytes) }
                    ?: error("Failed to open output stream")
                values.clear()
                values.put(MediaStore.Downloads.IS_PENDING, 0)
                resolver.update(uri, values, null, null)
                "$SUB_DIR$safeName"
            }
        } else {
            runCatching {
                val dir = context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS)
                    ?: context.filesDir
                val file = File(dir, safeName)
                file.writeBytes(bytes)
                val uri = FileProvider.getUriForFile(
                    context,
                    "${context.packageName}.fileprovider",
                    file
                )
                val share = Intent(Intent.ACTION_SEND).apply {
                    type = safeMime
                    putExtra(Intent.EXTRA_STREAM, uri)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                context.startActivity(Intent.createChooser(share, "Export $safeName").apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                })
                file.absolutePath
            }
        }
    }
}
