import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import '../../../core/database/app_database.dart';
import '../../../core/services/auth_service.dart';
import '../../../core/services/settings_service.dart';
import '../../../core/theme/app_theme.dart';

class SettingsScreen extends StatefulWidget {
  const SettingsScreen({super.key});

  @override
  State<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends State<SettingsScreen> {
  String _brokerName = 'Broker Profile';
  String _agencyName = 'Broker CRM';
  String _reraNumber = '';
  String _brokerPhone = '';

  bool _isLocalOnlyMode = false;
  String _serverUrl = 'http://localhost:8080';
  bool _isSyncing = false;

  bool _isFloatingCardEnabled = true;
  String _dockPosition = 'Bottom';
  String _overlayTriggerFilter = 'Clients and unknown';
  bool _autoPostCallPopup = true;
  bool _isKeywordSpotterEnabled = true;
  bool _cloudAiConsent = true;
  final TextEditingController _localityController = TextEditingController();

  @override
  void dispose() {
    _localityController.dispose();
    super.dispose();
  }

  @override
  void initState() {
    super.initState();
    _loadSavedSettings();
  }

  Future<void> _loadSavedSettings() async {
    final s = await SettingsService.instance.load();
    final session = AuthService.instance.currentSession;
    if (!mounted) return;
    setState(() {
      _brokerName = (session?.fullName.isNotEmpty == true) ? session!.fullName : s.brokerName;
      _agencyName = (session?.companyName.isNotEmpty == true) ? session!.companyName : s.agencyName;
      _reraNumber = s.reraNumber == 'Not Set' ? '' : s.reraNumber;
      _brokerPhone = (session?.phoneNumber.isNotEmpty == true)
          ? session!.phoneNumber
          : (s.brokerPhone == 'Add Mobile Number' ? '' : s.brokerPhone);
      _isLocalOnlyMode = s.isLocalOnlyMode;
      _serverUrl = s.serverUrl;
      _isFloatingCardEnabled = s.isFloatingCardEnabled;
      _dockPosition = s.dockPosition;
      _overlayTriggerFilter = s.overlayTriggerFilter == 'Clients & Unknown'
          ? 'Clients and unknown'
          : s.overlayTriggerFilter;
      _autoPostCallPopup = s.autoPostCallPopup;
      _isKeywordSpotterEnabled = s.isKeywordSpotterEnabled;
      _cloudAiConsent = s.cloudAiConsent;
    });
  }

  Future<void> _persistSettings() async {
    await SettingsService.instance.save(
      AppSettingsModel(
        brokerName: _brokerName,
        agencyName: _agencyName,
        reraNumber: _reraNumber.isEmpty ? 'Not Set' : _reraNumber,
        brokerPhone: _brokerPhone.isEmpty ? 'Add Mobile Number' : _brokerPhone,
        isLocalOnlyMode: _isLocalOnlyMode,
        serverUrl: _serverUrl,
        lastSynced: 'Synced',
        isFloatingCardEnabled: _isFloatingCardEnabled,
        dockPosition: _dockPosition,
        overlayTriggerFilter: _overlayTriggerFilter,
        autoPostCallPopup: _autoPostCallPopup,
        isKeywordSpotterEnabled: _isKeywordSpotterEnabled,
        cloudAiConsent: _cloudAiConsent,
      ),
    );
  }

  Future<void> _triggerManualSync() async {
    if (_isLocalOnlyMode) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Local-only mode is ON. Turn it off to sync with server.'),
          backgroundColor: Colors.orange,
        ),
      );
      return;
    }

    setState(() => _isSyncing = true);
    try {
      final dio = Dio(BaseOptions(connectTimeout: const Duration(seconds: 4)));
      final response = await dio.get('$_serverUrl/user');
      await AppDatabase.instance.syncAllFromServer();
      if (response.statusCode == 200 && mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Synced with office server'),
            backgroundColor: AppTheme.successGreen,
          ),
        );
      }
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Could not reach office server'),
            backgroundColor: AppTheme.dangerRed,
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _isSyncing = false);
    }
  }

  void _openEditProfileSheet() {
    final nameCtrl = TextEditingController(text: _brokerName);
    final agencyCtrl = TextEditingController(text: _agencyName);
    final reraCtrl = TextEditingController(text: _reraNumber);
    final phoneCtrl = TextEditingController(text: _brokerPhone);

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => Container(
        padding: EdgeInsets.only(
          top: 22,
          left: 20,
          right: 20,
          bottom: MediaQuery.of(ctx).viewInsets.bottom + 20,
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
              const Text(
                'Edit profile',
                style: TextStyle(
                  fontSize: 22,
                  fontWeight: FontWeight.w800,
                  color: AppTheme.textPrimary,
                ),
              ),
              const SizedBox(height: 14),
              _sheetLabel('Broker name'),
              TextField(controller: nameCtrl, decoration: AppTheme.inputDecoration()),
              const SizedBox(height: 12),
              _sheetLabel('Agency name'),
              TextField(controller: agencyCtrl, decoration: AppTheme.inputDecoration()),
              const SizedBox(height: 12),
              _sheetLabel('RERA number'),
              TextField(controller: reraCtrl, decoration: AppTheme.inputDecoration()),
              const SizedBox(height: 12),
              _sheetLabel('Phone'),
              TextField(
                controller: phoneCtrl,
                keyboardType: TextInputType.phone,
                decoration: AppTheme.inputDecoration(),
              ),
              const SizedBox(height: 18),
              Row(
                children: [
                  Expanded(
                    child: AppTheme.secondaryButton(
                      label: 'Cancel',
                      onPressed: () => Navigator.pop(ctx),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: AppTheme.primaryButton(
                      label: 'Save',
                      onPressed: () async {
                        setState(() {
                          _brokerName = nameCtrl.text.trim();
                          _agencyName = agencyCtrl.text.trim();
                          _reraNumber = reraCtrl.text.trim();
                          _brokerPhone = phoneCtrl.text.trim();
                        });
                        await _persistSettings();
                        if (ctx.mounted) Navigator.pop(ctx);
                      },
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _sheetLabel(String label) => Padding(
        padding: const EdgeInsets.only(bottom: 6),
        child: Text(
          label,
          style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: AppTheme.textSecondary),
        ),
      );

  @override
  Widget build(BuildContext context) {
    final phoneDisplay = _brokerPhone.isEmpty ? 'Phone not set' : _brokerPhone;
    final reraDisplay = _reraNumber.isEmpty ? 'RERA not set' : _reraNumber;

    return Scaffold(
      backgroundColor: AppTheme.background,
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 96),
        children: [
          Container(
            padding: const EdgeInsets.all(18),
            decoration: AppTheme.cardDecoration(radius: 22),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        _brokerName,
                        style: const TextStyle(
                          fontSize: 20,
                          fontWeight: FontWeight.w800,
                          color: AppTheme.textPrimary,
                        ),
                      ),
                    ),
                    SizedBox(
                      width: 130,
                      child: AppTheme.secondaryButton(
                        label: 'Edit',
                        onPressed: _openEditProfileSheet,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Text(
                  _agencyName,
                  style: const TextStyle(fontSize: 14, color: AppTheme.textSecondary, fontWeight: FontWeight.w500),
                ),
                const SizedBox(height: 4),
                Text(
                  '$phoneDisplay · $reraDisplay',
                  style: const TextStyle(fontSize: 13.5, color: AppTheme.textSecondary),
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),

          Container(
            padding: const EdgeInsets.all(18),
            decoration: AppTheme.cardDecoration(radius: 22),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Text(
                      'Local-only mode',
                      style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600, color: AppTheme.textPrimary),
                    ),
                    Switch(
                      value: _isLocalOnlyMode,
                      activeTrackColor: AppTheme.indigoBottom,
                      onChanged: (val) async {
                        setState(() => _isLocalOnlyMode = val);
                        await _persistSettings();
                      },
                    ),
                  ],
                ),
                const SizedBox(height: 4),
                const Text(
                  'Office server',
                  style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: AppTheme.textPrimary),
                ),
                const SizedBox(height: 2),
                Text(
                  _serverUrl,
                  style: const TextStyle(fontSize: 14, color: AppTheme.textSecondary),
                ),
                const SizedBox(height: 14),
                AppTheme.primaryButton(
                  label: 'Sync now',
                  isLoading: _isSyncing,
                  onPressed: _triggerManualSync,
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),

          Container(
            padding: const EdgeInsets.all(18),
            decoration: AppTheme.cardDecoration(radius: 22),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Text(
                      'Floating call card',
                      style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600, color: AppTheme.textPrimary),
                    ),
                    Switch(
                      value: _isFloatingCardEnabled,
                      activeTrackColor: AppTheme.indigoBottom,
                      onChanged: (val) async {
                        setState(() => _isFloatingCardEnabled = val);
                        await _persistSettings();
                      },
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Row(
                  children: ['Bottom', 'Middle', 'Top'].map((pos) {
                    final selected = _dockPosition == pos;
                    return Expanded(
                      child: Padding(
                        padding: EdgeInsets.only(right: pos == 'Top' ? 0 : 8),
                        child: GestureDetector(
                          onTap: () async {
                            setState(() => _dockPosition = pos);
                            await _persistSettings();
                          },
                          child: Container(
                            padding: const EdgeInsets.symmetric(vertical: 11),
                            decoration: BoxDecoration(
                              gradient: selected
                                  ? const LinearGradient(
                                      begin: Alignment.topCenter,
                                      end: Alignment.bottomCenter,
                                      colors: [AppTheme.indigoTop, AppTheme.indigoBottom],
                                    )
                                  : null,
                              color: selected ? null : AppTheme.surface,
                              borderRadius: BorderRadius.circular(14),
                              border: selected ? null : Border.all(color: AppTheme.border),
                            ),
                            child: Center(
                              child: Text(
                                pos,
                                style: TextStyle(
                                  fontSize: 13.5,
                                  fontWeight: FontWeight.w700,
                                  color: selected ? Colors.white : AppTheme.textPrimary,
                                ),
                              ),
                            ),
                          ),
                        ),
                      ),
                    );
                  }).toList(),
                ),
                const SizedBox(height: 14),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Text(
                      'Show for',
                      style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: AppTheme.textPrimary),
                    ),
                    Text(
                      _overlayTriggerFilter,
                      style: const TextStyle(fontSize: 13.5, color: AppTheme.textSecondary),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Text(
                      'Review after call',
                      style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: AppTheme.textPrimary),
                    ),
                    Switch(
                      value: _autoPostCallPopup,
                      activeTrackColor: AppTheme.indigoBottom,
                      onChanged: (val) async {
                        setState(() => _autoPostCallPopup = val);
                        await _persistSettings();
                      },
                    ),
                  ],
                ),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Text(
                      'Hindi keyword detection',
                      style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: AppTheme.textPrimary),
                    ),
                    Switch(
                      value: _isKeywordSpotterEnabled,
                      activeTrackColor: AppTheme.indigoBottom,
                      onChanged: (val) async {
                        setState(() => _isKeywordSpotterEnabled = val);
                        await _persistSettings();
                      },
                    ),
                  ],
                ),
                const Divider(height: 16),
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Cloud AI call summary (Gemini)',
                            style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: AppTheme.textPrimary),
                          ),
                          SizedBox(height: 3),
                          Text(
                            'Call audio is sent to cloud AI (Gemini) for summaries. Turn on only with broker & client consent.',
                            style: TextStyle(fontSize: 12, color: AppTheme.textSecondary),
                          ),
                        ],
                      ),
                    ),
                    Switch(
                      value: _cloudAiConsent,
                      activeTrackColor: AppTheme.indigoBottom,
                      onChanged: (val) async {
                        setState(() => _cloudAiConsent = val);
                        await _persistSettings();
                      },
                    ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),

          ValueListenableBuilder<int>(
            valueListenable: AppDatabase.instance.dataVersionNotifier,
            builder: (context, _, __) {
              final customLocalities = AppDatabase.instance.getCustomLocalities();
              return Container(
                padding: const EdgeInsets.all(18),
                decoration: AppTheme.cardDecoration(radius: 22),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Company localities',
                      style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: AppTheme.textPrimary),
                    ),
                    const SizedBox(height: 4),
                    const Text(
                      'MP & UP cities are built in. Add your local areas for better call detection.',
                      style: TextStyle(fontSize: 12.5, color: AppTheme.textSecondary),
                    ),
                    const SizedBox(height: 12),
                    Row(
                      children: [
                        Expanded(
                          child: TextField(
                            controller: _localityController,
                            decoration: AppTheme.inputDecoration(hintText: 'e.g. Gomti Nagar, Vijay Nagar'),
                          ),
                        ),
                        const SizedBox(width: 8),
                        SizedBox(
                          width: 82,
                          child: AppTheme.primaryButton(
                            label: 'Add',
                            onPressed: () async {
                              final text = _localityController.text.trim();
                              if (text.isEmpty) return;
                              await AppDatabase.instance.addCustomLocality(text);
                              _localityController.clear();
                              if (mounted) setState(() {});
                            },
                          ),
                        ),
                      ],
                    ),
                    if (customLocalities.isNotEmpty) ...[
                      const SizedBox(height: 12),
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: customLocalities.map((loc) {
                          return InputChip(
                            label: Text(loc, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600)),
                            backgroundColor: const Color(0xFFEAEBFA),
                            onDeleted: () async {
                              await AppDatabase.instance.removeCustomLocality(loc);
                              if (mounted) setState(() {});
                            },
                          );
                        }).toList(),
                      ),
                    ],
                  ],
                ),
              );
            },
          ),
          const SizedBox(height: 14),

          AppTheme.secondaryButton(
            label: 'Logout',
            onPressed: () => AuthService.instance.logout(),
          ),
        ],
      ),
    );
  }
}
