package xyz.arcanacompanion.idlearcobserver

import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.webkit.WebView
import android.widget.Toast
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONObject

class ObserverBridge(
    private val activity: Activity,
    private val webView: WebView,
    private val onStatusUpdate: ((monitoring: Boolean, events: Int, shapes: Int, lastNote: String) -> Unit)? = null,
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
                val shapes = json.optInt("shapes", 0)
                val lastNote = json.optString("lastNote", "")
                activity.runOnUiThread {
                    onStatusUpdate?.invoke(monitoring, events, shapes, lastNote)
                }
            }

            "TOAST" -> {
                val text = json.optString("text", "")
                if (text.isNotBlank()) toast(text)
            }

            "EXPORT_COLLECTOR" -> {
                val clipText = json.optString("clipboardText", "")
                val jsonFilename = json.optString("jsonFilename", "aetherlens-collector.json")
                val jsonContent = json.optString("jsonContent", "{}")
                val mdFilename = json.optString("mdFilename", "aetherlens-collector.md")
                val mdContent = json.optString("mdContent", clipText)
                val totalBytes = jsonContent.toByteArray(Charsets.UTF_8).size
                val kb = ((totalBytes + 1023) / 1024).coerceAtLeast(1)

                activity.runOnUiThread {
                    val copied = if (clipText.isNotBlank()) copyText("AetherLens Collector", clipText) else false
                    val savedJson = ExportManager.saveExport(activity, jsonFilename, "application/json", jsonContent)
                    val savedMd = ExportManager.saveExport(activity, mdFilename, "text/markdown", mdContent)

                    val msg = when {
                        copied && savedJson.isSuccess && savedMd.isSuccess -> "Saved .json + .md (${kb}KB) & copied!"
                        savedJson.isSuccess && savedMd.isSuccess -> "Saved .json + .md (${kb}KB)"
                        copied -> "Copied summary (file save failed)"
                        else -> "Export failed"
                    }
                    Toast.makeText(activity, msg, Toast.LENGTH_LONG).show()

                    val reply = JSONObject()
                        .put("type", if (copied || savedJson.isSuccess) "COPY_OK" else "EXPORT_ERR")
                        .put("bytes", totalBytes)
                    replyProxy.postMessage(reply.toString())
                }
            }
        }
    }
}
