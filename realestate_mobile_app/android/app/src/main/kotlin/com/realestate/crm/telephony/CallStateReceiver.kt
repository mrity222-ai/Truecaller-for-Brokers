package com.realestate.crm.telephony

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.CallLog
import android.provider.ContactsContract
import android.provider.Settings
import android.telephony.TelephonyManager
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.realestate.crm.MainActivity
import com.realestate.crm.overlay.FloatingWindowService

class CallStateReceiver : BroadcastReceiver() {

    companion object {
        private var lastState = TelephonyManager.CALL_STATE_IDLE
        private var savedNumber: String? = null
        private var lastShownNumber: String? = null
    }

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == TelephonyManager.ACTION_PHONE_STATE_CHANGED) {
            val stateStr = intent.getStringExtra(TelephonyManager.EXTRA_STATE)
            val number = intent.getStringExtra(TelephonyManager.EXTRA_INCOMING_NUMBER)

            var state = TelephonyManager.CALL_STATE_IDLE
            if (stateStr == TelephonyManager.EXTRA_STATE_RINGING) {
                state = TelephonyManager.CALL_STATE_RINGING
            } else if (stateStr == TelephonyManager.EXTRA_STATE_OFFHOOK) {
                state = TelephonyManager.CALL_STATE_OFFHOOK
            }

            onCustomCallStateChanged(context, state, number)
        }
    }

    private fun onCustomCallStateChanged(context: Context, state: Int, incomingNumber: String?) {
        val cleanIncoming = incomingNumber?.trim().orEmpty()
        val hasNewNumberForSameState =
            (state == TelephonyManager.CALL_STATE_RINGING || state == TelephonyManager.CALL_STATE_OFFHOOK) &&
            cleanIncoming.isNotEmpty() &&
            cleanIncoming != lastShownNumber

        if (lastState == state && !hasNewNumberForSameState) {
            return
        }

        when (state) {
            TelephonyManager.CALL_STATE_RINGING -> {
                if (cleanIncoming.isNotEmpty()) {
                    savedNumber = cleanIncoming
                    persistAndBroadcastCallStart(context, cleanIncoming)
                }
                var activeNumber = savedNumber?.takeIf { it.isNotBlank() }
                if (activeNumber == null) {
                    activeNumber = getLatestCallLogNumber(context)?.takeIf { it.isNotBlank() }
                    if (activeNumber != null) {
                        savedNumber = activeNumber
                    }
                }
                val displayNumber = activeNumber ?: ""
                lastShownNumber = displayNumber.takeIf { it.isNotBlank() }
                showOverlayIfPermitted(context, displayNumber)
            }
            TelephonyManager.CALL_STATE_OFFHOOK -> {
                if (cleanIncoming.isNotEmpty()) {
                    savedNumber = cleanIncoming
                    persistAndBroadcastCallStart(context, cleanIncoming)
                }
                var activeNumber = savedNumber?.takeIf { it.isNotBlank() }
                if (activeNumber == null) {
                    activeNumber = getLatestCallLogNumber(context)?.takeIf { it.isNotBlank() }
                    if (activeNumber != null) {
                        savedNumber = activeNumber
                    }
                }
                if (!activeNumber.isNullOrBlank() && activeNumber != lastShownNumber) {
                    lastShownNumber = activeNumber
                    showOverlayIfPermitted(context, activeNumber)
                }
                // Call answered or outgoing call started
                val serviceIntent = Intent(context, FloatingWindowService::class.java).apply {
                    action = FloatingWindowService.ACTION_CALL_CONNECTED
                }
                context.startService(serviceIntent)
            }
            TelephonyManager.CALL_STATE_IDLE -> {
                // Call ended
                val serviceIntent = Intent(context, FloatingWindowService::class.java).apply {
                    action = FloatingWindowService.ACTION_CALL_ENDED
                }
                context.startService(serviceIntent)

                var endedPhone = savedNumber ?: ""
                if (endedPhone.isBlank()) {
                    endedPhone = getLatestCallLogNumber(context) ?: ""
                }
                if (endedPhone.isNotBlank()) {
                    context.getSharedPreferences("crm_call_prefs", Context.MODE_PRIVATE)
                        .edit()
                        .putString("last_ended_phone", endedPhone)
                        .putString("last_recorded_path", "")
                        .putLong("last_ended_at", System.currentTimeMillis())
                        .apply()

                    val endedIntent = Intent("com.realestate.crm.CALL_ENDED_EVENT").apply {
                        setPackage(context.packageName)
                        putExtra("phoneNumber", endedPhone)
                        putExtra("recordingPath", "")
                    }
                    context.sendBroadcast(endedIntent)
                    launchVerifyFormActivity(context, endedPhone)
                }
                savedNumber = null
                lastShownNumber = null
            }
        }
        lastState = state
    }

    private fun showOverlayIfPermitted(context: Context, phoneNumber: String) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(context)) {
            // Cannot show overlay without permission
            return
        }

        val contactName = if (phoneNumber.isNotBlank()) lookupContactName(context, phoneNumber) else null
        var clientName = when {
            !contactName.isNullOrBlank() -> contactName
            phoneNumber.isNotBlank() -> "Caller ($phoneNumber)"
            else -> "Incoming Call"
        }
        var clientStage = "New Lead"
        var lastSummary = "1st call - verify details after call ends."
        var icebreaker = "Ask budget, preferred location, and unit type."
        var quotation = "Not quoted"
        var lastCallDate = "1st Call"
        var callCount = "0"
        var category = "client"

        try {
            val digits = phoneNumber.replace(Regex("[^0-9]"), "")
            val key = if (digits.length > 10) digits.takeLast(10) else digits
            if (key.isNotEmpty()) {
                val raw = context.getSharedPreferences("crm_caller_cache", Context.MODE_PRIVATE)
                    .getString("cache_json", "{}") ?: "{}"
                val root = org.json.JSONObject(raw)
                val entry = root.optJSONObject(key)
                if (entry != null) {
                    val cachedName = entry.optString("name", "").trim()
                    if (cachedName.isNotEmpty()) {
                        clientName = cachedName
                    }
                    clientStage = entry.optString("stage", clientStage).ifBlank { clientStage }
                    lastSummary = entry.optString("lastSummary", lastSummary).ifBlank { lastSummary }
                    icebreaker = entry.optString("icebreaker", icebreaker).ifBlank { icebreaker }
                    quotation = entry.optString("quotation", quotation).ifBlank { quotation }
                    lastCallDate = entry.optString("lastCallDate", lastCallDate).ifBlank { lastCallDate }
                    callCount = entry.optString("totalCalls", callCount).ifBlank { callCount }
                    category = entry.optString("category", category).ifBlank { category }
                }
            }
        } catch (_: Exception) {
        }

        val serviceIntent = Intent(context, FloatingWindowService::class.java).apply {
            action = FloatingWindowService.ACTION_SHOW
            putExtra(FloatingWindowService.EXTRA_PHONE_NUMBER, phoneNumber)
            putExtra(FloatingWindowService.EXTRA_CLIENT_NAME, clientName)
            putExtra(FloatingWindowService.EXTRA_CLIENT_STAGE, clientStage)
            putExtra(FloatingWindowService.EXTRA_LAST_SUMMARY, lastSummary)
            putExtra(FloatingWindowService.EXTRA_ICEBREAKER, icebreaker)
            putExtra(FloatingWindowService.EXTRA_QUOTATION, quotation)
            putExtra(FloatingWindowService.EXTRA_LAST_CALL_DATE, lastCallDate)
            putExtra(FloatingWindowService.EXTRA_CALL_COUNT, callCount)
            putExtra(FloatingWindowService.EXTRA_CATEGORY, category)
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            context.startForegroundService(serviceIntent)
        } else {
            context.startService(serviceIntent)
        }
    }

    private fun persistAndBroadcastCallStart(context: Context, phoneNumber: String) {
        val contactName = lookupContactName(context, phoneNumber) ?: ""
        context.getSharedPreferences("crm_call_prefs", Context.MODE_PRIVATE)
            .edit()
            .putString("last_started_phone", phoneNumber)
            .putString("last_started_name", contactName)
            .putLong("last_started_at", System.currentTimeMillis())
            .apply()

        val startedIntent = Intent("com.realestate.crm.CALL_STARTED_EVENT").apply {
            setPackage(context.packageName)
            putExtra("phoneNumber", phoneNumber)
            putExtra("contactName", contactName)
        }
        context.sendBroadcast(startedIntent)
    }

    private fun launchVerifyFormActivity(context: Context, phoneNumber: String) {
        val launchIntent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                Intent.FLAG_ACTIVITY_SINGLE_TOP or
                Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra("openVerifyFormPhone", phoneNumber)
        }

        // Best-effort high-priority notification fallback for lockscreen / restricted devices
        try {
            val channelId = "broker_crm_verify_call_channel"
            val manager = context.getSystemService(NotificationManager::class.java)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && manager != null) {
                val channel = NotificationChannel(
                    channelId,
                    "Verify Call Details",
                    NotificationManager.IMPORTANCE_HIGH
                )
                manager.createNotificationChannel(channel)
            }
            val pendingIntent = PendingIntent.getActivity(
                context,
                1002,
                launchIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val displayName = lookupContactName(context, phoneNumber) ?: phoneNumber
            val notification = NotificationCompat.Builder(context, channelId)
                .setSmallIcon(android.R.drawable.ic_menu_call)
                .setContentTitle("Call ended: $displayName")
                .setContentText("Tap to verify AI remark, quotation & save lead")
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setAutoCancel(true)
                .setContentIntent(pendingIntent)
                .build()
            manager?.notify(1002, notification)
        } catch (_: Exception) {
        }

        // With SYSTEM_ALERT_WINDOW granted, Android allows bringing MainActivity forward on call end
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(context)) {
            try {
                context.startActivity(launchIntent)
            } catch (_: Exception) {
            }
        }
    }

    private fun lookupContactName(context: Context, phoneNumber: String): String? {
        if (phoneNumber.isBlank() || ContextCompat.checkSelfPermission(
                context, Manifest.permission.READ_CONTACTS
            ) != PackageManager.PERMISSION_GRANTED
        ) {
            return null
        }
        return try {
            val uri = Uri.withAppendedPath(
                ContactsContract.PhoneLookup.CONTENT_FILTER_URI,
                Uri.encode(phoneNumber)
            )
            context.contentResolver.query(
                uri,
                arrayOf(ContactsContract.PhoneLookup.DISPLAY_NAME),
                null,
                null,
                null
            )?.use { cursor ->
                if (cursor.moveToFirst()) cursor.getString(0) else null
            }
        } catch (_: Exception) {
            null
        }
    }

    private fun getLatestCallLogNumber(context: Context): String? {
        if (ContextCompat.checkSelfPermission(
                context, Manifest.permission.READ_CALL_LOG
            ) != PackageManager.PERMISSION_GRANTED
        ) {
            return null
        }
        return try {
            context.contentResolver.query(
                CallLog.Calls.CONTENT_URI,
                arrayOf(CallLog.Calls.NUMBER),
                null,
                null,
                "${CallLog.Calls.DATE} DESC"
            )?.use { cursor ->
                if (cursor.moveToFirst()) cursor.getString(0) else null
            }
        } catch (_: Exception) {
            null
        }
    }
}
