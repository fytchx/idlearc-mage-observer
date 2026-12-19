package xyz.arcanacompanion.idlearcobserver

import android.Manifest
import android.app.Activity
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.RingtoneManager
import android.os.Build
import android.webkit.WebView
import android.widget.Toast
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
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

    companion object {
        const val CHANNEL_ID_UPGRADE = "aetherlens_upgrade_ping"
        private const val NOTIFICATION_ID_UPGRADE = 4001
    }

    init {
        ensureNotificationChannel()
    }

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

    private fun ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val nm = activity.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        if (nm.getNotificationChannel(CHANNEL_ID_UPGRADE) != null) return
        val channel = NotificationChannel(
            CHANNEL_ID_UPGRADE,
            "Upgrade Ready Alerts",
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = "Chimes when an additional equipment slot becomes ready to upgrade."
            enableVibration(true)
        }
        nm.createNotificationChannel(channel)
    }

    private fun postUpgradeNotification(title: String, body: String) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                activity,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                toast(title)
                return
            }
        }

        val nm = activity.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        val launchIntent = Intent(activity, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val pi = PendingIntent.getActivity(
            activity,
            0,
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)

        val notification = NotificationCompat.Builder(activity, CHANNEL_ID_UPGRADE)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setSound(sound)
            .setAutoCancel(true)
            .setOnlyAlertOnce(false)
            .setContentIntent(pi)
            .build()

        nm.notify(NOTIFICATION_ID_UPGRADE, notification)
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

            "UPGRADE_READY" -> {
                val title = json.optString("title", "Upgrade ready")
                val body = json.optString("body", "An equipment slot can now be upgraded.")
                activity.runOnUiThread {
                    postUpgradeNotification(title, body)
                }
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
