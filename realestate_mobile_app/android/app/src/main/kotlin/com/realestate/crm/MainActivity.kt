package com.realestate.crm

import android.Manifest
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.media.MediaPlayer
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.ContactsContract
import android.provider.MediaStore
import android.provider.Settings
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import com.realestate.crm.overlay.FloatingWindowService
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterActivity() {
    private val CHANNEL = "com.realestate.crm/native_bridge"
    private var methodChannel: MethodChannel? = null
    private var speechRecognizer: SpeechRecognizer? = null
    private var mediaPlayer: MediaPlayer? = null
    private var callEndedReceiver: BroadcastReceiver? = null
    private var callStartedReceiver: BroadcastReceiver? = null
    private var isContinuousListening = false
    private var activeSpeechLocale = "hi-IN"
    private val speechHandler = Handler(Looper.getMainLooper())

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)

        val channel = MethodChannel(flutterEngine.dartExecutor.binaryMessenger, CHANNEL)
        methodChannel = channel

        registerCallEndedReceiver()

        channel.setMethodCallHandler { call, result ->
            when (call.method) {
                "checkOverlayPermission" -> {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        result.success(Settings.canDrawOverlays(this))
                    } else {
                        result.success(true)
                    }
                }
                "requestOverlayPermission" -> {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(this)) {
                        val intent = Intent(
                            Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                            Uri.parse("package:$packageName")
                        )
                        startActivity(intent)
                        result.success(true)
                    } else {
                        result.success(true)
                    }
                }
                "checkCutCallPermission" -> {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                        val granted = ContextCompat.checkSelfPermission(
                            this, Manifest.permission.ANSWER_PHONE_CALLS
                        ) == PackageManager.PERMISSION_GRANTED
                        result.success(granted)
                    } else {
                        result.success(false)
                    }
                }
                "requestCutCallPermission" -> {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                        val granted = ContextCompat.checkSelfPermission(
                            this, Manifest.permission.ANSWER_PHONE_CALLS
                        ) == PackageManager.PERMISSION_GRANTED
                        if (!granted) {
                            ActivityCompat.requestPermissions(
                                this,
                                arrayOf(Manifest.permission.ANSWER_PHONE_CALLS),
                                2002
                            )
                        }
                        result.success(granted)
                    } else {
                        result.success(false)
                    }
                }
                "showFloatingOverlay" -> {
                    val clientName = call.argument<String>("clientName") ?: "Unknown Contact"
                    val clientStage = call.argument<String>("clientStage") ?: "New Lead"
                    val lastSummary = call.argument<String>("lastSummary") ?: "No past records found"
                    val icebreaker = call.argument<String>("icebreaker") ?: "Ask for current property requirement"
                    val phoneNumber = call.argument<String>("phoneNumber") ?: ""
                    val quotation = call.argument<String>("quotation") ?: "Not quoted"
                    val lastCallDate = call.argument<String>("lastCallDate") ?: "1st Call"
                    val callCount = call.argument<String>("callCount") ?: "0"
                    val category = call.argument<String>("category") ?: "client"

                    val serviceIntent = Intent(this, FloatingWindowService::class.java).apply {
                        action = FloatingWindowService.ACTION_SHOW
                        putExtra(FloatingWindowService.EXTRA_CLIENT_NAME, clientName)
                        putExtra(FloatingWindowService.EXTRA_CLIENT_STAGE, clientStage)
                        putExtra(FloatingWindowService.EXTRA_LAST_SUMMARY, lastSummary)
                        putExtra(FloatingWindowService.EXTRA_ICEBREAKER, icebreaker)
                        putExtra(FloatingWindowService.EXTRA_PHONE_NUMBER, phoneNumber)
                        putExtra(FloatingWindowService.EXTRA_QUOTATION, quotation)
                        putExtra(FloatingWindowService.EXTRA_LAST_CALL_DATE, lastCallDate)
                        putExtra(FloatingWindowService.EXTRA_CALL_COUNT, callCount)
                        putExtra(FloatingWindowService.EXTRA_CATEGORY, category)
                    }

                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        startForegroundService(serviceIntent)
                    } else {
                        startService(serviceIntent)
                    }
                    result.success(true)
                }
                "hideFloatingOverlay" -> {
                    val serviceIntent = Intent(this, FloatingWindowService::class.java).apply {
                        action = FloatingWindowService.ACTION_DISMISS
                    }
                    startService(serviceIntent)
                    result.success(true)
                }
                "startSpeechRecognition" -> {
                    val locale = call.argument<String>("locale") ?: "hi-IN"
                    startNativeSpeechRecognition(locale, result)
                }
                "stopSpeechRecognition" -> {
                    isContinuousListening = false
                    speechHandler.removeCallbacksAndMessages(null)
                    runOnUiThread {
                        try {
                            speechRecognizer?.stopListening()
                        } catch (_: Exception) {
                        }
                        methodChannel?.invokeMethod(
                            "onSpeechResult",
                            mapOf("text" to "", "isFinal" to true)
                        )
                    }
                    result.success(true)
                }
                "consumePendingEndedCall" -> {
                    val prefs = getSharedPreferences("crm_call_prefs", Context.MODE_PRIVATE)
                    val phone = prefs.getString("last_ended_phone", null)
                    val recPath = prefs.getString("last_recorded_path", "") ?: ""
                    val endedAt = prefs.getLong("last_ended_at", 0L)
                    prefs.edit()
                        .remove("last_ended_phone")
                        .remove("last_recorded_path")
                        .remove("last_ended_at")
                        .apply()

                    val isRecent = (System.currentTimeMillis() - endedAt) <= 10 * 60 * 1000L
                    if (!phone.isNullOrBlank() && isRecent) {
                        result.success(mapOf("phoneNumber" to phone, "recordingPath" to recPath))
                    } else {
                        result.success(null)
                    }
                }
                "consumePendingStartedCall" -> {
                    val prefs = getSharedPreferences("crm_call_prefs", Context.MODE_PRIVATE)
                    val phone = prefs.getString("last_started_phone", null)
                    val name = prefs.getString("last_started_name", "") ?: ""
                    val startedAt = prefs.getLong("last_started_at", 0L)
                    prefs.edit()
                        .remove("last_started_phone")
                        .remove("last_started_name")
                        .remove("last_started_at")
                        .apply()

                    val isRecent = (System.currentTimeMillis() - startedAt) <= 10 * 60 * 1000L
                    if (!phone.isNullOrBlank() && isRecent) {
                        result.success(mapOf("phoneNumber" to phone, "contactName" to name))
                    } else {
                        result.success(null)
                    }
                }
                "syncCallerCache" -> {
                    val jsonStr = call.argument<String>("cacheJson") ?: "{}"
                    getSharedPreferences("crm_caller_cache", Context.MODE_PRIVATE)
                        .edit()
                        .putString("cache_json", jsonStr)
                        .apply()
                    result.success(true)
                }
                "findLatestCallRecording" -> {
                    val sinceMs = call.argument<Number>("sinceEpochMs")?.toLong()
                        ?: (System.currentTimeMillis() - 15 * 60 * 1000L)
                    result.success(findLatestRecording(sinceMs))
                }
                "lookupContactName" -> {
                    val phone = call.argument<String>("phoneNumber") ?: ""
                    result.success(lookupContactName(phone))
                }
                "playRecording" -> {
                    val path = call.argument<String>("path") ?: ""
                    playAudioRecording(path, result)
                }
                "stopRecording" -> {
                    stopAudioRecording()
                    result.success(true)
                }
                else -> result.notImplemented()
            }
        }
    }

    private fun registerCallEndedReceiver() {
        if (callEndedReceiver != null) return
        val receiver = object : BroadcastReceiver() {
            override fun onReceive(context: Context?, intent: Intent?) {
                val phone = intent?.getStringExtra("phoneNumber") ?: return
                val recPath = intent.getStringExtra("recordingPath") ?: ""
                if (phone.isNotBlank()) {
                    getSharedPreferences("crm_call_prefs", Context.MODE_PRIVATE)
                        .edit()
                        .remove("last_ended_phone")
                        .remove("last_recorded_path")
                        .remove("last_ended_at")
                        .apply()
                    runOnUiThread {
                        methodChannel?.invokeMethod(
                            "onCallEnded",
                            mapOf("phoneNumber" to phone, "recordingPath" to recPath)
                        )
                    }
                }
            }
        }
        val filter = IntentFilter("com.realestate.crm.CALL_ENDED_EVENT")
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(receiver, filter, Context.RECEIVER_NOT_EXPORTED)
        } else {
            registerReceiver(receiver, filter)
        }
        callEndedReceiver = receiver

        if (callStartedReceiver == null) {
            val startReceiver = object : BroadcastReceiver() {
                override fun onReceive(context: Context?, intent: Intent?) {
                    val phone = intent?.getStringExtra("phoneNumber") ?: return
                    val name = intent.getStringExtra("contactName") ?: ""
                    if (phone.isNotBlank()) {
                        getSharedPreferences("crm_call_prefs", Context.MODE_PRIVATE)
                            .edit()
                            .remove("last_started_phone")
                            .remove("last_started_name")
                            .remove("last_started_at")
                            .apply()
                        runOnUiThread {
                            methodChannel?.invokeMethod(
                                "onCallStarted",
                                mapOf("phoneNumber" to phone, "contactName" to name)
                            )
                        }
                    }
                }
            }
            val startFilter = IntentFilter("com.realestate.crm.CALL_STARTED_EVENT")
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                registerReceiver(startReceiver, startFilter, Context.RECEIVER_NOT_EXPORTED)
            } else {
                registerReceiver(startReceiver, startFilter)
            }
            callStartedReceiver = startReceiver
        }
    }

    private fun buildSpeechIntent(locale: String): Intent {
        return Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, locale)
            putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
            putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
            putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS, 15000L)
            putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 5000L)
            putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 4000L)
        }
    }

    private fun scheduleSpeechRestart(delayMs: Long = 180L) {
        if (!isContinuousListening) return
        speechHandler.removeCallbacksAndMessages(null)
        speechHandler.postDelayed({
            if (!isContinuousListening) return@postDelayed
            try {
                speechRecognizer?.startListening(buildSpeechIntent(activeSpeechLocale))
            } catch (_: Exception) {
            }
        }, delayMs)
    }

    private fun startNativeSpeechRecognition(locale: String, result: MethodChannel.Result) {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
            != PackageManager.PERMISSION_GRANTED
        ) {
            result.error("MIC_PERMISSION_DENIED", "Microphone permission is required", null)
            return
        }
        if (!SpeechRecognizer.isRecognitionAvailable(this)) {
            result.error("STT_UNAVAILABLE", "Speech recognition is not available on this device", null)
            return
        }

        isContinuousListening = true
        activeSpeechLocale = locale
        speechHandler.removeCallbacksAndMessages(null)

        runOnUiThread {
            try {
                speechRecognizer?.destroy()
                val recognizer = SpeechRecognizer.createSpeechRecognizer(this)
                speechRecognizer = recognizer

                recognizer.setRecognitionListener(object : RecognitionListener {
                    override fun onReadyForSpeech(params: Bundle?) {
                        methodChannel?.invokeMethod("onSpeechStatus", mapOf("status" to "listening"))
                    }

                    override fun onBeginningOfSpeech() {}
                    override fun onRmsChanged(rmsdB: Float) {}
                    override fun onBufferReceived(buffer: ByteArray?) {}
                    override fun onEndOfSpeech() {
                        if (!isContinuousListening) {
                            methodChannel?.invokeMethod("onSpeechStatus", mapOf("status" to "processing"))
                        }
                    }

                    override fun onError(error: Int) {
                        if (isContinuousListening && (
                                error == SpeechRecognizer.ERROR_NO_MATCH ||
                                error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT ||
                                error == SpeechRecognizer.ERROR_RECOGNIZER_BUSY
                            )
                        ) {
                            scheduleSpeechRestart(220L)
                            return
                        }
                        isContinuousListening = false
                        val msg = when (error) {
                            SpeechRecognizer.ERROR_AUDIO -> "Audio recording error"
                            SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "Microphone permission denied"
                            SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> "Network timeout for speech"
                            SpeechRecognizer.ERROR_NO_MATCH -> "No speech recognized. Please speak clearly."
                            SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "No speech detected."
                            else -> "Speech recognition error ($error)"
                        }
                        methodChannel?.invokeMethod("onSpeechError", mapOf("error" to msg))
                    }

                    override fun onResults(results: Bundle?) {
                        val matches = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        val text = matches?.firstOrNull() ?: ""
                        methodChannel?.invokeMethod(
                            "onSpeechResult",
                            mapOf(
                                "text" to text,
                                "isFinal" to !isContinuousListening,
                                "isPhraseEnd" to true
                            )
                        )
                        if (isContinuousListening) {
                            scheduleSpeechRestart(150L)
                        }
                    }

                    override fun onPartialResults(partialResults: Bundle?) {
                        val matches = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        val text = matches?.firstOrNull() ?: ""
                        if (text.isNotEmpty()) {
                            methodChannel?.invokeMethod(
                                "onSpeechResult",
                                mapOf(
                                    "text" to text,
                                    "isFinal" to false,
                                    "isPhraseEnd" to false
                                )
                            )
                        }
                    }

                    override fun onEvent(eventType: Int, params: Bundle?) {}
                })

                recognizer.startListening(buildSpeechIntent(locale))
                result.success(true)
            } catch (e: Exception) {
                isContinuousListening = false
                result.error("STT_START_FAILED", e.message ?: "Failed to start speech recognition", null)
            }
        }
    }

    private fun findLatestRecording(sinceEpochMs: Long): Map<String, Any?> {
        val perm = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            Manifest.permission.READ_MEDIA_AUDIO
        } else {
            Manifest.permission.READ_EXTERNAL_STORAGE
        }
        if (ContextCompat.checkSelfPermission(this, perm) != PackageManager.PERMISSION_GRANTED) {
            return mapOf("permissionRequired" to true, "found" to false)
        }

        val audioExts = setOf("m4a", "mp3", "amr", "wav", "3gp", "ogg", "aac")
        var bestFile: java.io.File? = null
        val knownFolders = listOf(
            "/storage/emulated/0/Recordings/Call",
            "/storage/emulated/0/Call",
            "/storage/emulated/0/Recordings",
            "/storage/emulated/0/MIUI/sound_recorder/call_rec",
            "/storage/emulated/0/Music/Recordings/Call Recordings"
        )
        for (folderPath in knownFolders) {
            try {
                val dir = java.io.File(folderPath)
                if (dir.exists() && dir.isDirectory) {
                    val candidate = dir.listFiles()
                        ?.filter { f ->
                            f.isFile &&
                                f.length() > 1024 &&
                                f.lastModified() >= sinceEpochMs &&
                                audioExts.contains(f.extension.lowercase())
                        }
                        ?.maxByOrNull { it.lastModified() }
                    if (candidate != null && (bestFile == null || candidate.lastModified() > bestFile.lastModified())) {
                        bestFile = candidate
                    }
                }
            } catch (_: Exception) {
            }
        }

        if (bestFile != null) {
            return mapOf(
                "permissionRequired" to false,
                "found" to true,
                "displayName" to bestFile.name,
                "path" to bestFile.absolutePath,
                "durationMs" to 0L,
                "dateModifiedMs" to bestFile.lastModified()
            )
        }

        val sinceSeconds = sinceEpochMs / 1000L
        val projection = arrayOf(
            MediaStore.Audio.Media.DISPLAY_NAME,
            MediaStore.Audio.Media.DATA,
            MediaStore.Audio.Media.DURATION,
            MediaStore.Audio.Media.DATE_MODIFIED
        )
        val sortOrder = "${MediaStore.Audio.Media.DATE_MODIFIED} DESC"

        try {
            contentResolver.query(
                MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,
                projection,
                "${MediaStore.Audio.Media.DATE_MODIFIED} >= ?",
                arrayOf(sinceSeconds.toString()),
                sortOrder
            )?.use { cursor ->
                val nameCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.DISPLAY_NAME)
                val dataCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.DATA)
                val durCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.DURATION)
                val modCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.DATE_MODIFIED)

                while (cursor.moveToNext()) {
                    val displayName = cursor.getString(nameCol) ?: ""
                    val path = cursor.getString(dataCol) ?: ""
                    val lower = "$displayName $path".lowercase()
                    val isLikelyRecording = lower.contains("call") ||
                        lower.contains("rec") ||
                        lower.contains("record") ||
                        lower.contains("voice")
                    if (isLikelyRecording) {
                        val modMs = cursor.getLong(modCol) * 1000L
                        return mapOf(
                            "permissionRequired" to false,
                            "found" to true,
                            "displayName" to displayName,
                            "path" to path,
                            "durationMs" to cursor.getLong(durCol),
                            "dateModifiedMs" to modMs
                        )
                    }
                }
            }
        } catch (_: Exception) {
        }

        return mapOf("permissionRequired" to false, "found" to false)
    }

    private fun lookupContactName(phoneNumber: String): String? {
        if (phoneNumber.isBlank() || ContextCompat.checkSelfPermission(
                this, Manifest.permission.READ_CONTACTS
            ) != PackageManager.PERMISSION_GRANTED
        ) {
            return null
        }
        return try {
            val uri = Uri.withAppendedPath(
                ContactsContract.PhoneLookup.CONTENT_FILTER_URI,
                Uri.encode(phoneNumber)
            )
            contentResolver.query(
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

    private fun playAudioRecording(path: String, result: MethodChannel.Result) {
        if (path.isBlank()) {
            result.error("INVALID_PATH", "Recording path is empty", null)
            return
        }
        try {
            stopAudioRecording()
            val player = MediaPlayer().apply {
                setDataSource(path)
                setOnCompletionListener {
                    stopAudioRecording()
                    runOnUiThread {
                        methodChannel?.invokeMethod("onPlaybackEnded", null)
                    }
                }
                prepare()
                start()
            }
            mediaPlayer = player
            result.success(true)
        } catch (e: Exception) {
            stopAudioRecording()
            result.error("PLAYBACK_FAILED", e.message ?: "Could not play recording", null)
        }
    }

    private fun stopAudioRecording() {
        try {
            mediaPlayer?.stop()
        } catch (_: Exception) {
        }
        try {
            mediaPlayer?.release()
        } catch (_: Exception) {
        }
        mediaPlayer = null
    }

    override fun onDestroy() {
        stopAudioRecording()
        isContinuousListening = false
        speechHandler.removeCallbacksAndMessages(null)
        speechRecognizer?.destroy()
        speechRecognizer = null
        callEndedReceiver?.let {
            try {
                unregisterReceiver(it)
            } catch (_: Exception) {
            }
        }
        callEndedReceiver = null
        callStartedReceiver?.let {
            try {
                unregisterReceiver(it)
            } catch (_: Exception) {
            }
        }
        callStartedReceiver = null
        super.onDestroy()
    }
}
