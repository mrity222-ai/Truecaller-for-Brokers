import 'dart:async';
import 'dart:io';
import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:permission_handler/permission_handler.dart';
import '../../../core/database/app_database.dart';
import '../../../core/database/models/interaction_log_entity.dart';
import '../../../core/native_bridge/call_overlay_bridge.dart';
import '../../../core/network/api_client.dart';
import '../../../core/services/auth_service.dart';
import '../../../core/services/settings_service.dart';
import '../../../core/theme/app_theme.dart';
import '../../on_device_ai/stt/speech_recognition_service.dart';
import '../../on_device_ai/nlp/entity_extractor.dart';

class PostCallReviewDialog extends StatefulWidget {
  final String phoneNumber;
  final String initialName;
  final String suggestedSummary;
  final String suggestedActionable;
  final double suggestedBudgetInr;
  final String suggestedUnitType;
  final String suggestedLocation;
  final String suggestedStageId;
  final DateTime? suggestedFollowUpDate;
  final String suggestedRecordingPath;
  final bool aiPrefilled;
  final bool isFromCallEnd;
  final VoidCallback? onSaved;

  const PostCallReviewDialog({
    super.key,
    required this.phoneNumber,
    this.initialName = '',
    this.suggestedSummary = '',
    this.suggestedActionable = '',
    this.suggestedBudgetInr = 0,
    this.suggestedUnitType = '',
    this.suggestedLocation = '',
    this.suggestedStageId = '',
    this.suggestedFollowUpDate,
    this.suggestedRecordingPath = '',
    this.aiPrefilled = false,
    this.isFromCallEnd = false,
    this.onSaved,
  });

  static Future<void> show(
    BuildContext context, {
    required String phoneNumber,
    String initialName = '',
    String suggestedSummary = '',
    String suggestedActionable = '',
    double suggestedBudgetInr = 0,
    String suggestedUnitType = '',
    String suggestedLocation = '',
    String suggestedStageId = '',
    DateTime? suggestedFollowUpDate,
    String suggestedRecordingPath = '',
    bool aiPrefilled = false,
    bool isFromCallEnd = false,
    VoidCallback? onSaved,
  }) {
    return showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => PostCallReviewDialog(
        phoneNumber: phoneNumber,
        initialName: initialName,
        suggestedSummary: suggestedSummary,
        suggestedActionable: suggestedActionable,
        suggestedBudgetInr: suggestedBudgetInr,
        suggestedUnitType: suggestedUnitType,
        suggestedLocation: suggestedLocation,
        suggestedStageId: suggestedStageId,
        suggestedFollowUpDate: suggestedFollowUpDate,
        suggestedRecordingPath: suggestedRecordingPath,
        aiPrefilled: aiPrefilled,
        isFromCallEnd: isFromCallEnd,
        onSaved: onSaved,
      ),
    );
  }

  @override
  State<PostCallReviewDialog> createState() => _PostCallReviewDialogState();
}

class _PostCallReviewDialogState extends State<PostCallReviewDialog> {
  late TextEditingController _nameController;
  late TextEditingController _summaryController;
  late TextEditingController _actionController;
  late TextEditingController _budgetController;
  late TextEditingController _locationController;

  String _selectedCategory = 'client'; // 'client', 'family', 'not_interested'
  String _selectedStageId = 'site_visit_scheduled';
  String _selectedInventoryType = '3BHK';
  DateTime? _selectedFollowUpDate;
  bool _isSaving = false;
  bool _isListening = false;
  String _speechLocale = 'hi-IN';
  String _liveTranscript = '';
  String? _speechError;
  StreamSubscription<String>? _textSub;
  StreamSubscription<RecognitionStatus>? _statusSub;
  StreamSubscription<String>? _errorSub;
  StreamSubscription<void>? _playbackEndedSub;
  List<InteractionLogEntity> _pastLogs = [];
  Map<String, dynamic>? _detectedRecording;
  bool _recordingPermRequired = false;
  bool _recordingAttached = false;
  bool _isPlayingRecording = false;
  bool _isAiSummarizing = false;
  bool _autoAiTriggered = false;
  String? _aiSummaryBadge;

  @override
  void initState() {
    super.initState();
    _nameController = TextEditingController(text: widget.initialName);
    _summaryController = TextEditingController(text: widget.suggestedSummary);
    _actionController = TextEditingController(text: widget.suggestedActionable);
    _budgetController = TextEditingController();
    _locationController = TextEditingController();
    _selectedFollowUpDate = DateTime.now().add(const Duration(days: 2));
    _selectedCategory = AppDatabase.instance.getContactCategory(widget.phoneNumber);

    // Try finding existing client data
    final existing = AppDatabase.instance.getLeadByPhone(widget.phoneNumber);
    if (existing != null) {
      _nameController.text = existing.name;
      _selectedStageId = existing.currentStageId;
      _budgetController.text = existing.budgetInr > 0 ? (existing.budgetInr / 100000).toStringAsFixed(0) : '';
      _locationController.text = existing.preferredLocation == 'Not Specified' ? '' : existing.preferredLocation;
      _selectedInventoryType = existing.inventoryType;
      _pastLogs = AppDatabase.instance.getLogsForLead(existing.id);

      // Preserve & pre-fill saved summary, next action, and follow-up date when reopening
      final savedFollowUp = AppDatabase.instance.getNextFollowUpDate(existing);
      if (savedFollowUp != null) {
        _selectedFollowUpDate = savedFollowUp;
      }
      if (_summaryController.text.trim().isEmpty && _pastLogs.isNotEmpty) {
        final latestSummary = _pastLogs.first.hindiSummary.trim();
        if (latestSummary.isNotEmpty) _summaryController.text = latestSummary;
      }
      if (_actionController.text.trim().isEmpty && _pastLogs.isNotEmpty) {
        final latestAction = _pastLogs.first.actionItem.trim();
        if (latestAction.isNotEmpty) _actionController.text = latestAction;
      }
      final savedRecPath = existing.customFieldsData['lastRecordingPath']?.toString().trim() ?? '';
      // Apply draft AI suggestions on top of existing data (user still verifies before saving!)
      if (widget.initialName.trim().isNotEmpty && _nameController.text.trim().startsWith('Caller (')) {
        _nameController.text = widget.initialName.trim();
      }
      if (widget.suggestedBudgetInr > 0) {
        _budgetController.text = (widget.suggestedBudgetInr / 100000).toStringAsFixed(0);
      }
      if (widget.suggestedUnitType.trim().isNotEmpty) {
        _selectedInventoryType = widget.suggestedUnitType.trim();
      }
      if (widget.suggestedLocation.trim().isNotEmpty) {
        _locationController.text = widget.suggestedLocation.trim();
      }
      if (widget.suggestedStageId.trim().isNotEmpty) {
        _selectedStageId = widget.suggestedStageId.trim();
      }
      if (widget.suggestedFollowUpDate != null) {
        _selectedFollowUpDate = widget.suggestedFollowUpDate;
      }
      if (widget.aiPrefilled) {
        _aiSummaryBadge = 'AI filled — please verify before saving';
      }
      if (savedRecPath.isNotEmpty) {
        final recFile = File(savedRecPath);
        if (recFile.existsSync()) {
          _detectedRecording = {
            'found': true,
            'path': savedRecPath,
            'displayName': recFile.uri.pathSegments.last,
            'durationMs': 0,
            'isSaved': true,
          };
        }
      }
    } else {
      if (widget.suggestedBudgetInr > 0) {
        _budgetController.text = (widget.suggestedBudgetInr / 100000).toStringAsFixed(0);
      }
      if (widget.suggestedUnitType.trim().isNotEmpty) {
        _selectedInventoryType = widget.suggestedUnitType.trim();
      }
      if (widget.suggestedLocation.trim().isNotEmpty) {
        _locationController.text = widget.suggestedLocation.trim();
      }
      if (widget.suggestedStageId.trim().isNotEmpty) {
        _selectedStageId = widget.suggestedStageId.trim();
      }
      if (widget.suggestedFollowUpDate != null) {
        _selectedFollowUpDate = widget.suggestedFollowUpDate;
      }
      if (widget.aiPrefilled) {
        _aiSummaryBadge = 'AI filled — please verify before saving';
      }
    }

    if (widget.suggestedRecordingPath.trim().isNotEmpty) {
      final recFile = File(widget.suggestedRecordingPath.trim());
      if (recFile.existsSync()) {
        _detectedRecording = {
          'found': true,
          'path': widget.suggestedRecordingPath.trim(),
          'displayName': recFile.uri.pathSegments.last,
          'durationMs': 0,
          'isSaved': false,
        };
      }
    }

    _textSub = SpeechRecognitionService.instance.textStream.listen((text) {
      if (!mounted) return;
      setState(() {
        _liveTranscript = text;
        _speechError = null;
      });
    });

    _statusSub = SpeechRecognitionService.instance.statusStream.listen((status) {
      if (!mounted) return;
      if (status == RecognitionStatus.completed && _liveTranscript.trim().isNotEmpty) {
        _applyExtractedTranscript(_liveTranscript);
      }
      setState(() {
        _isListening = status == RecognitionStatus.listening;
      });
    });

    _errorSub = SpeechRecognitionService.instance.errorStream.listen((err) {
      if (!mounted) return;
      setState(() {
        _isListening = false;
        _speechError = err;
      });
    });

    _playbackEndedSub = CallOverlayBridge.onPlaybackEndedStream.listen((_) {
      if (!mounted) return;
      setState(() => _isPlayingRecording = false);
    });

    _resolveContactNameIfEmpty();
    _scanForCallRecording();
  }

  Future<void> _resolveContactNameIfEmpty() async {
    if (_nameController.text.trim().isNotEmpty || widget.phoneNumber.trim().isEmpty) return;
    final contactName = await CallOverlayBridge.lookupContactName(widget.phoneNumber);
    if (!mounted || contactName == null || contactName.trim().isEmpty) return;
    if (_nameController.text.trim().isEmpty) {
      setState(() {
        _nameController.text = contactName.trim();
      });
    }
  }

  Future<void> _toggleRecordingPlayback() async {
    final path = _detectedRecording?['path']?.toString() ?? '';
    if (path.isEmpty) return;
    if (_isPlayingRecording) {
      await CallOverlayBridge.stopRecording();
      if (mounted) setState(() => _isPlayingRecording = false);
    } else {
      final started = await CallOverlayBridge.playRecording(path);
      if (mounted) setState(() => _isPlayingRecording = started);
    }
  }

  Future<void> _summarizeDetectedRecording() async {
    final path = _detectedRecording?['path']?.toString() ?? '';
    if (path.isEmpty || _isAiSummarizing) return;
    if (!SettingsService.instance.current.cloudAiConsent) {
      setState(() => _speechError = 'Cloud AI consent is OFF in Settings. Enable it with client consent to run AI Summary.');
      return;
    }
    setState(() {
      _isAiSummarizing = true;
      _speechError = null;
    });
    try {
      final draft = await AppDatabase.instance.analyzeRecordedCallDraft(
        phoneNumber: widget.phoneNumber,
        recordingPath: path,
        contactName: _nameController.text.trim(),
      );
      if (!mounted) return;
      if (draft != null) {
        final aiUnit = draft['unitType']?.toString().trim() ?? '';
        String resolvedUnit = _selectedInventoryType;
        if (aiUnit.isNotEmpty) {
          resolvedUnit = await AppDatabase.instance.addPropertyType(aiUnit);
        }
        if (!mounted) return;
        setState(() {
          final aiName = draft['clientName']?.toString().trim() ?? '';
          if (aiName.isNotEmpty) _nameController.text = aiName;
          final aiStage = draft['stageId']?.toString().trim() ?? '';
          if (aiStage.isNotEmpty) _selectedStageId = aiStage;
          final aiBudget = (draft['budgetInr'] as num?)?.toDouble() ?? 0;
          if (aiBudget > 0) _budgetController.text = (aiBudget / 100000).toStringAsFixed(0);
          final aiLoc = draft['preferredLocation']?.toString().trim() ?? '';
          if (aiLoc.isNotEmpty) _locationController.text = aiLoc;
          _selectedInventoryType = resolvedUnit;
          final aiRemark = draft['smartRemark']?.toString().trim() ?? '';
          if (aiRemark.isNotEmpty) _summaryController.text = aiRemark;
          final aiAction = draft['actionItem']?.toString().trim() ?? '';
          if (aiAction.isNotEmpty) _actionController.text = aiAction;
          if (draft['followUpDate'] is DateTime) {
            _selectedFollowUpDate = draft['followUpDate'] as DateTime;
          }
          _aiSummaryBadge = draft['aiMode'] == 'disabled'
              ? 'Cloud AI disabled by admin'
              : 'AI filled — please verify before saving';
        });
      } else {
        setState(() => _speechError = 'Could not summarize recording. Check server connection.');
      }
    } finally {
      if (mounted) setState(() => _isAiSummarizing = false);
    }
  }

  Future<void> _scanForCallRecording() async {
    final sinceMs = DateTime.now().subtract(const Duration(minutes: 15)).millisecondsSinceEpoch;
    final res = await CallOverlayBridge.findLatestCallRecording(sinceEpochMs: sinceMs);
    if (!mounted) return;
    Map<String, dynamic>? found = res['found'] == true ? res : null;
    bool usedSavedFallback = false;

    if (found == null) {
      final existing = AppDatabase.instance.getLeadByPhone(widget.phoneNumber);
      final savedPath = existing?.customFieldsData['lastRecordingPath']?.toString().trim() ?? '';
      if (savedPath.isNotEmpty) {
        final f = File(savedPath);
        if (await f.exists()) {
          found = {
            'found': true,
            'path': savedPath,
            'displayName': f.uri.pathSegments.last,
            'durationMs': 0,
            'isSaved': true,
          };
          usedSavedFallback = true;
        }
      }
    }

    if (!mounted) return;
    setState(() {
      _recordingPermRequired = res['permissionRequired'] == true && found == null;
      _detectedRecording = found;
    });

    if (found != null &&
        !usedSavedFallback &&
        !_autoAiTriggered &&
        !_isAiSummarizing &&
        AuthService.instance.isLoggedIn &&
        SettingsService.instance.current.cloudAiConsent &&
        (_summaryController.text.trim().isEmpty ||
            _summaryController.text.trim().startsWith('Auto-saved') ||
            _summaryController.text.trim().startsWith('Auto-logged'))) {
      _autoAiTriggered = true;
      await _summarizeDetectedRecording();
    }
  }

  Future<void> _requestRecordingPermission() async {
    await Permission.audio.request();
    await Permission.storage.request();
    await _scanForCallRecording();
  }

  String _formatDurationMs(dynamic msRaw) {
    final totalSec = ((msRaw as num?)?.toInt() ?? 0) ~/ 1000;
    final mins = (totalSec ~/ 60).toString().padLeft(2, '0');
    final secs = (totalSec % 60).toString().padLeft(2, '0');
    return '$mins:$secs';
  }

  void _attachRecordingNote() {
    final rec = _detectedRecording;
    if (rec == null) return;
    final name = rec['displayName']?.toString() ?? 'Recording';
    final dur = _formatDurationMs(rec['durationMs']);
    final tag = 'Call Recording: $name ($dur)';
    setState(() {
      final existingText = _summaryController.text.trim();
      _summaryController.text = existingText.isEmpty ? tag : '$existingText\n$tag';
      _recordingAttached = true;
    });
  }

  Future<void> _applyExtractedTranscript(String transcript) async {
    final extracted = EntityExtractor.extract(
      transcript,
      customLocalities: AppDatabase.instance.getCustomLocalities(),
    );
    String resolvedUnitType = _selectedInventoryType;
    if (extracted.unitType.trim().isNotEmpty) {
      resolvedUnitType = await AppDatabase.instance.addPropertyType(extracted.unitType);
    }
    if (!mounted) return;
    setState(() {
      if (extracted.budgetInr > 0) {
        _budgetController.text = (extracted.budgetInr / 100000).toStringAsFixed(0);
      }
      if (extracted.preferredLocation.isNotEmpty && extracted.preferredLocation != 'Not Specified') {
        _locationController.text = extracted.preferredLocation;
      }
      _selectedInventoryType = resolvedUnitType;
      final stageIds = AppDatabase.instance.getAllStages().map((s) => s.id).toSet();
      if (stageIds.contains(extracted.inferredStageId)) {
        _selectedStageId = extracted.inferredStageId;
      }
      if (extracted.summary.isNotEmpty) {
        _summaryController.text = extracted.summary;
      }
      if (extracted.actionable.isNotEmpty) {
        _actionController.text = extracted.actionable;
      }
      if (extracted.suggestedFollowUpDate != null) {
        _selectedFollowUpDate = extracted.suggestedFollowUpDate;
      }
      _aiSummaryBadge = 'Smart Auto-Summary';
    });

    if (!AuthService.instance.isLoggedIn) return;
    setState(() => _isAiSummarizing = true);
    try {
      final res = await ApiClient.instance.post('/api/v1/broker/ai/summarize-call', data: {
        'transcript': transcript,
        'existingLeadName': _nameController.text.trim(),
        'existingStage': _selectedStageId,
        'pastRemarks': _pastLogs.take(3).map((l) => l.hindiSummary).where((s) => s.isNotEmpty).join(' | '),
      });
      if (!mounted || res.data is! Map) return;
      final ai = Map<String, dynamic>.from(res.data as Map);

      final aiUnitType = ai['unitType']?.toString().trim() ?? '';
      String mergedUnitType = resolvedUnitType;
      if (aiUnitType.isNotEmpty) {
        mergedUnitType = await AppDatabase.instance.addPropertyType(aiUnitType);
      }
      if (!mounted) return;

      setState(() {
        final aiName = ai['clientName']?.toString().trim() ?? '';
        if (aiName.isNotEmpty && _nameController.text.trim().isEmpty) {
          _nameController.text = aiName;
        }
        final aiBudget = (ai['budgetInr'] as num?)?.toDouble() ?? 0;
        if (aiBudget > 0) {
          _budgetController.text = (aiBudget / 100000).toStringAsFixed(0);
        }
        final aiLoc = ai['preferredLocation']?.toString().trim() ?? '';
        if (aiLoc.isNotEmpty) {
          _locationController.text = aiLoc;
        }
        _selectedInventoryType = mergedUnitType;

        final aiStage = ai['stageId']?.toString().trim() ?? '';
        final stageIds = AppDatabase.instance.getAllStages().map((s) => s.id).toSet();
        if (stageIds.contains(aiStage)) {
          _selectedStageId = aiStage;
        }
        final aiRemark = ai['smartRemark']?.toString().trim() ?? '';
        if (aiRemark.isNotEmpty) {
          _summaryController.text = aiRemark;
        }
        final aiAction = ai['actionItem']?.toString().trim() ?? '';
        if (aiAction.isNotEmpty) {
          _actionController.text = aiAction;
        }
        final aiDate = DateTime.tryParse(ai['followUpDate']?.toString() ?? '');
        if (aiDate != null) {
          _selectedFollowUpDate = aiDate;
        }
        _aiSummaryBadge = ai['aiMode'] == 'gemini' ? 'AI Cloud Summary' : 'Smart Auto-Summary';
      });
    } catch (_) {
      // Offline or backend unavailable: instant on-device extraction already applied
    } finally {
      if (mounted) setState(() => _isAiSummarizing = false);
    }
  }

  Future<void> _promptCustomPropertyType() async {
    final ctrl = TextEditingController();
    final created = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Add Property Type', style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
        content: TextField(
          controller: ctrl,
          autofocus: true,
          decoration: const InputDecoration(
            labelText: 'Property Type',
            border: OutlineInputBorder(),
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
          ElevatedButton(
            onPressed: () => Navigator.pop(ctx, ctrl.text.trim()),
            child: const Text('Add'),
          ),
        ],
      ),
    );
    ctrl.dispose();
    if (created != null && created.isNotEmpty) {
      final saved = await AppDatabase.instance.addPropertyType(created);
      if (mounted) setState(() => _selectedInventoryType = saved);
    }
  }

  Future<void> _toggleVoiceNote() async {
    if (_isListening) {
      await SpeechRecognitionService.instance.stopListening();
      if (_liveTranscript.trim().isNotEmpty) {
        _applyExtractedTranscript(_liveTranscript);
      }
      if (mounted) setState(() => _isListening = false);
    } else {
      setState(() {
        _speechError = null;
        _liveTranscript = '';
      });
      await SpeechRecognitionService.instance.startListening(locale: _speechLocale);
    }
  }

  @override
  void dispose() {
    _textSub?.cancel();
    _statusSub?.cancel();
    _errorSub?.cancel();
    _playbackEndedSub?.cancel();
    CallOverlayBridge.stopRecording();
    SpeechRecognitionService.instance.stop();
    _nameController.dispose();
    _summaryController.dispose();
    _actionController.dispose();
    _budgetController.dispose();
    _locationController.dispose();
    super.dispose();
  }

  Future<void> _handleSave() async {
    setState(() => _isSaving = true);

    if (_selectedCategory == 'family' || _selectedCategory == 'not_interested') {
      if (widget.phoneNumber.trim().isNotEmpty) {
        await AppDatabase.instance.setContactCategory(widget.phoneNumber, _selectedCategory);
      }
      if (mounted) {
        setState(() => _isSaving = false);
        Navigator.pop(context);
        widget.onSaved?.call();
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              _selectedCategory == 'family'
                  ? 'Marked as Family / Personal — not added to Leads.'
                  : 'Marked as Not Interested.',
            ),
            backgroundColor: _selectedCategory == 'family' ? Colors.blue.shade800 : Colors.grey.shade800,
          ),
        );
      }
      return;
    }

    if (widget.phoneNumber.trim().isNotEmpty) {
      await AppDatabase.instance.setContactCategory(widget.phoneNumber, 'client');
    }
    final budgetLakhs = double.tryParse(_budgetController.text.trim()) ?? 0.0;
    final budgetInr = budgetLakhs * 100000;

    await AppDatabase.instance.saveInteractionAndLead(
      phoneNumber: widget.phoneNumber,
      name: _nameController.text.trim(),
      stageId: _selectedStageId,
      budgetInr: budgetInr,
      location: _locationController.text.trim(),
      inventoryType: _selectedInventoryType,
      hindiSummary: _summaryController.text.trim(),
      actionItem: _actionController.text.trim(),
      followUpDate: _selectedFollowUpDate,
      customFields: {
        if (_detectedRecording?['path'] != null)
          'lastRecordingPath': _detectedRecording!['path'].toString(),
      },
      incrementCallCount: widget.isFromCallEnd,
    );

    if (mounted) {
      setState(() => _isSaving = false);
      Navigator.pop(context);
      widget.onSaved?.call();
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('Verified & saved for ${widget.phoneNumber}!'),
          backgroundColor: Colors.green.shade800,
        ),
      );
    }
  }

  Widget _buildCategoryChip(String value, String label, IconData icon, Color activeColor) {
    final isSelected = _selectedCategory == value;
    return Expanded(
      child: GestureDetector(
        onTap: () => setState(() => _selectedCategory = value),
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 160),
          padding: const EdgeInsets.symmetric(vertical: 9, horizontal: 4),
          decoration: BoxDecoration(
            color: isSelected ? activeColor : AppTheme.background,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(
              color: isSelected ? activeColor : const Color(0xFFDDE0F0),
            ),
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(icon, size: 16, color: isSelected ? Colors.white : AppTheme.textSecondary),
              const SizedBox(height: 3),
              Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: 10.5,
                  fontWeight: FontWeight.w700,
                  color: isSelected ? Colors.white : AppTheme.textPrimary,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _fieldLabel(String label) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Text(
        label,
        style: const TextStyle(
          fontSize: 12.5,
          fontWeight: FontWeight.w600,
          color: AppTheme.textSecondary,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final stages = AppDatabase.instance.getAllStages();

    return Container(
      constraints: BoxConstraints(
        maxHeight: MediaQuery.of(context).size.height * 0.9,
      ),
      padding: EdgeInsets.only(
        top: 22,
        left: 20,
        right: 20,
        bottom: MediaQuery.of(context).viewInsets.bottom + 20,
      ),
      decoration: const BoxDecoration(
        color: AppTheme.surface,
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      child: SingleChildScrollView(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      widget.isFromCallEnd ? 'Verify call details' : 'Call update',
                      style: const TextStyle(
                        fontSize: 22,
                        fontWeight: FontWeight.w800,
                        color: AppTheme.textPrimary,
                      ),
                    ),
                    if (widget.phoneNumber.trim().isNotEmpty)
                      Text(
                        widget.phoneNumber,
                        style: const TextStyle(fontSize: 12.5, color: AppTheme.textSecondary),
                      ),
                  ],
                ),
                IconButton(
                  onPressed: () => Navigator.pop(context),
                  icon: const Icon(Icons.close, color: AppTheme.textSecondary),
                  visualDensity: VisualDensity.compact,
                ),
              ],
            ),
            const SizedBox(height: 12),

            if (widget.aiPrefilled || _aiSummaryBadge != null) ...[
              Container(
                width: double.infinity,
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                margin: const EdgeInsets.only(bottom: 12),
                decoration: BoxDecoration(
                  color: const Color(0xFFEEF2FF),
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: const Color(0xFFC7D2FE)),
                ),
                child: const Row(
                  children: [
                    Icon(Icons.verified_user_outlined, size: 17, color: AppTheme.indigoBottom),
                    SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        'AI filled details — Please verify Name & Quotation before saving.',
                        style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: AppTheme.indigoBottom),
                      ),
                    ),
                  ],
                ),
              ),
            ],

            _fieldLabel('Call type'),
            Row(
              children: [
                _buildCategoryChip('client', 'Qualified Client', Icons.business_center_outlined, AppTheme.indigoBottom),
                const SizedBox(width: 8),
                _buildCategoryChip('family', 'Family / Personal', Icons.family_restroom_rounded, const Color(0xFF1D4ED8)),
                const SizedBox(width: 8),
                _buildCategoryChip('not_interested', 'Not Interested', Icons.block_rounded, const Color(0xFF4B5563)),
              ],
            ),
            const SizedBox(height: 14),

            if (_selectedCategory == 'family' || _selectedCategory == 'not_interested') ...[
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: _selectedCategory == 'family' ? const Color(0xFFEFF6FF) : const Color(0xFFF3F4F6),
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(
                    color: _selectedCategory == 'family' ? const Color(0xFFBFDBFE) : const Color(0xFFD1D5DB),
                  ),
                ),
                child: Text(
                  _selectedCategory == 'family'
                      ? 'This number will be saved as Family / Personal. It will NOT be added to Leads, and future calls will show their name with a Family badge.'
                      : 'This number will be marked as Not Interested and will NOT create a new lead.',
                  style: const TextStyle(fontSize: 12.5, color: AppTheme.textPrimary, height: 1.35),
                ),
              ),
              const SizedBox(height: 18),
              Row(
                children: [
                  Expanded(
                    child: AppTheme.secondaryButton(
                      label: "Skip / Don't Save",
                      onPressed: _isSaving ? null : () => Navigator.pop(context),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: AppTheme.primaryButton(
                      label: _isSaving
                          ? 'Saving...'
                          : (_selectedCategory == 'family' ? 'Mark as Family' : 'Save Status'),
                      isLoading: _isSaving,
                      onPressed: _isSaving ? null : _handleSave,
                    ),
                  ),
                ],
              ),
            ] else ...[

            if (_pastLogs.isNotEmpty) ...[
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(10),
                margin: const EdgeInsets.only(bottom: 12),
                decoration: BoxDecoration(
                  color: Colors.amber.shade50,
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: Colors.amber.shade300),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Existing Client • 2nd+ Call (${_pastLogs.length} Past Remarks)',
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.bold,
                        color: Colors.amber.shade900,
                      ),
                    ),
                    const SizedBox(height: 4),
                    ..._pastLogs.take(2).map(
                          (log) => Padding(
                            padding: const EdgeInsets.only(top: 2),
                            child: Text(
                              '• ${DateFormat('dd MMM hh:mm a').format(log.createdAt)}: ${log.hindiSummary.isNotEmpty ? log.hindiSummary : log.actionItem}',
                              style: const TextStyle(fontSize: 11, color: Colors.black87),
                              maxLines: 2,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                        ),
                  ],
                ),
              ),
              const Padding(
                padding: EdgeInsets.only(bottom: 12),
                child: Text(
                  'Privacy: AI Summary sends call audio to cloud AI (Gemini). Ensure broker & client consent before proceeding.',
                  style: TextStyle(fontSize: 11, color: AppTheme.textSecondary),
                ),
              ),
            ],

            if (_recordingPermRequired) ...[
              Container(
                width: double.infinity,
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                margin: const EdgeInsets.only(bottom: 12),
                decoration: BoxDecoration(
                  color: Colors.grey.shade100,
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: Colors.grey.shade300),
                ),
                child: Row(
                  children: [
                    const Expanded(
                      child: Text(
                        'Enable audio access to auto-detect dialer call recordings.',
                        style: TextStyle(fontSize: 11, color: Colors.black87),
                      ),
                    ),
                    TextButton(
                      onPressed: _requestRecordingPermission,
                      child: const Text('Allow', style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold)),
                    ),
                  ],
                ),
              ),
            ] else if (_detectedRecording != null) ...[
              Container(
                width: double.infinity,
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                margin: const EdgeInsets.only(bottom: 12),
                decoration: BoxDecoration(
                  color: Colors.green.shade50,
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: Colors.green.shade300),
                ),
                child: Row(
                  children: [
                    Icon(Icons.audiotrack, size: 18, color: Colors.green.shade800),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        _detectedRecording!['isSaved'] == true
                            ? '${_detectedRecording!['displayName']} (Saved)'
                            : '${_detectedRecording!['displayName']} (${_formatDurationMs(_detectedRecording!['durationMs'])})',
                        style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: Colors.green.shade900),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    IconButton(
                      onPressed: _toggleRecordingPlayback,
                      tooltip: _isPlayingRecording ? 'Stop Recording' : 'Play Recording',
                      icon: Icon(
                        _isPlayingRecording ? Icons.stop_circle : Icons.play_circle_fill,
                        color: Colors.green.shade800,
                        size: 24,
                      ),
                    ),
                    TextButton(
                      onPressed: _isAiSummarizing ? null : _summarizeDetectedRecording,
                      child: Text(
                        _isAiSummarizing ? 'AI...' : 'AI Summary',
                        style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold),
                      ),
                    ),
                  ],
                ),
              ),
              const Padding(
                padding: EdgeInsets.only(bottom: 12),
                child: Text(
                  'Privacy: AI Summary sends call audio to cloud AI (Gemini). Ensure broker & client consent before proceeding.',
                  style: TextStyle(fontSize: 11, color: AppTheme.textSecondary),
                ),
              ),
            ],

            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                _fieldLabel('Voice language'),
                Row(
                  children: [
                    Expanded(
                      child: DropdownButtonFormField<String>(
                        value: _speechLocale,
                        decoration: AppTheme.inputDecoration(),
                        items: const [
                          DropdownMenuItem(value: 'hi-IN', child: Text('Hindi')),
                          DropdownMenuItem(value: 'en-IN', child: Text('English')),
                        ],
                        onChanged: _isListening
                            ? null
                            : (val) {
                                if (val != null) setState(() => _speechLocale = val);
                              },
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: _isListening
                          ? AppTheme.secondaryButton(
                              label: 'Stop',
                              onPressed: _toggleVoiceNote,
                            )
                          : AppTheme.primaryButton(
                              label: 'Speak',
                              onPressed: _toggleVoiceNote,
                            ),
                    ),
                  ],
                ),
                if (_isListening) ...[
                  const SizedBox(height: 6),
                  Text(
                    'Listening... Speak call summary',
                    style: TextStyle(fontSize: 12, color: Colors.red.shade700, fontWeight: FontWeight.w600),
                  ),
                ],
                if (_liveTranscript.isNotEmpty) ...[
                  const SizedBox(height: 6),
                  Text(
                    _liveTranscript,
                    style: const TextStyle(fontSize: 12.5, color: AppTheme.textPrimary),
                  ),
                ],
                if (_isAiSummarizing) ...[
                  const SizedBox(height: 6),
                  const Text(
                    'Analyzing call recording with AI...',
                    style: TextStyle(fontSize: 12, color: AppTheme.indigoBottom, fontWeight: FontWeight.w600),
                  ),
                ] else if (_aiSummaryBadge != null) ...[
                  const SizedBox(height: 6),
                  Text(
                    _aiSummaryBadge!,
                    style: const TextStyle(fontSize: 12, color: AppTheme.successGreen, fontWeight: FontWeight.w600),
                  ),
                ],
                if (_speechError != null) ...[
                  const SizedBox(height: 6),
                  Text(
                    _speechError!,
                    style: const TextStyle(fontSize: 12, color: AppTheme.dangerRed, fontWeight: FontWeight.w600),
                  ),
                ],
              ],
            ),
            const SizedBox(height: 12),

            _fieldLabel('Client name'),
            TextField(
              controller: _nameController,
              decoration: AppTheme.inputDecoration(),
            ),
            const SizedBox(height: 12),

            Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      _fieldLabel('Stage'),
                      DropdownButtonFormField<String>(
                        value: stages.any((s) => s.id == _selectedStageId)
                            ? _selectedStageId
                            : (stages.isNotEmpty ? stages.first.id : null),
                        decoration: AppTheme.inputDecoration(),
                        items: stages
                            .map((s) => DropdownMenuItem(value: s.id, child: Text(s.stageName, style: const TextStyle(fontSize: 13))))
                            .toList(),
                        onChanged: (val) {
                          if (val != null) setState(() => _selectedStageId = val);
                        },
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      _fieldLabel('Type'),
                      Builder(
                        builder: (context) {
                          final propertyTypes = AppDatabase.instance.getPropertyTypes();
                          if (!propertyTypes.contains(_selectedInventoryType) &&
                              _selectedInventoryType.trim().isNotEmpty) {
                            propertyTypes.add(_selectedInventoryType);
                          }
                          final safeValue = propertyTypes.contains(_selectedInventoryType)
                              ? _selectedInventoryType
                              : (propertyTypes.isNotEmpty ? propertyTypes.first : '2BHK');
                          return DropdownButtonFormField<String>(
                            value: safeValue,
                            decoration: AppTheme.inputDecoration(),
                            items: [
                              ...propertyTypes.map(
                                (t) => DropdownMenuItem(value: t, child: Text(t, overflow: TextOverflow.ellipsis)),
                              ),
                              const DropdownMenuItem(
                                value: '__ADD_CUSTOM__',
                                child: Text('+ Custom Type', style: TextStyle(color: AppTheme.indigoBottom, fontWeight: FontWeight.bold)),
                              ),
                            ],
                            onChanged: (val) {
                              if (val == '__ADD_CUSTOM__') {
                                _promptCustomPropertyType();
                              } else if (val != null) {
                                setState(() => _selectedInventoryType = val);
                              }
                            },
                          );
                        },
                      ),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),

            Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      _fieldLabel('Quotation / Budget (₹ lakh)'),
                      TextField(
                        controller: _budgetController,
                        keyboardType: TextInputType.number,
                        decoration: AppTheme.inputDecoration(),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      _fieldLabel('Location'),
                      TextField(
                        controller: _locationController,
                        decoration: AppTheme.inputDecoration(),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),

            _fieldLabel('Summary'),
            TextField(
              controller: _summaryController,
              maxLines: 2,
              decoration: AppTheme.inputDecoration(),
            ),
            const SizedBox(height: 12),

            _fieldLabel('Next task'),
            TextField(
              controller: _actionController,
              decoration: AppTheme.inputDecoration(),
            ),
            const SizedBox(height: 12),

            _fieldLabel('Reminder'),
            InkWell(
              borderRadius: BorderRadius.circular(14),
              onTap: () async {
                final picked = await showDatePicker(
                  context: context,
                  initialDate: _selectedFollowUpDate ?? DateTime.now().add(const Duration(days: 1)),
                  firstDate: DateTime.now(),
                  lastDate: DateTime.now().add(const Duration(days: 180)),
                );
                if (picked != null) {
                  setState(() => _selectedFollowUpDate = picked);
                }
              },
              child: InputDecorator(
                decoration: AppTheme.inputDecoration(),
                child: Text(
                  _selectedFollowUpDate != null
                      ? DateFormat('EEE, dd MMM yyyy').format(_selectedFollowUpDate!)
                      : 'Select date',
                  style: const TextStyle(fontSize: 14, color: AppTheme.textPrimary, fontWeight: FontWeight.w500),
                ),
              ),
            ),
            const SizedBox(height: 18),

            Row(
              children: [
                Expanded(
                  child: AppTheme.secondaryButton(
                    label: "Skip / Don't Save",
                    onPressed: _isSaving ? null : () => Navigator.pop(context),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: AppTheme.primaryButton(
                    label: _isSaving ? 'Saving...' : 'Verify & Save',
                    isLoading: _isSaving,
                    onPressed: _isSaving ? null : _handleSave,
                  ),
                ),
              ],
            ),
            ],
          ],
        ),
      ),
    );
  }
}
