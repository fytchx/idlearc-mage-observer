package xyz.arcanacompanion.idlearcobserver

import android.Manifest
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.WindowManager
import android.webkit.CookieManager
import android.webkit.WebView
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat

class MainActivity : AppCompatActivity() {
    private lateinit var webView: WebView
    private lateinit var bridge: ObserverBridge
    private lateinit var assetInterceptor: LocalAssetInterceptor
    private lateinit var statusDot: View
    private lateinit var statusText: TextView
    private lateinit var btnMonitor: TextView
    private lateinit var btnScreen: TextView
    private var keepScreenOn = false
    private var isMonitoring = false

    private val notificationPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { /* Permission result handled gracefully in ObserverBridge */ }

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

        assetInterceptor = WebViewConfigurator.configure(this, webView)

        bridge = ObserverBridge(this, webView) { monitoring, events, shapes, lastNote ->
            applyStatus(monitoring, events, shapes, lastNote)
        }
        bridge.attach()

        requestNotificationPermissionIfNeeded()

        btnMonitor.setOnClickListener { evalUi("toggleMonitor") }
        findViewById<View>(R.id.btn_export).setOnClickListener { evalUi("exportAndCopy") }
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
        findViewById<View>(R.id.btn_reset).setOnClickListener { evalUi("resetSession") }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                AlertDialog.Builder(this@MainActivity)
                    .setTitle("Exit AetherLens?")
                    .setMessage("Export first if you have unsaved capture data.")
                    .setPositiveButton("Exit") { _, _ ->
                        MonitorForegroundService.stop(this@MainActivity)
                        finish()
                    }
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

    private fun requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return
        val granted = ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.POST_NOTIFICATIONS
        ) == PackageManager.PERMISSION_GRANTED
        if (!granted) {
            notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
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

    private fun applyStatus(monitoring: Boolean, events: Int, shapes: Int, lastNote: String) {
        val wasMonitoring = isMonitoring
        isMonitoring = monitoring
        if (monitoring && !wasMonitoring) {
            MonitorForegroundService.start(this)
        } else if (!monitoring && wasMonitoring) {
            MonitorForegroundService.stop(this)
        }

        if (monitoring) {
            setDotColor("#34d399")
            statusText.text = when {
                lastNote.startsWith("UPGRADE ") -> "$lastNote · $events"
                shapes > 0 -> "REC · $events · ${shapes}s"
                else -> "REC · $events"
            }
            btnMonitor.text = "Stop"
            btnMonitor.setBackgroundResource(R.drawable.btn_bg_crimson)
            btnMonitor.setTextColor(Color.parseColor("#fecaca"))
        } else {
            setDotColor(if (lastNote.startsWith("SAVED") || lastNote.startsWith("EXPORTED")) "#34d399" else "#8b5cf6")
            statusText.text = when {
                lastNote.isNotBlank() -> lastNote
                events > 0 -> "READY · $events"
                assetInterceptor.assetCount() > 0 -> "READY · ${assetInterceptor.assetCount()}img"
                else -> "READY"
            }
            btnMonitor.text = "Monitor"
            btnMonitor.setBackgroundResource(R.drawable.btn_bg_violet)
            btnMonitor.setTextColor(Color.parseColor("#f5f3ff"))
        }
    }

    private fun evalUi(method: String) {
        webView.evaluateJavascript(
            "(function(){var u=window.__aetherLensCollectorUI;if(u&&u.$method){u.$method();return true;}return false;})()",
            null
        )
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
    }

    override fun onPause() {
        super.onPause()
        CookieManager.getInstance().flush()
        // Keep WebView ticking passively while monitoring so upgrade-ready pings fire in background.
        if (!isMonitoring) {
            webView.onPause()
        }
    }

    override fun onResume() {
        super.onResume()
        assetInterceptor.reindex()
        webView.onResume()
    }

    override fun onDestroy() {
        MonitorForegroundService.stop(this)
        CookieManager.getInstance().flush()
        webView.destroy()
        super.onDestroy()
    }
}
