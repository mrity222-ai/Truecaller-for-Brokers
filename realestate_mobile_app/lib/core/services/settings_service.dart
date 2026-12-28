import 'dart:convert';
import 'dart:io';
import 'package:path_provider/path_provider.dart';

class AppSettingsModel {
  String brokerName;
  String agencyName;
  String reraNumber;
  String brokerPhone;
  bool isLocalOnlyMode;
  String serverUrl;
  String lastSynced;
  bool isFloatingCardEnabled;
  String dockPosition;
  String overlayTriggerFilter;
  bool autoPostCallPopup;
  bool isKeywordSpotterEnabled;
  bool cloudAiConsent;
  String aiLanguage;
  int coldWarningDays;
  bool morningBriefingAlert;
  String whatsappSignature;

  AppSettingsModel({
    this.brokerName = 'Broker Profile',
    this.agencyName = 'Agency Name',
    this.reraNumber = 'Not Set',
    this.brokerPhone = 'Add Mobile Number',
    this.isLocalOnlyMode = true,
    this.serverUrl = 'http://localhost:8080',
    this.lastSynced = 'Not synced yet (Local Mode)',
    this.isFloatingCardEnabled = true,
    this.dockPosition = 'Bottom',
    this.overlayTriggerFilter = 'Clients & Unknown',
    this.autoPostCallPopup = true,
    this.isKeywordSpotterEnabled = true,
    this.cloudAiConsent = true,
    this.aiLanguage = 'Hinglish',
    this.coldWarningDays = 5,
    this.morningBriefingAlert = true,
    this.whatsappSignature = 'Site visit ya property details ke liye call ya WhatsApp karein.',
  });

  Map<String, dynamic> toJson() => {
        'brokerName': brokerName,
        'agencyName': agencyName,
        'reraNumber': reraNumber,
        'brokerPhone': brokerPhone,
        'isLocalOnlyMode': isLocalOnlyMode,
        'serverUrl': serverUrl,
        'lastSynced': lastSynced,
        'isFloatingCardEnabled': isFloatingCardEnabled,
        'dockPosition': dockPosition,
        'overlayTriggerFilter': overlayTriggerFilter,
        'autoPostCallPopup': autoPostCallPopup,
        'isKeywordSpotterEnabled': isKeywordSpotterEnabled,
        'cloudAiConsent': cloudAiConsent,
        'aiLanguage': aiLanguage,
        'coldWarningDays': coldWarningDays,
        'morningBriefingAlert': morningBriefingAlert,
        'whatsappSignature': whatsappSignature,
      };

  factory AppSettingsModel.fromJson(Map<String, dynamic> json) => AppSettingsModel(
        brokerName: json['brokerName'] as String? ?? 'Broker Profile',
        agencyName: json['agencyName'] as String? ?? 'Agency Name',
        reraNumber: json['reraNumber'] as String? ?? 'Not Set',
        brokerPhone: json['brokerPhone'] as String? ?? 'Add Mobile Number',
        isLocalOnlyMode: json['isLocalOnlyMode'] as bool? ?? true,
        serverUrl: json['serverUrl'] as String? ?? 'http://localhost:8080',
        lastSynced: json['lastSynced'] as String? ?? 'Not synced yet (Local Mode)',
        isFloatingCardEnabled: json['isFloatingCardEnabled'] as bool? ?? true,
        dockPosition: json['dockPosition'] as String? ?? 'Bottom',
        overlayTriggerFilter: json['overlayTriggerFilter'] as String? ?? 'Clients & Unknown',
        autoPostCallPopup: json['autoPostCallPopup'] as bool? ?? true,
        isKeywordSpotterEnabled: json['isKeywordSpotterEnabled'] as bool? ?? true,
        cloudAiConsent: json['cloudAiConsent'] as bool? ?? true,
        aiLanguage: json['aiLanguage'] as String? ?? 'Hinglish',
        coldWarningDays: json['coldWarningDays'] as int? ?? 5,
        morningBriefingAlert: json['morningBriefingAlert'] as bool? ?? true,
        whatsappSignature: json['whatsappSignature'] as String? ??
            'Site visit ya property details ke liye call ya WhatsApp karein.',
      );
}

class SettingsService {
  static final SettingsService instance = SettingsService._internal();
  SettingsService._internal();

  AppSettingsModel _current = AppSettingsModel();
  AppSettingsModel get current => _current;

  Future<AppSettingsModel> load() async {
    try {
      final dir = await getApplicationDocumentsDirectory();
      final file = File('${dir.path}/broker_app_settings.json');
      if (await file.exists()) {
        final raw = await file.readAsString();
        _current = AppSettingsModel.fromJson(jsonDecode(raw) as Map<String, dynamic>);
      }
    } catch (_) {
      // Fallback to in-memory defaults in test/headless environments
    }
    return _current;
  }

  Future<void> save(AppSettingsModel updated) async {
    _current = updated;
    try {
      final dir = await getApplicationDocumentsDirectory();
      final file = File('${dir.path}/broker_app_settings.json');
      await file.writeAsString(jsonEncode(updated.toJson()));
    } catch (_) {
      // Safe no-op if filesystem is unavailable
    }
  }
}
