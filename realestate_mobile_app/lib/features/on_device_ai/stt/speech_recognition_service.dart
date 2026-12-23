import 'dart:async';
import 'package:permission_handler/permission_handler.dart';
import '../../../core/native_bridge/call_overlay_bridge.dart';

enum RecognitionStatus {
  idle,
  listening,
  processing,
  completed,
  error,
}

class SpeechPreset {
  final String title;
  final String transcript;
  final String simulatedPhoneNumber;
  final String callerName;

  const SpeechPreset({
    required this.title,
    required this.transcript,
    required this.simulatedPhoneNumber,
    required this.callerName,
  });
}

class SpeechRecognitionService {
  static final SpeechRecognitionService instance = SpeechRecognitionService._internal();
  SpeechRecognitionService._internal();

  RecognitionStatus _status = RecognitionStatus.idle;
  RecognitionStatus get status => _status;

  final StreamController<String> _textStreamController = StreamController<String>.broadcast();
  Stream<String> get textStream => _textStreamController.stream;

  final StreamController<String> _errorStreamController = StreamController<String>.broadcast();
  Stream<String> get errorStream => _errorStreamController.stream;

  final StreamController<RecognitionStatus> _statusStreamController = StreamController<RecognitionStatus>.broadcast();
  Stream<RecognitionStatus> get statusStream => _statusStreamController.stream;

  StreamSubscription<SpeechResultEvent>? _resultSub;
  StreamSubscription<String>? _errorSub;
  String _committedTranscript = '';
  String _currentPartial = '';

  static const List<SpeechPreset> sampleRealEstateCalls = [];

  void _setStatus(RecognitionStatus next) {
    _status = next;
    _statusStreamController.add(next);
  }

  Future<bool> startListening({String locale = 'hi-IN'}) async {
    final micStatus = await Permission.microphone.request();
    if (!micStatus.isGranted) {
      _setStatus(RecognitionStatus.error);
      _errorStreamController.add('Microphone permission is required for Voice-to-Text.');
      return false;
    }

    CallOverlayBridge.ensureInitialized();
    await _resultSub?.cancel();
    await _errorSub?.cancel();
    _committedTranscript = '';
    _currentPartial = '';

    _resultSub = CallOverlayBridge.onSpeechResultStream.listen((event) {
      final chunk = event.text.trim();
      if (event.isPhraseEnd) {
        if (chunk.isNotEmpty) {
          _committedTranscript = _committedTranscript.isEmpty ? chunk : '$_committedTranscript $chunk';
        }
        _currentPartial = '';
      } else if (chunk.isNotEmpty) {
        _currentPartial = chunk;
      }

      final combined = _currentPartial.isEmpty
          ? _committedTranscript
          : (_committedTranscript.isEmpty ? _currentPartial : '$_committedTranscript $_currentPartial');
      if (combined.isNotEmpty) {
        _textStreamController.add(combined);
      }
      if (event.isFinal) {
        _setStatus(RecognitionStatus.completed);
      }
    });

    _errorSub = CallOverlayBridge.onSpeechErrorStream.listen((err) {
      _setStatus(RecognitionStatus.error);
      _errorStreamController.add(err);
    });

    _setStatus(RecognitionStatus.listening);
    final started = await CallOverlayBridge.startSpeechRecognition(locale: locale);
    if (!started) {
      _setStatus(RecognitionStatus.error);
    }
    return started;
  }

  Future<void> stopListening() async {
    if (_currentPartial.isNotEmpty) {
      _committedTranscript =
          _committedTranscript.isEmpty ? _currentPartial : '$_committedTranscript $_currentPartial';
      _currentPartial = '';
      _textStreamController.add(_committedTranscript);
    }
    await CallOverlayBridge.stopSpeechRecognition();
    _setStatus(RecognitionStatus.completed);
  }

  Future<void> simulateSpeechRecognition(String fullText) async {
    _setStatus(RecognitionStatus.listening);
    final words = fullText.split(' ');
    String accumulated = '';

    for (int i = 0; i < words.length; i++) {
      await Future.delayed(const Duration(milliseconds: 60));
      accumulated += (i == 0 ? '' : ' ') + words[i];
      _textStreamController.add(accumulated);
    }

    _setStatus(RecognitionStatus.completed);
  }

  void stop() {
    CallOverlayBridge.stopSpeechRecognition();
    _setStatus(RecognitionStatus.idle);
  }
}
