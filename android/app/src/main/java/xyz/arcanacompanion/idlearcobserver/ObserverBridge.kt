package xyz.arcanacompanion.idlearcobserver

import android.app.Activity
import android.os.Build
import android.view.WindowManager
import android.webkit.WebView
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONObject

class ObserverBridge(
    private val activity: Activity,
    private val webView: WebView,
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

    private fun handleMessage(raw: String, replyProxy: JavaScriptReplyProxy) {
        val json = runCatching { JSONObject(raw) }.getOrNull() ?: return
        when (json.optString("type")) {
            "HEALTH_CHECK" -> {
                val wvVersion = WebViewCompat.getCurrentWebViewPackage(activity)?.versionName ?: "unknown"
                val reply = JSONObject()
                    .put("type", "HEALTH_ACK")
                    .put("version", "0.1.0-s3")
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
                val filename = json.optString("filename", "idlearc-export.json")
                val mime = json.optString("mime", "application/json")
                val content = json.optString("content", "{}")
                val res = ExportManager.saveExport(activity, filename, mime, content)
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
