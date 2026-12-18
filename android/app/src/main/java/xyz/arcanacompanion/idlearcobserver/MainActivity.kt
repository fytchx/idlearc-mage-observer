package xyz.arcanacompanion.idlearcobserver

import android.graphics.Color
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

        // Keep WebView strictly inside safe system-bar / cutout / IME bounds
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
                btnScreen.setTextColor(Color.parseColor("#6ee7b7"))
                btnScreen.setBackgroundColor(Color.parseColor("#162825"))
            } else {
                window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                btnScreen.setTextColor(Color.parseColor("#a49cb8"))
                btnScreen.setBackgroundColor(Color.parseColor("#1a142d"))
            }
        }
        findViewById<View>(R.id.btn_reset).setOnClickListener {
            evalUi("resetSession") { pollObserverStatus() }
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                AlertDialog.Builder(this@MainActivity)
                    .setTitle("Exit IdleArc Observer?")
                    .setMessage("Make sure to tap Export first if you have unsaved monitoring data.")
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
                "Observer not ready yet."
            } else {
                runCatching { JSONObject("{\"v\":$raw}").getString("v") }.getOrDefault(raw)
            }
            val tv = TextView(this).apply {
                this.text = text
                setTextColor(Color.parseColor("#eeeaf6"))
                setBackgroundColor(Color.parseColor("#0d0a18"))
                textSize = 12f
                setPadding(36, 28, 36, 28)
                typeface = android.graphics.Typeface.MONOSPACE
            }
            val scroll = ScrollView(this).apply { addView(tv) }
            AlertDialog.Builder(this)
                .setTitle("Live 6-Axis Diffs & High-Water Marks")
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
                statusDot.setBackgroundColor(Color.parseColor("#6e6684"))
                statusText.text = "IDLE"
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
                    statusDot.setBackgroundColor(Color.parseColor("#34d399"))
                    statusText.text = "REC · $events ev" + if (diffs > 0) " · $diffs Δ" else ""
                    btnMonitor.text = "Stop"
                    btnMonitor.setBackgroundColor(Color.parseColor("#4a1d2a"))
                    btnMonitor.setTextColor(Color.parseColor("#fecaca"))
                } else {
                    statusDot.setBackgroundColor(if (lastNote.startsWith("COPIED")) Color.parseColor("#34d399") else Color.parseColor("#6e6684"))
                    statusText.text = when {
                        lastNote.isNotBlank() -> lastNote
                        events > 0 -> "READY · $events ev"
                        else -> "IDLE"
                    }
                    btnMonitor.text = "Monitor"
                    btnMonitor.setBackgroundColor(Color.parseColor("#2a1c4d"))
                    btnMonitor.setTextColor(Color.parseColor("#eeeaf6"))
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
