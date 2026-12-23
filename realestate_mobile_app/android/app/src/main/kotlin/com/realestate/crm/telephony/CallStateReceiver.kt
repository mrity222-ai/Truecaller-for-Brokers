package com.realestate.crm.telephony

import android.Manifest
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
import androidx.core.content.ContextCompat
import com.realestate.crm.overlay.FloatingWindowService

class CallStateReceiver : BroadcastReceiver() {

    companion object {
        private var lastState = TelephonyManager.CALL_STATE_IDLE
        private var savedNumber: String? = null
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
        if (lastState == state) {
            return
        }

        when (state) {
            TelephonyManager.CALL_STATE_RINGING -> {
                if (!incomingNumber.isNullOrBlank()) {
                    savedNumber = incomingNumber
                    persistAndBroadcastCallStart(context, incomingNumber)
                }
                showOverlayIfPermitted(context, savedNumber ?: "Unknown Caller")
            }
            TelephonyManager.CALL_STATE_OFFHOOK -> {
                if (!incomingNumber.isNullOrBlank()) {
                    savedNumber = incomingNumber
                    persistAndBroadcastCallStart(context, incomingNumber)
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
                }
                savedNumber = null
            }
        }
        lastState = state
    }

    private fun showOverlayIfPermitted(context: Context, phoneNumber: String) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(context)) {
            // Cannot show overlay without permission
            return
        }

        var clientName = lookupContactName(context, phoneNumber) ?: "New Caller ($phoneNumber)"
        var clientStage = "New Lead"
        var lastSummary = "1st call - speak voice note after call to save lead."
        var icebreaker = "Ask budget, preferred location, and unit type."

        try {
            val digits = phoneNumber.replace(Regex("[^0-9]"), "")
            val key = if (digits.length > 10) digits.takeLast(10) else digits
            if (key.isNotEmpty()) {
                val raw = context.getSharedPreferences("crm_caller_cache", Context.MODE_PRIVATE)
                    .getString("cache_json", "{}") ?: "{}"
                val root = org.json.JSONObject(raw)
                val entry = root.optJSONObject(key)
                if (entry != null) {
                    clientName = entry.optString("name", clientName).ifBlank { clientName }
                    clientStage = entry.optString("stage", clientStage).ifBlank { clientStage }
                    lastSummary = entry.optString("lastSummary", lastSummary).ifBlank { lastSummary }
                    icebreaker = entry.optString("icebreaker", icebreaker).ifBlank { icebreaker }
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
