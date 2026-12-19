package xyz.arcanacompanion.idlearcobserver

import android.annotation.SuppressLint
import android.content.Context
import android.view.View
import android.webkit.CookieManager
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

object WebViewConfigurator {
    private val ALLOWED_ORIGINS = setOf("https://idlearc.com", "https://*.idlearc.com")
    private const val OTA_URL =
        "https://raw.githubusercontent.com/fytchx/idlearc-mage-observer/main/android/app/src/main/assets/observer.js"

    private fun cachedOverlayFile(context: Context): File = File(context.filesDir, "observer.js")

    /**
     * Silently pulls the latest compiled observer.js in the background so future
     * JS/engine updates apply on next launch without rebuilding or reinstalling the APK.
     */
    fun refreshOverlayAsync(context: Context) {
        Thread {
            runCatching {
                val conn = (URL(OTA_URL).openConnection() as HttpURLConnection).apply {
                    connectTimeout = 4000
                    readTimeout = 4000
                    setRequestProperty("Cache-Control", "no-cache")
                }
                if (conn.responseCode == 200) {
                    val body = conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
                    if (body.length > 1000 && body.contains("__idlearcMageObserverUI")) {
                        cachedOverlayFile(context).writeText(body, Charsets.UTF_8)
                    }
                }
                conn.disconnect()
            }
        }.start()
    }

    @SuppressLint("SetJavaScriptEnabled")
    fun configure(context: Context, webView: WebView) {
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null)

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            @Suppress("DEPRECATION")
            databaseEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            mediaPlaybackRequiresUserGesture = true
            cacheMode = WebSettings.LOAD_DEFAULT
            useWideViewPort = true
            loadWithOverviewMode = true
        }

        CookieManager.getInstance().apply {
            setAcceptCookie(true)
            setAcceptThirdPartyCookies(webView, true)
        }

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val uri = request.url
                val host = uri.host?.lowercase() ?: return false
                val isTarget = uri.scheme.equals("https", ignoreCase = true) &&
                    (host == "idlearc.com" || host.endsWith(".idlearc.com"))
                if (isTarget) return false
                if (uri.scheme.equals("https", ignoreCase = true)) {
                    ExternalLinks.openHttps(context, uri.toString())
                    return true
                }
                return true
            }
        }

        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            val cached = cachedOverlayFile(context)
            val script = runCatching {
                if (cached.exists() && cached.length() > 1000) {
                    cached.readText(Charsets.UTF_8)
                } else {
                    context.assets.open("observer.js").bufferedReader(Charsets.UTF_8).use { it.readText() }
                }
            }.getOrNull()
            if (!script.isNullOrBlank()) {
                WebViewCompat.addDocumentStartJavaScript(webView, script, ALLOWED_ORIGINS)
            }
        }
    }
}
