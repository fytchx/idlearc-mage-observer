package xyz.arcanacompanion.idlearcobserver

import android.graphics.Color
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.WindowManager
import android.webkit.CookieManager
import android.webkit.WebView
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
    private lateinit var btnPause: TextView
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
        btnPause = findViewById(R.id.btn_pause)
        btnScreen = findViewById(R.id.btn_screen)

        // Keep game strictly inside safe system-bar / cutout / IME bounds (fixes Android 15/16 overlap)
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

        // Wire sleek low-spec native toolbar buttons
        btnPause.setOnClickListener {
            evalUi("togglePause") { pollObserverStatus() }
        }
        findViewById<View>(R.id.btn_labels).setOnClickListener {
            evalUi("readLabels") { pollObserverStatus() }
        }
        findViewById<View>(R.id.btn_export).setOnClickListener {
            evalUi("exportDiscovery") { pollObserverStatus() }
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
        findViewById<View>(R.id.btn_drawer).setOnClickListener {
            evalUi("toggleDrawer") { pollObserverStatus() }
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                webView.evaluateJavascript(
                    "(function(){return !!(window.__idlearcMageObserverBack && window.__idlearcMageObserverBack());})()"
                ) { handled ->
                    if (handled == "true") return@evaluateJavascript
                    AlertDialog.Builder(this@MainActivity)
                        .setTitle("Exit IdleArc Observer?")
                        .setMessage("Active session timers will pause when closed.")
                        .setPositiveButton("Exit") { _, _ -> finish() }
                        .setNegativeButton("Stay", null)
                        .show()
                }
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

    private fun pollObserverStatus() {
        webView.evaluateJavascript(
            "(function(){var u=window.__idlearcMageObserverUI;return u&&u.getState?JSON.stringify(u.getState()):'';})()"
        ) { raw ->
            if (raw.isNullOrBlank() || raw == "null" || raw == "\"\"") {
                statusDot.setBackgroundColor(Color.parseColor("#6e6684"))
                statusText.text = "IDLE · waiting"
                return@evaluateJavascript
            }
            runCatching {
                val unquoted = if (raw.startsWith("\"") && raw.endsWith("\"")) {
                    JSONObject("{\"v\":$raw}").getString("v")
                } else {
                    raw
                }
                val s = JSONObject(unquoted)
                val paused = s.optBoolean("paused", false)
                val detached = s.optBoolean("detached", false)
                val events = s.optInt("events", 0)
                val endpoints = s.optInt("endpoints", 0)

                when {
                    detached -> {
                        statusDot.setBackgroundColor(Color.parseColor("#ef4444"))
                        statusText.text = "DETACHED"
                        btnPause.text = "Off"
                    }
                    paused -> {
                        statusDot.setBackgroundColor(Color.parseColor("#f59e0b"))
                        statusText.text = "PAUSED · $events ev"
                        btnPause.text = "Resume"
                        btnPause.setTextColor(Color.parseColor("#6ee7b7"))
                    }
                    else -> {
                        statusDot.setBackgroundColor(Color.parseColor("#8b5cf6"))
                        statusText.text = "LIVE · $events ev · $endpoints ep"
                        btnPause.text = "Pause"
                        btnPause.setTextColor(Color.parseColor("#fde68a"))
                    }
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
