import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'core/database/app_database.dart';
import 'core/native_bridge/call_overlay_bridge.dart';
import 'core/services/auth_service.dart';
import 'core/services/settings_service.dart';
import 'core/theme/app_theme.dart';
import 'features/auth/views/login_screen.dart';
import 'features/call_manager/views/post_call_review_dialog.dart';
import 'features/leads_crm/views/follow_up_slider_sheet.dart';
import 'features/leads_crm/views/leads_pipeline_screen.dart';
import 'features/inventory_master/views/inventory_list_screen.dart';
import 'features/call_manager/views/call_overlay_screen.dart';
import 'features/time_matrix_analytics/views/time_matrix_screen.dart';
import 'features/settings/views/settings_screen.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await AppDatabase.instance.init();
  await SettingsService.instance.load();
  await AuthService.instance.load();
  runApp(
    const ProviderScope(
      child: RealEstateApp(),
    ),
  );
}

class RealEstateApp extends StatelessWidget {
  const RealEstateApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Broker CRM',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        useMaterial3: true,
        scaffoldBackgroundColor: AppTheme.background,
        colorScheme: ColorScheme.fromSeed(
          seedColor: AppTheme.indigoTop,
          primary: AppTheme.indigoBottom,
          secondary: AppTheme.lavenderBg,
          surface: AppTheme.surface,
        ),
        appBarTheme: const AppBarTheme(
          backgroundColor: AppTheme.background,
          foregroundColor: AppTheme.textPrimary,
          elevation: 0,
          scrolledUnderElevation: 0,
          surfaceTintColor: Colors.transparent,
        ),
        cardTheme: CardThemeData(
          color: AppTheme.surface,
          elevation: 0,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(22),
          ),
        ),
      ),
      home: ValueListenableBuilder<AuthSession?>(
        valueListenable: AuthService.instance.sessionNotifier,
        builder: (context, session, _) {
          if (session == null || session.token.isEmpty) {
            return const LoginScreen();
          }
          return const MainDashboardScreen();
        },
      ),
    );
  }
}

class MainDashboardScreen extends StatefulWidget {
  const MainDashboardScreen({super.key});

  @override
  State<MainDashboardScreen> createState() => _MainDashboardScreenState();
}

class _MainDashboardScreenState extends State<MainDashboardScreen> with WidgetsBindingObserver {
  int _currentIndex = 0;
  Timer? _syncTimer;
  StreamSubscription<Map<String, String>>? _callEndedSub;
  StreamSubscription<Map<String, String>>? _callStartedSub;
  bool _isSyncing = false;
  bool _isCloudSynced = false;
  bool _isPostCallDialogOpen = false;

  final List<Widget> _screens = const [
    LeadsPipelineScreen(),
    InventoryListScreen(),
    CallOverlayScreen(),
    TimeMatrixScreen(),
    SettingsScreen(),
  ];

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    CallOverlayBridge.ensureInitialized();
    _callStartedSub = CallOverlayBridge.onCallStartedStream.listen((payload) {
      // Do NOT auto-save before user verifies the call (could be a family/personal call).
      final name = payload['contactName'] ?? '';
      if (name.isNotEmpty) {
        _lastStartedContactName = name;
      }
    });
    _callEndedSub = CallOverlayBridge.onCallEndedStream.listen((payload) {
      final phone = payload['phoneNumber'] ?? '';
      final recPath = payload['recordingPath'] ?? '';
      if (phone.isNotEmpty) {
        _handleCallEnded(phone, recordingPath: recPath);
      }
    });
    _checkPendingCalls();
    _triggerSync();
    _syncTimer = Timer.periodic(const Duration(seconds: 15), (_) => _triggerSync());
  }

  String _lastStartedContactName = '';

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _checkPendingCalls();
    }
  }

  Future<void> _checkPendingCalls() async {
    final started = await CallOverlayBridge.consumePendingStartedCall();
    if (started != null && (started['contactName'] ?? '').isNotEmpty) {
      _lastStartedContactName = started['contactName']!;
    }
    final ended = await CallOverlayBridge.consumePendingEndedCall();
    if (ended != null && (ended['phoneNumber'] ?? '').isNotEmpty) {
      await _handleCallEnded(
        ended['phoneNumber']!,
        recordingPath: ended['recordingPath'] ?? '',
      );
    }
  }

  Future<void> _handleCallEnded(String phoneNumber, {String recordingPath = ''}) async {
    final cleanPhone = phoneNumber.trim();
    if (cleanPhone.isEmpty) return;

    // Resolve caller name from contact book (without saving to DB yet)
    String resolvedName = _lastStartedContactName.trim();
    _lastStartedContactName = '';
    if (resolvedName.isEmpty) {
      resolvedName = (await CallOverlayBridge.lookupContactName(cleanPhone))?.trim() ?? '';
    }

    // Wait briefly so the built-in dialer finishes flushing the .m4a file to disk
    String finalRecordingPath = recordingPath.trim();
    if (finalRecordingPath.isEmpty) {
      await Future.delayed(const Duration(seconds: 2));
      final sinceMs = DateTime.now().subtract(const Duration(minutes: 15)).millisecondsSinceEpoch;
      var detected = await CallOverlayBridge.findLatestCallRecording(sinceEpochMs: sinceMs);
      if (detected['found'] != true) {
        await Future.delayed(const Duration(seconds: 2));
        detected = await CallOverlayBridge.findLatestCallRecording(sinceEpochMs: sinceMs);
      }
      if (detected['found'] == true && detected['path'] != null) {
        finalRecordingPath = detected['path'].toString();
      }
    }

    // Analyze recording in DRAFT mode only — NEVER auto-save before user verifies!
    Map<String, dynamic>? draft;
    if (finalRecordingPath.isNotEmpty) {
      draft = await AppDatabase.instance.analyzeRecordedCallDraft(
        phoneNumber: cleanPhone,
        recordingPath: finalRecordingPath,
        contactName: resolvedName,
      );
    }

    final draftName = draft?['clientName']?.toString().trim() ?? '';
    await _openPostCallReview(
      cleanPhone,
      initialName: draftName.isNotEmpty ? draftName : resolvedName,
      suggestedSummary: draft?['smartRemark']?.toString() ?? '',
      suggestedActionable: draft?['actionItem']?.toString() ?? '',
      suggestedBudgetInr: (draft?['budgetInr'] as num?)?.toDouble() ?? 0,
      suggestedUnitType: draft?['unitType']?.toString() ?? '',
      suggestedLocation: draft?['preferredLocation']?.toString() ?? '',
      suggestedStageId: draft?['stageId']?.toString() ?? '',
      suggestedFollowUpDate: draft?['followUpDate'] as DateTime?,
      suggestedRecordingPath: finalRecordingPath,
      aiPrefilled: draft != null && draft['aiMode'] != 'disabled',
      isFromCallEnd: true,
    );
  }

  Future<void> _openPostCallReview(
    String phoneNumber, {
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
  }) async {
    if (!mounted || _isPostCallDialogOpen || phoneNumber.trim().isEmpty) return;
    _isPostCallDialogOpen = true;
    try {
      await PostCallReviewDialog.show(
        context,
        phoneNumber: phoneNumber.trim(),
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
      );
    } finally {
      _isPostCallDialogOpen = false;
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _callStartedSub?.cancel();
    _callEndedSub?.cancel();
    _syncTimer?.cancel();
    super.dispose();
  }

  Future<void> _triggerSync() async {
    if (_isSyncing) return;
    if (mounted) setState(() => _isSyncing = true);
    final ok = await AppDatabase.instance.syncAllFromServer();
    if (mounted) {
      setState(() {
        _isSyncing = false;
        _isCloudSynced = ok;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.background,
      appBar: AppBar(
        titleSpacing: 20,
        title: Text(
          _getTitleForIndex(_currentIndex),
          style: const TextStyle(
            fontSize: 26,
            fontWeight: FontWeight.w800,
            color: AppTheme.textPrimary,
            letterSpacing: -0.4,
          ),
        ),
        actions: [
          ValueListenableBuilder<int>(
            valueListenable: AppDatabase.instance.dataVersionNotifier,
            builder: (context, _, __) {
              final allLeads = AppDatabase.instance.getAllLeads();
              final todayDueCount = allLeads.where((l) {
                final p = AppDatabase.instance.getFollowUpPriority(
                  AppDatabase.instance.getNextFollowUpDate(l),
                );
                return p == 0 || p == 1;
              }).length;

              return GestureDetector(
                onTap: () => FollowUpSliderSheet.show(context),
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 8),
                  child: Stack(
                    clipBehavior: Clip.none,
                    children: [
                      Container(
                        padding: const EdgeInsets.all(6),
                        decoration: BoxDecoration(
                          color: AppTheme.surface,
                          shape: BoxShape.circle,
                          boxShadow: [
                            BoxShadow(
                              color: AppTheme.textPrimary.withValues(alpha: 0.08),
                              blurRadius: 8,
                              offset: const Offset(0, 2),
                            ),
                          ],
                        ),
                        child: Icon(
                          todayDueCount > 0
                              ? Icons.notifications_active_rounded
                              : Icons.notifications_none_rounded,
                          size: 20,
                          color: todayDueCount > 0 ? AppTheme.indigoBottom : AppTheme.textPrimary,
                        ),
                      ),
                      if (todayDueCount > 0)
                        Positioned(
                          right: -3,
                          top: -3,
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
                            constraints: const BoxConstraints(minWidth: 16, minHeight: 16),
                            decoration: BoxDecoration(
                              color: AppTheme.dangerRed,
                              borderRadius: BorderRadius.circular(10),
                            ),
                            alignment: Alignment.center,
                            child: Text(
                              '$todayDueCount',
                              style: const TextStyle(
                                color: Colors.white,
                                fontSize: 10,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
              );
            },
          ),
          const SizedBox(width: 6),
          GestureDetector(
            onTap: _triggerSync,
            child: Container(
              margin: const EdgeInsets.only(right: 16),
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
              decoration: BoxDecoration(
                color: (_isCloudSynced ? Colors.green : Colors.orange).withValues(alpha: 0.12),
                borderRadius: BorderRadius.circular(20),
              ),
              child: Row(
                children: [
                  if (_isSyncing)
                    const SizedBox(
                      width: 12,
                      height: 12,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  else
                    Icon(
                      _isCloudSynced ? Icons.cloud_done_outlined : Icons.cloud_off_outlined,
                      size: 14,
                      color: _isCloudSynced ? AppTheme.successGreen : Colors.orange.shade800,
                    ),
                  const SizedBox(width: 4),
                  Text(
                    _isSyncing ? 'Syncing' : (_isCloudSynced ? 'Synced' : 'Offline'),
                    style: TextStyle(
                      fontSize: 11.5,
                      fontWeight: FontWeight.w700,
                      color: _isCloudSynced ? AppTheme.successGreen : Colors.orange.shade900,
                    ),
                  ),
                ],
              ),
            ),
          )
        ],
      ),
      body: IndexedStack(
        index: _currentIndex,
        children: _screens,
      ),
      bottomNavigationBar: _build3DFloatingNavBar(),
    );
  }

  Widget _build3DFloatingNavBar() {
    const items = [
      (icon: Icons.people_outline, activeIcon: Icons.people, tooltip: 'Leads'),
      (icon: Icons.apartment_outlined, activeIcon: Icons.apartment, tooltip: 'Inventory'),
      (icon: Icons.phone_in_talk_outlined, activeIcon: Icons.phone_in_talk, tooltip: 'Calls'),
      (icon: Icons.bar_chart_rounded, activeIcon: Icons.bar_chart_rounded, tooltip: 'Sales speed'),
      (icon: Icons.tune_rounded, activeIcon: Icons.tune_rounded, tooltip: 'Settings'),
    ];

    return SafeArea(
      top: false,
      child: Container(
        margin: const EdgeInsets.fromLTRB(18, 4, 18, 14),
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
        decoration: BoxDecoration(
          color: AppTheme.surface,
          borderRadius: BorderRadius.circular(28),
          boxShadow: [
            BoxShadow(
              color: AppTheme.textPrimary.withValues(alpha: 0.10),
              blurRadius: 24,
              offset: const Offset(0, 10),
            ),
          ],
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.spaceAround,
          children: List.generate(items.length, (idx) {
            final item = items[idx];
            final isSelected = _currentIndex == idx;
            return GestureDetector(
              behavior: HitTestBehavior.opaque,
              onTap: () {
                setState(() => _currentIndex = idx);
                _triggerSync();
              },
              child: Tooltip(
                message: item.tooltip,
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 220),
                  curve: Curves.easeOutCubic,
                  transformAlignment: Alignment.center,
                  transform: Matrix4.identity()
                    ..translate(0.0, isSelected ? -3.0 : 0.0)
                    ..scale(isSelected ? 1.06 : 1.0),
                  width: 50,
                  height: 48,
                  decoration: BoxDecoration(
                    gradient: isSelected
                        ? const LinearGradient(
                            begin: Alignment.topCenter,
                            end: Alignment.bottomCenter,
                            colors: [AppTheme.indigoTop, AppTheme.indigoBottom],
                          )
                        : null,
                    borderRadius: BorderRadius.circular(16),
                    boxShadow: [
                      BoxShadow(
                        color: AppTheme.indigoBottom.withValues(alpha: isSelected ? 0.35 : 0.0),
                        blurRadius: isSelected ? 12 : 0,
                        offset: const Offset(0, 5),
                      ),
                    ],
                  ),
                  child: Icon(
                    isSelected ? item.activeIcon : item.icon,
                    size: 24,
                    color: isSelected ? Colors.white : const Color(0xFF475569),
                  ),
                ),
              ),
            );
          }),
        ),
      ),
    );
  }

  String _getTitleForIndex(int idx) {
    switch (idx) {
      case 0:
        return 'Leads';
      case 1:
        return 'Inventory';
      case 2:
        return 'Calls';
      case 3:
        return 'Sales speed';
      case 4:
        return 'Settings';
      default:
        return 'Broker CRM';
    }
  }
}
