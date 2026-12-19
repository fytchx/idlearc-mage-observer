package xyz.arcanacompanion.idlearcobserver

import android.annotation.SuppressLint
import android.content.Context
import android.view.View
import android.webkit.CookieManager
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature

object WebViewConfigurator {
    private val ALLOWED_ORIGINS = setOf("https://idlearc.com", "https://*.idlearc.com")

    @SuppressLint("SetJavaScriptEnabled")
    fun configure(context: Context, webView: WebView): LocalAssetInterceptor {
        val assetInterceptor = LocalAssetInterceptor(context)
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
            override fun shouldInterceptRequest(
                view: WebView,
                request: WebResourceRequest
            ): WebResourceResponse? {
                return assetInterceptor.intercept(request) ?: super.shouldInterceptRequest(view, request)
            }

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val uri = request.url
                val host = uri.host?.lowercase() ?: return false
                val isTarget = uri.scheme.equals("https", ignoreCase = true) &&
                    (host == "idlearc.com" || host.endsWith(".idlearc.com"))
                if (isTarget) return false
                if (uri.scheme.equals("https", ignoreCase = true)) {
                    ExternalLinks.openHttps(context, uri.toString())
                }
                return true
            }
        }

        // Load bundled collector script only (zero OTA updater / zero external network calls).
        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            val script = runCatching {
                context.assets.open("observer.js").bufferedReader(Charsets.UTF_8).use { it.readText() }
            }.getOrNull()
            if (!script.isNullOrBlank()) {
                WebViewCompat.addDocumentStartJavaScript(webView, script, ALLOWED_ORIGINS)
            }
        }

        return assetInterceptor
    }
}
