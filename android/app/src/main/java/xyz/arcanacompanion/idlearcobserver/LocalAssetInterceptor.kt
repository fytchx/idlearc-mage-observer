package xyz.arcanacompanion.idlearcobserver

import android.content.Context
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import java.io.File
import java.io.FileInputStream
import java.util.Locale

/**
 * Serves preloaded IdleArc image assets from app-external storage:
 *   Android/data/xyz.arcanacompanion.idlearcobserver/files/assets/
 *
 * Keeps the APK tiny while accelerating Flutter Web canvas image loads offline.
 * Needs zero runtime storage permissions on Android 10–16.
 */
class LocalAssetInterceptor(context: Context) {
    private val assetRoot: File? = context.getExternalFilesDir("assets")
    private val byRelPath = HashMap<String, File>()
    private val byBaseName = HashMap<String, File>()

    companion object {
        private val IMAGE_MIMES = mapOf(
            "webp" to "image/webp",
            "png" to "image/png",
            "jpg" to "image/jpeg",
            "jpeg" to "image/jpeg",
            "gif" to "image/gif",
            "svg" to "image/svg+xml",
        )
        private val CORS_HEADERS = mapOf(
            "Access-Control-Allow-Origin" to "*",
            "Cache-Control" to "public, max-age=86400",
        )
    }

    init {
        reindex()
    }

    fun assetCount(): Int = byRelPath.size

    fun reindex() {
        byRelPath.clear()
        byBaseName.clear()
        val root = assetRoot ?: return
        if (!root.exists() || !root.isDirectory) return

        val rootPath = root.absolutePath.trimEnd('/') + "/"
        root.walkTopDown().forEach { file ->
            if (!file.isFile) return@forEach
            val ext = file.extension.lowercase(Locale.US)
            if (ext !in IMAGE_MIMES) return@forEach
            val rel = file.absolutePath.removePrefix(rootPath).replace('\\', '/').lowercase(Locale.US)
            byRelPath[rel] = file
            val base = file.name.lowercase(Locale.US)
            byBaseName.putIfAbsent(base, file)
        }
    }

    fun intercept(request: WebResourceRequest): WebResourceResponse? {
        if (byRelPath.isEmpty()) return null
        val uri = request.url ?: return null
        if (!uri.scheme.equals("https", ignoreCase = true)) return null
        val host = uri.host?.lowercase(Locale.US) ?: return null
        if (host != "idlearc.com" && !host.endsWith(".idlearc.com")) return null

        val path = uri.path?.trimStart('/')?.lowercase(Locale.US) ?: return null
        val ext = path.substringAfterLast('.', "")
        val mime = IMAGE_MIMES[ext] ?: return null

        val file = byRelPath[path]
            ?: byBaseName[path.substringAfterLast('/')]
            ?: return null

        if (!file.exists() || !file.canRead()) return null
        return runCatching {
            WebResourceResponse(mime, null, 200, "OK", CORS_HEADERS, FileInputStream(file))
        }.getOrNull()
    }
}
