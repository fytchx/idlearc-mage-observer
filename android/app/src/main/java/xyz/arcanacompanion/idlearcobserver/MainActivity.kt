package xyz.arcanacompanion.idlearcobserver

import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.WindowManager
import android.webkit.CookieManager
import android.webkit.WebView
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import org.json.JSONObject

class MainActivity : AppCompatActivity() {
    private lateinit var webView: WebView
    private lateinit var bridge: ObserverBridge
    private lateinit var statusDot: View
    private lateinit var statusText: TextView
    private lateinit var btnMonitor: TextView
    private lateinit var btnScreen: TextView

    private val handler = Handler(Looper.getMainLooper())
    private var keepScreenOn = false
    private var active = false

    private val statusPoller = object : Runnable {
        override fun run() {
            if (!active) return
            pollObserverStatus()
            handler.postDelayed(this, 1000L)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        val root = findViewById<View>(R.id.root_container)
        webView = findViewById(R.id.webview)
        statusDot = findViewById(R.id.status_dot)
        statusText = findViewById(R.id.status_text)
        btnMonitor = findViewById(R.id.btn_monitor)
        btnScreen = findViewById(R.id.btn_screen)

        WindowCompat.setDecorFitsSystemWindows(window, true)
        WindowInsetsControllerCompat(window, root).apply {
            isAppearanceLightStatusBars = false
            isAppearanceLightNavigationBars = false
        }
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars()
                    or WindowInsetsCompat.Type.displayCutout()
                    or WindowInsetsCompat.Type.ime()
            )
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            WindowInsetsCompat.CONSUMED
        }

        WebViewConfigurator.configure(this, webView)
        WebViewConfigurator.refreshOverlayAsync(this)
        bridge = ObserverBridge(this, webView)
        bridge.attach()

        btnMonitor.setOnClickListener {
            evalUi("toggleMonitor") { pollObserverStatus() }
        }
        findViewById<View>(R.id.btn_diffs).setOnClickListener {
            showDiffsDialog()
        }
        findViewById<View>(R.id.btn_export).setOnClickListener {
            evalUi("exportAndCopy") { pollObserverStatus() }
        }
        btnScreen.setOnClickListener {
            keepScreenOn = !keepScreenOn
            if (keepScreenOn) {
                window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                btnScreen.setTextColor(Color.parseColor("#a7f3d0"))
                btnScreen.setBackgroundResource(R.drawable.btn_bg_emerald)
            } else {
                window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                btnScreen.setTextColor(Color.parseColor("#a49cb8"))
                btnScreen.setBackgroundResource(R.drawable.btn_bg_dark)
            }
        }
        findViewById<View>(R.id.btn_reset).setOnClickListener {
            evalUi("resetSession") { pollObserverStatus() }
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                AlertDialog.Builder(this@MainActivity)
                    .setTitle("Exit AetherLens?")
                    .setMessage("Export first if you have unsaved session data.")
                    .setPositiveButton("Exit") { _, _ -> finish() }
                    .setNegativeButton("Stay", null)
                    .show()
            }
        })

        if (savedInstanceState == null) {
            webView.loadUrl("https://idlearc.com/app/")
        } else {
            webView.restoreState(savedInstanceState)
        }
    }

    private fun setDotColor(hex: String) {
        val bg = statusDot.background
        if (bg is GradientDrawable) {
            bg.setColor(Color.parseColor(hex))
        } else {
            statusDot.setBackgroundColor(Color.parseColor(hex))
        }
    }

    private fun evalUi(method: String, after: (() -> Unit)? = null) {
        webView.evaluateJavascript(
            "(function(){var u=window.__idlearcMageObserverUI;if(u&&u.$method){u.$method();return true;}return false;})()"
        ) {
            after?.invoke()
        }
    }

    private fun showDiffsDialog() {
        webView.evaluateJavascript(
            "(function(){var u=window.__idlearcMageObserverUI;return u&&u.getSummaryReport?u.getSummaryReport():'';})()"
        ) { raw ->
            val text = if (raw.isNullOrBlank() || raw == "null") {
                "Monitor not initialized yet."
            } else {
                runCatching { JSONObject("{\"v\":$raw}").getString("v") }.getOrDefault(raw)
            }
            val tv = TextView(this).apply {
                this.text = text
                setTextColor(Color.parseColor("#eeeaf6"))
                setBackgroundColor(Color.parseColor("#0c0918"))
                textSize = 12f
                setPadding(36, 28, 36, 28)
                typeface = android.graphics.Typeface.MONOSPACE
            }
            val scroll = ScrollView(this).apply { addView(tv) }
            AlertDialog.Builder(this)
                .setTitle("AetherLens · Live Telemetry")
                .setView(scroll)
                .setPositiveButton("Close", null)
                .show()
        }
    }

    private fun pollObserverStatus() {
        webView.evaluateJavascript(
            "(function(){var u=window.__idlearcMageObserverUI;return u&&u.getState?JSON.stringify(u.getState()):'';})()"
        ) { raw ->
            if (raw.isNullOrBlank() || raw == "null" || raw == "\"\"") {
                setDotColor("#6e6684")
                statusText.text = "READY"
                return@evaluateJavascript
            }
            runCatching {
                val unquoted = if (raw.startsWith("\"") && raw.endsWith("\"")) {
                    JSONObject("{\"v\":$raw}").getString("v")
                } else {
                    raw
                }
                val s = JSONObject(unquoted)
                val monitoring = s.optBoolean("monitoring", false)
                val events = s.optInt("events", 0)
                val diffs = s.optInt("diffs", 0)
                val lastNote = s.optString("lastNote", "")

                if (monitoring) {
                    setDotColor("#34d399")
                    statusText.text = "REC · $events" + if (diffs > 0) " · $diffs Δ" else ""
                    btnMonitor.text = "Stop"
                    btnMonitor.setBackgroundResource(R.drawable.btn_bg_crimson)
                    btnMonitor.setTextColor(Color.parseColor("#fecaca"))
                } else {
                    setDotColor(if (lastNote.startsWith("COPIED")) "#34d399" else "#8b5cf6")
                    statusText.text = when {
                        lastNote.isNotBlank() -> lastNote
                        events > 0 -> "READY · $events"
                        else -> "READY"
                    }
                    btnMonitor.text = "Monitor"
                    btnMonitor.setBackgroundResource(R.drawable.btn_bg_violet)
                    btnMonitor.setTextColor(Color.parseColor("#f5f3ff"))
                }
            }
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
    }

    override fun onPause() {
        active = false
        handler.removeCallbacks(statusPoller)
        super.onPause()
        CookieManager.getInstance().flush()
        webView.onPause()
    }

    override fun onResume() {
        super.onResume()
        webView.onResume()
        active = true
        handler.post(statusPoller)
    }

    override fun onDestroy() {
        active = false
        handler.removeCallbacks(statusPoller)
        CookieManager.getInstance().flush()
        webView.destroy()
        super.onDestroy()
    }
}
