package com.realestate.crm.overlay

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.graphics.PixelFormat
import android.os.Build
import android.os.IBinder
import android.telecom.TelecomManager
import android.view.Gravity
import android.view.LayoutInflater
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.TextView
import android.widget.Toast
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.realestate.crm.R

class FloatingWindowService : Service() {

    private var windowManager: WindowManager? = null
    private var overlayView: View? = null
    private var layoutParams: WindowManager.LayoutParams? = null

    companion object {
        const val ACTION_SHOW = "ACTION_SHOW"
        const val ACTION_CALL_CONNECTED = "ACTION_CALL_CONNECTED"
        const val ACTION_CALL_ENDED = "ACTION_CALL_ENDED"
        const val ACTION_DISMISS = "ACTION_DISMISS"

        const val EXTRA_CLIENT_NAME = "CLIENT_NAME"
        const val EXTRA_CLIENT_STAGE = "CLIENT_STAGE"
        const val EXTRA_LAST_SUMMARY = "LAST_SUMMARY"
        const val EXTRA_ICEBREAKER = "ICEBREAKER"
        const val EXTRA_PHONE_NUMBER = "PHONE_NUMBER"
        const val EXTRA_QUOTATION = "QUOTATION"
        const val EXTRA_LAST_CALL_DATE = "LAST_CALL_DATE"
        const val EXTRA_CALL_COUNT = "CALL_COUNT"
        const val EXTRA_CATEGORY = "CATEGORY"

        var currentCallerNumber: String = ""
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        startForegroundServiceNotification()
        windowManager = getSystemService(Context.WINDOW_SERVICE) as WindowManager
        createOverlayView()
    }

    private fun startForegroundServiceNotification() {
        val channelId = "broker_crm_call_overlay_channel"
        val channelName = "Broker CRM Call Assistant"

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                channelId,
                channelName,
                NotificationManager.IMPORTANCE_LOW
            )
            val manager = getSystemService(NotificationManager::class.java)
            manager?.createNotificationChannel(channel)
        }

        val notification: Notification = NotificationCompat.Builder(this, channelId)
            .setContentTitle("Broker CRM Call Assistant")
            .setContentText("Active call card is ready")
            .setSmallIcon(android.R.drawable.ic_menu_call)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .build()

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(1001, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        } else {
            startForeground(1001, notification)
        }
    }

    private fun createOverlayView() {
        val inflater = getSystemService(Context.LAYOUT_INFLATER_SERVICE) as LayoutInflater
        overlayView = inflater.inflate(R.layout.floating_overlay_card, null)

        val overlayType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            WindowManager.LayoutParams.TYPE_PHONE
        }

        layoutParams = WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            overlayType,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
                WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.CENTER
            y = 0
        }

        setupDragHandling()
        setupListeners()

        try {
            windowManager?.addView(overlayView, layoutParams)
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    private fun setupListeners() {
        overlayView?.findViewById<TextView>(R.id.btnDismiss)?.setOnClickListener {
            stopSelf()
        }
        overlayView?.findViewById<TextView>(R.id.btnHideCard)?.setOnClickListener {
            stopSelf()
        }
        overlayView?.findViewById<TextView>(R.id.btnEndCall)?.setOnClickListener {
            endActiveCall()
        }
    }

    private fun endActiveCall() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) {
            Toast.makeText(this, "Cut Call requires Android 9 or newer", Toast.LENGTH_SHORT).show()
            return
        }
        val hasPerm = ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.ANSWER_PHONE_CALLS
        ) == PackageManager.PERMISSION_GRANTED
        if (!hasPerm) {
            Toast.makeText(
                this,
                "Allow 'Cut call' permission inside Broker CRM Calls tab",
                Toast.LENGTH_LONG
            ).show()
            return
        }
        try {
            val telecom = getSystemService(Context.TELECOM_SERVICE) as? TelecomManager
            val ended = telecom?.endCall() ?: false
            if (!ended) {
                Toast.makeText(this, "Could not end call from overlay", Toast.LENGTH_SHORT).show()
            }
        } catch (e: SecurityException) {
            Toast.makeText(this, "Cut Call permission denied", Toast.LENGTH_SHORT).show()
        } catch (e: Exception) {
            Toast.makeText(this, "Could not end call", Toast.LENGTH_SHORT).show()
        } finally {
            stopSelf()
        }
    }

    private fun setupDragHandling() {
        val dragHandle = overlayView?.findViewById<View>(R.id.viewDragHandle)
        var initialY = 0
        var initialTouchY = 0f

        dragHandle?.setOnTouchListener { _, event ->
            when (event.action) {
                MotionEvent.ACTION_DOWN -> {
                    initialY = layoutParams?.y ?: 0
                    initialTouchY = event.rawY
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    val deltaY = (event.rawY - initialTouchY).toInt()
                    layoutParams?.y = initialY + deltaY
                    try {
                        windowManager?.updateViewLayout(overlayView, layoutParams)
                    } catch (_: Exception) {
                    }
                    true
                }
                else -> false
            }
        }
    }

    private fun formatCallCountBadge(rawCount: String?, category: String): String {
        if (category == "family") return "Family"
        if (category == "not_interested") return "General"
        val n = rawCount?.toIntOrNull() ?: 0
        return when {
            n <= 0 -> "1st Call"
            n == 1 -> "2nd Call"
            n == 2 -> "3rd Call"
            else -> "${n + 1}th Call"
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_DISMISS, ACTION_CALL_ENDED -> {
                stopSelf()
            }
            ACTION_CALL_CONNECTED -> {
                // Keep card visible with refreshed details if already showing
            }
            else -> {
                val name = intent?.getStringExtra(EXTRA_CLIENT_NAME) ?: "Incoming Call"
                val stage = intent?.getStringExtra(EXTRA_CLIENT_STAGE) ?: "New Lead"
                val summary = intent?.getStringExtra(EXTRA_LAST_SUMMARY) ?: "No previous conversation found"
                val icebreaker = intent?.getStringExtra(EXTRA_ICEBREAKER) ?: ""
                val phone = intent?.getStringExtra(EXTRA_PHONE_NUMBER) ?: ""
                val quotation = intent?.getStringExtra(EXTRA_QUOTATION) ?: "Not quoted"
                val lastCallDate = intent?.getStringExtra(EXTRA_LAST_CALL_DATE) ?: "1st Call"
                val rawCount = intent?.getStringExtra(EXTRA_CALL_COUNT)
                val category = intent?.getStringExtra(EXTRA_CATEGORY) ?: "client"

                currentCallerNumber = phone

                overlayView?.findViewById<TextView>(R.id.tvCallerName)?.text = name
                val phoneTv = overlayView?.findViewById<TextView>(R.id.tvCallerPhone)
                phoneTv?.text = phone
                phoneTv?.visibility = if (phone.isNotBlank()) View.VISIBLE else View.GONE

                val stageTv = overlayView?.findViewById<TextView>(R.id.tvStageBadge)
                stageTv?.text = when (category) {
                    "family" -> "Family / Personal"
                    "not_interested" -> "Not Interested"
                    else -> stage
                }
                stageTv?.setTextColor(
                    when (category) {
                        "family" -> Color.parseColor("#1D4ED8")
                        "not_interested" -> Color.parseColor("#4B5563")
                        else -> Color.parseColor("#E65100")
                    }
                )

                overlayView?.findViewById<TextView>(R.id.tvCallCountBadge)?.text =
                    formatCallCountBadge(rawCount, category)
                overlayView?.findViewById<TextView>(R.id.tvQuotation)?.text =
                    if (quotation.isBlank()) "Not quoted" else quotation
                overlayView?.findViewById<TextView>(R.id.tvLastCallDate)?.text =
                    if (lastCallDate.isBlank()) "1st Call" else lastCallDate
                overlayView?.findViewById<TextView>(R.id.tvPastSummary)?.text = summary

                val tipContainer = overlayView?.findViewById<View>(R.id.llIcebreakerContainer)
                if (icebreaker.isBlank()) {
                    tipContainer?.visibility = View.GONE
                } else {
                    tipContainer?.visibility = View.VISIBLE
                    overlayView?.findViewById<TextView>(R.id.tvIcebreaker)?.text = "Tip: $icebreaker"
                }
            }
        }
        return START_NOT_STICKY
    }

    override fun onDestroy() {
        super.onDestroy()
        if (overlayView != null) {
            try {
                windowManager?.removeView(overlayView)
            } catch (e: Exception) {
                e.printStackTrace()
            }
            overlayView = null
        }
    }
}
