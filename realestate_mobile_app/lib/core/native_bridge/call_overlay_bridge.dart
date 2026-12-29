import 'dart:async';
import 'package:flutter/services.dart';

class SpeechResultEvent {
  final String text;
  final bool isFinal;
  final bool isPhraseEnd;
  const SpeechResultEvent({
    required this.text,
    required this.isFinal,
    this.isPhraseEnd = false,
  });
}

class CallOverlayBridge {
  static const MethodChannel _channel = MethodChannel('com.realestate.crm/native_bridge');
  static bool _initialized = false;

  static final StreamController<Map<String, String>> _callEndedController =
      StreamController<Map<String, String>>.broadcast();
  static final StreamController<Map<String, String>> _callStartedController =
      StreamController<Map<String, String>>.broadcast();
  static final StreamController<SpeechResultEvent> _speechResultController = StreamController<SpeechResultEvent>.broadcast();
  static final StreamController<String> _speechErrorController = StreamController<String>.broadcast();
  static final StreamController<void> _playbackEndedController = StreamController<void>.broadcast();

  static Stream<Map<String, String>> get onCallEndedStream => _callEndedController.stream;
  static Stream<Map<String, String>> get onCallStartedStream => _callStartedController.stream;
  static Stream<SpeechResultEvent> get onSpeechResultStream => _speechResultController.stream;
  static Stream<String> get onSpeechErrorStream => _speechErrorController.stream;
  static Stream<void> get onPlaybackEndedStream => _playbackEndedController.stream;

  static void ensureInitialized() {
    if (_initialized) return;
    _initialized = true;
    _channel.setMethodCallHandler((call) async {
      switch (call.method) {
        case 'onCallStarted':
          final args = call.arguments as Map?;
          final phone = args?['phoneNumber']?.toString() ?? '';
          final name = args?['contactName']?.toString() ?? '';
          if (phone.isNotEmpty) {
            _callStartedController.add({'phoneNumber': phone, 'contactName': name});
          }
          break;
        case 'onCallEnded':
          final args = call.arguments as Map?;
          final phone = args?['phoneNumber']?.toString() ?? '';
          final recPath = args?['recordingPath']?.toString() ?? '';
          if (phone.isNotEmpty) {
            _callEndedController.add({'phoneNumber': phone, 'recordingPath': recPath});
          }
          break;
        case 'onSpeechResult':
          final args = call.arguments as Map?;
          final text = args?['text']?.toString() ?? '';
          final isFinal = args?['isFinal'] == true;
          final isPhraseEnd = args?['isPhraseEnd'] == true;
          _speechResultController.add(
            SpeechResultEvent(text: text, isFinal: isFinal, isPhraseEnd: isPhraseEnd),
          );
          break;
        case 'onSpeechError':
          final args = call.arguments as Map?;
          final err = args?['error']?.toString() ?? 'Speech recognition failed';
          _speechErrorController.add(err);
          break;
        case 'onPlaybackEnded':
          _playbackEndedController.add(null);
          break;
      }
    });
  }

  /// Check if SYSTEM_ALERT_WINDOW (Draw over other apps) permission is granted
  static Future<bool> checkOverlayPermission() async {
    try {
      final bool hasPermission = await _channel.invokeMethod('checkOverlayPermission');
      return hasPermission;
    } on PlatformException catch (e) {
      print('Failed to check overlay permission: ${e.message}');
      return false;
    }
  }

  /// Direct the user to Android Settings to allow Draw Over Other Apps
  static Future<bool> requestOverlayPermission() async {
    try {
      final bool result = await _channel.invokeMethod('requestOverlayPermission');
      return result;
    } on PlatformException catch (e) {
      print('Failed to request overlay permission: ${e.message}');
      return false;
    }
  }

  static Future<bool> checkCutCallPermission() async {
    try {
      final bool hasPermission = await _channel.invokeMethod('checkCutCallPermission');
      return hasPermission;
    } on PlatformException {
      return false;
    }
  }

  static Future<bool> requestCutCallPermission() async {
    try {
      final bool result = await _channel.invokeMethod('requestCutCallPermission');
      return result;
    } on PlatformException {
      return false;
    }
  }

  /// Programmatically trigger the floating card (useful for testing or outgoing calls)
  static Future<void> showFloatingOverlay({
    required String clientName,
    required String clientStage,
    required String lastSummary,
    required String icebreaker,
    String phoneNumber = '',
    String quotation = 'Not quoted',
    String lastCallDate = '1st Call',
    String callCount = '0',
    String category = 'client',
  }) async {
    try {
      await _channel.invokeMethod('showFloatingOverlay', {
        'clientName': clientName,
        'clientStage': clientStage,
        'lastSummary': lastSummary,
        'icebreaker': icebreaker,
        'phoneNumber': phoneNumber,
        'quotation': quotation,
        'lastCallDate': lastCallDate,
        'callCount': callCount,
        'category': category,
      });
    } on PlatformException catch (e) {
      print('Failed to launch floating overlay: ${e.message}');
    }
  }

  /// Dismiss the floating overlay
  static Future<void> hideFloatingOverlay() async {
    try {
      await _channel.invokeMethod('hideFloatingOverlay');
    } on PlatformException catch (e) {
      print('Failed to hide floating overlay: ${e.message}');
    }
  }

  static Future<bool> startSpeechRecognition({String locale = 'hi-IN'}) async {
    ensureInitialized();
    try {
      final ok = await _channel.invokeMethod<bool>('startSpeechRecognition', {'locale': locale});
      return ok ?? false;
    } on PlatformException catch (e) {
      _speechErrorController.add(e.message ?? 'Could not start microphone');
      return false;
    }
  }

  static Future<void> stopSpeechRecognition() async {
    try {
      await _channel.invokeMethod('stopSpeechRecognition');
    } on PlatformException {
      // ignore
    }
  }

  static Future<Map<String, String>?> consumePendingEndedCall() async {
    try {
      final res = await _channel.invokeMethod('consumePendingEndedCall');
      if (res is Map) {
        return {
          'phoneNumber': res['phoneNumber']?.toString() ?? '',
          'recordingPath': res['recordingPath']?.toString() ?? '',
        };
      } else if (res is String && res.isNotEmpty) {
        return {'phoneNumber': res, 'recordingPath': ''};
      }
    } on PlatformException {
      // ignore
    }
    return null;
  }

  static Future<Map<String, String>?> consumePendingStartedCall() async {
    try {
      final res = await _channel.invokeMethod('consumePendingStartedCall');
      if (res is Map) {
        return {
          'phoneNumber': res['phoneNumber']?.toString() ?? '',
          'contactName': res['contactName']?.toString() ?? '',
        };
      }
    } on PlatformException {
      // ignore
    }
    return null;
  }

  static Future<void> syncCallerCache(String cacheJson) async {
    try {
      await _channel.invokeMethod('syncCallerCache', {'cacheJson': cacheJson});
    } on PlatformException {
      // ignore
    }
  }

  static Future<Map<String, dynamic>> findLatestCallRecording({int? sinceEpochMs}) async {
    try {
      final res = await _channel.invokeMethod('findLatestCallRecording', {
        if (sinceEpochMs != null) 'sinceEpochMs': sinceEpochMs,
      });
      if (res is Map) {
        return Map<String, dynamic>.from(res);
      }
    } on PlatformException {
      // ignore
    }
    return {'permissionRequired': false, 'found': false};
  }

  static Future<String?> lookupContactName(String phoneNumber) async {
    try {
      return await _channel.invokeMethod<String?>('lookupContactName', {'phoneNumber': phoneNumber});
    } on PlatformException {
      return null;
    }
  }

  static Future<bool> playRecording(String path) async {
    ensureInitialized();
    try {
      final ok = await _channel.invokeMethod<bool>('playRecording', {'path': path});
      return ok ?? false;
    } on PlatformException {
      return false;
    }
  }

  static Future<void> stopRecording() async {
    try {
      await _channel.invokeMethod('stopRecording');
    } on PlatformException {
      // ignore
    }
  }
}
