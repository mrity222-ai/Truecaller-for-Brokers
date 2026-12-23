package com.realestate.crm.telephony

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.media.MediaRecorder
import android.os.Build
import androidx.core.content.ContextCompat
import java.io.File

object CallRecorderManager {
    private var recorder: MediaRecorder? = null
    private var currentFilePath: String? = null
    private var isRecording = false

    @Synchronized
    fun startRecording(context: Context): String? {
        if (isRecording) return currentFilePath
        if (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO)
            != PackageManager.PERMISSION_GRANTED
        ) {
            return null
        }

        val dir = File(context.filesDir, "call_recordings")
        if (!dir.exists()) dir.mkdirs()
        val outFile = File(dir, "call_${System.currentTimeMillis()}.m4a")

        val sources = listOf(
            MediaRecorder.AudioSource.VOICE_COMMUNICATION,
            MediaRecorder.AudioSource.MIC
        )

        for (source in sources) {
            try {
                val rec = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    MediaRecorder(context)
                } else {
                    @Suppress("DEPRECATION")
                    MediaRecorder()
                }
                rec.setAudioSource(source)
                rec.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
                rec.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
                rec.setAudioEncodingBitRate(64000)
                rec.setAudioSamplingRate(16000)
                rec.setOutputFile(outFile.absolutePath)
                rec.prepare()
                rec.start()
                recorder = rec
                currentFilePath = outFile.absolutePath
                isRecording = true
                return currentFilePath
            } catch (_: Exception) {
                try {
                    recorder?.release()
                } catch (_: Exception) {
                }
                recorder = null
            }
        }
        return null
    }

    @Synchronized
    fun stopRecording(): String? {
        if (!isRecording) return null
        val path = currentFilePath
        try {
            recorder?.stop()
        } catch (_: Exception) {
        }
        try {
            recorder?.release()
        } catch (_: Exception) {
        }
        recorder = null
        currentFilePath = null
        isRecording = false

        if (path != null) {
            val f = File(path)
            if (f.exists() && f.length() > 1024) {
                return path
            }
        }
        return null
    }
}
