package xyz.arcanacompanion.idlearcobserver

import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.os.Build
import android.view.WindowManager
import android.webkit.WebView
import android.widget.Toast
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONObject

class ObserverBridge(
    private val activity: Activity,
    private val webView: WebView,
    private val onStatusUpdate: ((monitoring: Boolean, events: Int, diffs: Int, lastNote: String) -> Unit)? = null,
) {
    private val allowedOrigins = setOf("https://idlearc.com", "https://*.idlearc.com")

    fun attach() {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            return
        }
        WebViewCompat.addWebMessageListener(
            webView,
            "IdleArcNative",
            allowedOrigins
        ) { _, message, _, isMainFrame, replyProxy ->
            if (!isMainFrame) return@addWebMessageListener
            val raw = message.data ?: return@addWebMessageListener
            handleMessage(raw, replyProxy)
        }
    }

    private fun copyText(label: String, text: String): Boolean {
        return runCatching {
            val cm = activity.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            cm.setPrimaryClip(ClipData.newPlainText(label, text))
            true
        }.getOrDefault(false)
    }

    private fun toast(msg: String) {
        activity.runOnUiThread {
            Toast.makeText(activity, msg, Toast.LENGTH_SHORT).show()
        }
    }

    private fun handleMessage(raw: String, replyProxy: JavaScriptReplyProxy) {
        val json = runCatching { JSONObject(raw) }.getOrNull() ?: return
        when (json.optString("type")) {
            "STATUS_UPDATE" -> {
                val monitoring = json.optBoolean("monitoring", false)
                val events = json.optInt("events", 0)
                val diffs = json.optInt("diffs", 0)
                val lastNote = json.optString("lastNote", "")
                activity.runOnUiThread {
                    onStatusUpdate?.invoke(monitoring, events, diffs, lastNote)
                }
            }

            "TOAST" -> {
                val text = json.optString("text", "")
                if (text.isNotBlank()) toast(text)
            }

            "EXPORT_AND_COPY" -> {
                val clipText = json.optString("clipboardText", "")
                val filename = json.optString("filename", "aetherlens-capture.json")
                val mime = json.optString("mime", "application/json")
                val content = json.optString("content", "{}")
                val kb = ((clipText.toByteArray(Charsets.UTF_8).size + 1023) / 1024).coerceAtLeast(1)

                activity.runOnUiThread {
                    val copied = if (clipText.isNotBlank()) copyText("AetherLens Capture", clipText) else false
                    val saved = ExportManager.saveExport(activity, filename, mime, content)

                    val status = when {
                        copied && saved.isSuccess -> "Copied ${kb}KB + saved backup!"
                        copied -> "Copied ${kb}KB to clipboard!"
                        saved.isSuccess -> "Saved backup (clipboard failed)"
                        else -> "Export failed: ${saved.exceptionOrNull()?.message ?: "unknown"}"
                    }
                    Toast.makeText(activity, status, Toast.LENGTH_LONG).show()

                    val reply = JSONObject()
                        .put("type", if (copied) "COPY_OK" else "EXPORT_ERR")
                        .put("bytes", clipText.toByteArray(Charsets.UTF_8).size)
                    replyProxy.postMessage(reply.toString())
                }
            }

            "HEALTH_CHECK" -> {
                val wvVersion = WebViewCompat.getCurrentWebViewPackage(activity)?.versionName ?: "unknown"
                val reply = JSONObject()
                    .put("type", "HEALTH_ACK")
                    .put("version", "0.3.0-perf")
                    .put("androidApi", Build.VERSION.SDK_INT)
                    .put("webViewVersion", wvVersion)
                replyProxy.postMessage(reply.toString())
            }

            "SET_KEEP_SCREEN_ON" -> {
                val enabled = json.optBoolean("enabled", false)
                activity.runOnUiThread {
                    if (enabled) {
                        activity.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                    } else {
                        activity.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                    }
                }
            }

            "OPEN_EXTERNAL" -> {
                val url = json.optString("url", "")
                if (url.startsWith("https://")) {
                    ExternalLinks.openHttps(activity, url)
                }
            }

            "SAVE_EXPORT" -> {
                val filename = json.optString("filename", "aetherlens-export.json")
                val mime = json.optString("mime", "application/json")
                val content = json.optString("content", "{}")
                val res = ExportManager.saveExport(activity, filename, mime, content)
                if (res.isSuccess) {
                    toast("Saved ${res.getOrDefault(filename)}")
                } else {
                    toast("Export error: ${res.exceptionOrNull()?.message ?: "unknown"}")
                }
                val reply = if (res.isSuccess) {
                    JSONObject()
                        .put("type", "EXPORT_OK")
                        .put("filename", res.getOrDefault(filename))
                } else {
                    JSONObject()
                        .put("type", "EXPORT_ERR")
                        .put("error", res.exceptionOrNull()?.message ?: "unknown")
                }
                replyProxy.postMessage(reply.toString())
            }
        }
    }
}
