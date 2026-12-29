import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:path_provider/path_provider.dart';
import 'package:uuid/uuid.dart';
import '../network/api_client.dart';
import '../native_bridge/call_overlay_bridge.dart';
import '../services/auth_service.dart';
import '../services/settings_service.dart';
import 'package:intl/intl.dart';
import 'models/lead_entity.dart';
import 'models/sales_stage_entity.dart';
import 'models/interaction_log_entity.dart';
import 'models/inventory_entity.dart';

class AppDatabase {
  static final AppDatabase instance = AppDatabase._internal();
  AppDatabase._internal();

  static const List<String> defaultPropertyTypes = [
    '1BHK',
    '2BHK',
    '3BHK',
    '4BHK',
    'Villa',
    'Plot',
    'Shop',
    'Commercial',
  ];

  bool _isInitialized = false;
  final Map<String, LeadEntity> _leadsMap = {};
  final Map<String, SalesStageEntity> _stagesMap = {};
  final List<InteractionLogEntity> _logsList = [];
  final List<InventoryEntity> _inventoryList = [];
  final List<String> _propertyTypes = List<String>.from(defaultPropertyTypes);
  final Map<String, List<String>> _customLocalitiesByCompany = {};
  final Map<String, String> _contactCategories = {};
  final Map<String, Future<void>> _phoneLocks = {};
  final Set<String> _pendingSyncPhones = {};
  final ValueNotifier<int> dataVersionNotifier = ValueNotifier<int>(0);
  final ValueNotifier<String> followUpFilterNotifier = ValueNotifier<String>('none');

  void _notifyDataChanged() {
    dataVersionNotifier.value = dataVersionNotifier.value + 1;
  }

  Future<void> init() async {
    if (_isInitialized) return;

    // Load Default Stages
    for (var stage in SalesStageEntity.defaultStages) {
      _stagesMap[stage.id] = stage;
    }

    await _loadFromLocalStorage();
    await _saveToLocalStorage();

    _isInitialized = true;
  }

  // File persistence helpers
  Future<File?> _getLocalFile(String filename) async {
    try {
      final dir = await getApplicationDocumentsDirectory();
      return File('${dir.path}/$filename');
    } catch (e) {
      return null;
    }
  }

  Future<void> _saveToLocalStorage() async {
    try {
      final file = await _getLocalFile('crm_leads_store.json');
      if (file == null) return;

      final data = {
        'leads': _leadsMap.values.map((l) => l.toJson()).toList(),
        'logs': _logsList.map((l) => l.toJson()).toList(),
        'inventories': _inventoryList.map((i) => i.toJson()).toList(),
        'propertyTypes': _propertyTypes,
        'customLocalitiesByCompany': _customLocalitiesByCompany,
        'contactCategories': _contactCategories,
      };
      await file.writeAsString(jsonEncode(data));
    } catch (e) {
      debugPrint('Error saving to local storage: $e');
    }
  }

  Future<void> _loadFromLocalStorage() async {
    try {
      final file = await _getLocalFile('crm_leads_store.json');
      if (file == null || !await file.exists()) return;

      final content = await file.readAsString();
      final data = jsonDecode(content) as Map<String, dynamic>;

      if (data.containsKey('leads')) {
        final list = data['leads'] as List;
        for (var item in list) {
          final lead = LeadEntity.fromJson(item as Map<String, dynamic>);
          _leadsMap[lead.id] = lead;
        }
      }

      if (data.containsKey('logs')) {
        final list = data['logs'] as List;
        for (var item in list) {
          _logsList.add(InteractionLogEntity.fromJson(item as Map<String, dynamic>));
        }
      }

      if (data.containsKey('inventories')) {
        final list = data['inventories'] as List;
        _inventoryList.clear();
        for (var item in list) {
          _inventoryList.add(InventoryEntity.fromJson(item as Map<String, dynamic>));
        }
      }

      if (data.containsKey('propertyTypes')) {
        final list = data['propertyTypes'] as List;
        for (var raw in list) {
          final val = raw.toString().trim();
          if (val.isNotEmpty && !_propertyTypes.any((t) => t.toLowerCase() == val.toLowerCase())) {
            _propertyTypes.add(val);
          }
        }
      }

      if (data.containsKey('customLocalitiesByCompany') && data['customLocalitiesByCompany'] is Map) {
        _customLocalitiesByCompany.clear();
        final map = data['customLocalitiesByCompany'] as Map;
        map.forEach((companyKey, rawList) {
          if (rawList is List) {
            _customLocalitiesByCompany[companyKey.toString()] = rawList
                .map((e) => e.toString().trim())
                .where((s) => s.isNotEmpty)
                .toList();
          }
        });
      }

      if (data.containsKey('contactCategories') && data['contactCategories'] is Map) {
        _contactCategories.clear();
        final map = data['contactCategories'] as Map;
        map.forEach((phoneKey, rawCategory) {
          final key = _tail10(phoneKey.toString());
          final val = rawCategory.toString().trim().toLowerCase();
          if (key.isNotEmpty && val.isNotEmpty) {
            _contactCategories[key] = val;
          }
        });
      }
    } catch (e) {
      debugPrint('Error loading from local storage: $e');
    }
  }

  // --- CRUD API ---

  List<String> getPropertyTypes() {
    final result = List<String>.from(_propertyTypes);
    for (final lead in _leadsMap.values) {
      final t = lead.inventoryType.trim();
      if (t.isNotEmpty && !result.any((x) => x.toLowerCase() == t.toLowerCase())) {
        result.add(t);
      }
    }
    return result;
  }

  Future<String> addPropertyType(String rawType) async {
    final clean = rawType.trim();
    if (clean.isEmpty) return '2BHK';
    final existingIdx = _propertyTypes.indexWhere((t) => t.toLowerCase() == clean.toLowerCase());
    if (existingIdx >= 0) {
      return _propertyTypes[existingIdx];
    }
    _propertyTypes.add(clean);
    await _saveToLocalStorage();
    _notifyDataChanged();
    return clean;
  }

  String _currentCompanyScopeKey() {
    final cid = AuthService.instance.currentSession?.companyId ?? '';
    return cid.trim().isNotEmpty ? cid.trim() : 'default';
  }

  List<String> getCustomLocalities() {
    final key = _currentCompanyScopeKey();
    return List<String>.from(_customLocalitiesByCompany[key] ?? const []);
  }

  Future<void> addCustomLocality(String rawLocality) async {
    final clean = rawLocality.trim();
    if (clean.isEmpty) return;
    final key = _currentCompanyScopeKey();
    final list = _customLocalitiesByCompany.putIfAbsent(key, () => []);
    if (list.any((e) => e.toLowerCase() == clean.toLowerCase())) return;
    list.add(clean);
    await _saveToLocalStorage();
    _notifyDataChanged();
  }

  Future<void> removeCustomLocality(String locality) async {
    final key = _currentCompanyScopeKey();
    final list = _customLocalitiesByCompany[key];
    if (list == null) return;
    list.removeWhere((e) => e.toLowerCase() == locality.trim().toLowerCase());
    await _saveToLocalStorage();
    _notifyDataChanged();
  }

  List<LeadEntity> getAllLeads() {
    final list = _leadsMap.values.toList();
    list.sort((a, b) => b.updatedAt.compareTo(a.updatedAt));
    return list;
  }

  List<LeadEntity> getLeadsByStage(String stageId) {
    if (stageId == 'all') return getAllLeads();
    final list = _leadsMap.values.where((l) => l.currentStageId == stageId).toList();
    list.sort((a, b) => b.updatedAt.compareTo(a.updatedAt));
    return list;
  }

  String _tail10(String phone) {
    final digits = phone.replaceAll(RegExp(r'\D'), '');
    if (digits.length > 10) return digits.substring(digits.length - 10);
    return digits;
  }

  LeadEntity? getLeadByPhone(String phone) {
    final target = _tail10(phone);
    if (target.isEmpty) return null;
    for (var lead in _leadsMap.values) {
      final leadTail = _tail10(lead.phoneNumber);
      if (leadTail.isNotEmpty && leadTail == target) {
        return lead;
      }
    }
    return null;
  }

  String getContactCategory(String phoneNumber) {
    final key = _tail10(phoneNumber);
    if (key.isEmpty) return 'client';
    return _contactCategories[key] ?? 'client';
  }

  Future<void> setContactCategory(String phoneNumber, String category) async {
    final key = _tail10(phoneNumber);
    if (key.isEmpty) return;
    final clean = category.trim().toLowerCase();
    if (clean.isEmpty || clean == 'client') {
      _contactCategories.remove(key);
    } else {
      _contactCategories[key] = clean;
    }
    await _saveToLocalStorage();
    await _syncNativeCallerCache();
    _notifyDataChanged();
  }

  String _formatQuotation(double budgetInr) {
    if (budgetInr <= 0) return 'Not quoted';
    if (budgetInr >= 10000000) {
      final cr = budgetInr / 10000000;
      return '₹${cr.toStringAsFixed(cr == cr.roundToDouble() ? 0 : 2)} Cr';
    }
    final lakhs = budgetInr / 100000;
    return '₹${lakhs.toStringAsFixed(lakhs == lakhs.roundToDouble() ? 0 : 1)} Lakh';
  }

  Future<void> _syncNativeCallerCache() async {
    try {
      final Map<String, Map<String, String>> cache = {};
      for (final lead in _leadsMap.values) {
        final key = _tail10(lead.phoneNumber);
        if (key.isEmpty) continue;
        final stageName = _stagesMap[lead.currentStageId]?.stageName ?? lead.currentStageId;
        final logs = getLogsForLead(lead.id);
        final lastLog = logs.isNotEmpty ? logs.first : null;
        final quotation = _formatQuotation(lead.budgetInr);
        final locPart = (lead.preferredLocation.trim().isNotEmpty && lead.preferredLocation != 'Not Specified')
            ? ' in ${lead.preferredLocation.trim()}'
            : '';
        final summary = (lastLog != null && lastLog.hindiSummary.trim().isNotEmpty)
            ? lastLog.hindiSummary.trim()
            : '${lead.inventoryType}$locPart · $quotation';
        final icebreaker = (lastLog != null && lastLog.actionItem.trim().isNotEmpty)
            ? lastLog.actionItem.trim()
            : 'Follow up on ${lead.inventoryType} requirement';
        final lastCallDt = lastLog?.createdAt ?? lead.lastContactedAt;
        final lastCallDate = DateFormat('dd MMM yyyy, hh:mm a').format(lastCallDt);
        final rawTotal = (lead.customFieldsData['totalCallCount'] as num?)?.toInt() ?? 0;
        final totalCalls = rawTotal > logs.length ? rawTotal : logs.length;
        final safeTotalCalls = totalCalls > 0 ? totalCalls : 1;

        cache[key] = {
          'name': lead.name,
          'stage': stageName,
          'lastSummary': summary,
          'icebreaker': icebreaker,
          'quotation': quotation,
          'lastCallDate': lastCallDate,
          'totalCalls': safeTotalCalls.toString(),
          'category': getContactCategory(lead.phoneNumber),
        };
      }

      // Include family / not_interested numbers even if not saved as CRM leads
      for (final entry in _contactCategories.entries) {
        if (!cache.containsKey(entry.key)) {
          final isFamily = entry.value == 'family';
          cache[entry.key] = {
            'name': '',
            'stage': isFamily ? 'Family / Personal' : 'Not Interested',
            'lastSummary': isFamily ? 'Marked as Family / Personal contact' : 'Marked as Not Interested',
            'icebreaker': '',
            'quotation': 'N/A',
            'lastCallDate': '',
            'totalCalls': '0',
            'category': entry.value,
          };
        }
      }

      await CallOverlayBridge.syncCallerCache(jsonEncode(cache));
    } catch (_) {
      // ignore cache sync errors in background
    }
  }

  Future<bool> syncLeadsFromServer() async {
    if (!AuthService.instance.isLoggedIn) return false;
    try {
      // Wait for any in-flight local save/patch/interaction sync so we never overwrite fresh summaries
      if (_phoneLocks.isNotEmpty) {
        await Future.wait(_phoneLocks.values.toList());
      }
      final res = await ApiClient.instance.get('/api/v1/broker/leads');
      if (res.data is! List) return false;

      final List<dynamic> list = res.data as List<dynamic>;
      final Map<String, LeadEntity> nextLeads = {};
      final Map<String, String> phoneTailToLeadId = {};
      final Map<String, String> idRemap = {};
      final List<InteractionLogEntity> nextLogs = [];

      // Index current local leads by tail10 so we preserve recordings & newer unsynced updates
      final Map<String, LeadEntity> localByTail = {};
      for (final local in _leadsMap.values) {
        final t = _tail10(local.phoneNumber);
        if (t.isNotEmpty) {
          final prev = localByTail[t];
          if (prev == null || local.updatedAt.isAfter(prev.updatedAt)) {
            localByTail[t] = local;
          }
        }
      }

      for (final raw in list) {
        if (raw is! Map) continue;
        final map = Map<String, dynamic>.from(raw);
        final id = map['id']?.toString() ?? const Uuid().v4();

        Map<String, dynamic> customData = {};
        final customRaw = map['customStageDataJson']?.toString();
        if (customRaw != null && customRaw.isNotEmpty) {
          try {
            final decoded = jsonDecode(customRaw);
            if (decoded is Map<String, dynamic>) customData = decoded;
          } catch (_) {}
        }

        final createdAt = DateTime.tryParse(map['createdAt']?.toString() ?? '') ?? DateTime.now();
        final updatedAt = DateTime.tryParse(map['updatedAt']?.toString() ?? '') ?? createdAt;
        final lastContacted = DateTime.tryParse(map['lastContactedAt']?.toString() ?? '') ?? updatedAt;

        final rawPhone = map['clientPhone']?.toString() ?? '';
        final tail = _tail10(rawPhone);
        final localMatch = tail.isNotEmpty ? localByTail[tail] : null;
        if (localMatch != null) {
          final localRec = localMatch.customFieldsData['lastRecordingPath']?.toString() ?? '';
          final serverRec = customData['lastRecordingPath']?.toString() ?? '';
          if (localRec.isNotEmpty && serverRec.isEmpty) {
            customData['lastRecordingPath'] = localRec;
          }
          final localFollow = localMatch.customFieldsData['nextFollowUpDate']?.toString() ?? '';
          final serverFollow = customData['nextFollowUpDate']?.toString() ?? '';
          if (localFollow.isNotEmpty && serverFollow.isEmpty) {
            customData['nextFollowUpDate'] = localFollow;
          }
        }

        final keepLocal = localMatch != null &&
            (_pendingSyncPhones.contains(tail) ||
                !localMatch.isSynced ||
                localMatch.updatedAt.isAfter(updatedAt));

        final incoming = keepLocal
            ? localMatch.copyWith(isSynced: localMatch.isSynced)
            : LeadEntity(
                id: id,
                name: map['clientName']?.toString() ?? 'Client',
                phoneNumber: rawPhone,
                currentStageId: map['currentStageId']?.toString() ?? 'new_lead',
                budgetInr: (map['budgetInr'] as num?)?.toDouble() ?? 0.0,
                preferredLocation: map['preferredLocation']?.toString() ?? '',
                inventoryType: map['inventoryType']?.toString() ?? '3BHK',
                customFieldsData: customData,
                isSynced: true,
                lastContactedAt: lastContacted,
                createdAt: createdAt,
                updatedAt: updatedAt,
              );

        final effectiveId = incoming.id;
        String targetId = effectiveId;
        if (tail.isNotEmpty && phoneTailToLeadId.containsKey(tail)) {
          final existingId = phoneTailToLeadId[tail]!;
          final existingLead = nextLeads[existingId]!;
          if (incoming.updatedAt.isAfter(existingLead.updatedAt)) {
            nextLeads.remove(existingId);
            nextLeads[effectiveId] = incoming;
            phoneTailToLeadId[tail] = effectiveId;
            idRemap[existingId] = effectiveId;
            targetId = effectiveId;
          } else {
            idRemap[effectiveId] = existingId;
            targetId = existingId;
          }
        } else {
          nextLeads[effectiveId] = incoming;
          if (tail.isNotEmpty) phoneTailToLeadId[tail] = effectiveId;
        }

        final localLogsById = <String, String?>{};
        for (final prevLog in _logsList) {
          if (prevLog.audioRecordingPath != null && prevLog.audioRecordingPath!.isNotEmpty) {
            localLogsById[prevLog.id] = prevLog.audioRecordingPath;
          }
        }

        final rawInteractions = map['interactions'];
        if (rawInteractions is List) {
          for (final rawInt in rawInteractions) {
            if (rawInt is! Map) continue;
            final iMap = Map<String, dynamic>.from(rawInt);
            final intId = iMap['id']?.toString() ?? const Uuid().v4();
            nextLogs.add(InteractionLogEntity(
              id: intId,
              leadId: targetId,
              phoneNumber: iMap['clientPhone']?.toString() ?? rawPhone,
              durationSeconds: (iMap['durationSeconds'] as num?)?.toInt() ?? 0,
              hindiSummary: iMap['hindiSummary']?.toString() ?? '',
              actionItem: iMap['actionItem']?.toString() ?? '',
              followUpDate: DateTime.tryParse(iMap['followUpDate']?.toString() ?? ''),
              audioRecordingPath: localLogsById[intId] ?? incoming.customFieldsData['lastRecordingPath']?.toString(),
              createdAt: DateTime.tryParse(iMap['createdAt']?.toString() ?? '') ?? DateTime.now(),
            ));
          }
        }
        if (keepLocal) {
          for (final prevLog in _logsList) {
            if (prevLog.leadId == localMatch.id &&
                !nextLogs.any((nl) => nl.id == prevLog.id || (nl.hindiSummary == prevLog.hindiSummary && nl.createdAt.difference(prevLog.createdAt).inSeconds.abs() < 5))) {
              nextLogs.insert(0, prevLog);
            }
          }
        }
      }

      // Preserve any brand-new local unsynced leads that aren't on the server yet
      for (final local in _leadsMap.values) {
        final tail = _tail10(local.phoneNumber);
        if (tail.isNotEmpty && !phoneTailToLeadId.containsKey(tail) && (!local.isSynced || _pendingSyncPhones.contains(tail))) {
          nextLeads[local.id] = local;
          phoneTailToLeadId[tail] = local.id;
          for (final prevLog in _logsList.where((l) => l.leadId == local.id)) {
            nextLogs.insert(0, prevLog);
          }
        }
      }

      if (idRemap.isNotEmpty) {
        for (int i = 0; i < nextLogs.length; i++) {
          final mapped = idRemap[nextLogs[i].leadId];
          if (mapped != null) {
            final l = nextLogs[i];
            nextLogs[i] = InteractionLogEntity(
              id: l.id,
              leadId: mapped,
              phoneNumber: l.phoneNumber,
              durationSeconds: l.durationSeconds,
              hindiSummary: l.hindiSummary,
              actionItem: l.actionItem,
              followUpDate: l.followUpDate,
              audioRecordingPath: l.audioRecordingPath,
              createdAt: l.createdAt,
            );
          }
        }
      }

      nextLogs.sort((a, b) => b.createdAt.compareTo(a.createdAt));

      _leadsMap
        ..clear()
        ..addAll(nextLeads);
      _logsList
        ..clear()
        ..addAll(nextLogs);
      await _saveToLocalStorage();
      await _syncNativeCallerCache();
      _notifyDataChanged();
      return true;
    } catch (e) {
      debugPrint('Failed to sync leads from server: $e');
      return false;
    }
  }

  Future<void> saveLead(LeadEntity lead) async {
    final existing = _leadsMap[lead.id];
    _leadsMap[lead.id] = lead;
    await _saveToLocalStorage();
    _notifyDataChanged();

    final lockKey = _tail10(lead.phoneNumber);
    unawaited(_queuePhoneWork(lockKey, () async {
      await _syncNativeCallerCache();
      if (!AuthService.instance.isLoggedIn) return;
      try {
        final body = {
          'clientName': lead.name,
          'clientPhone': lead.phoneNumber,
          'currentStageId': lead.currentStageId,
          'budgetInr': lead.budgetInr,
          'preferredLocation': lead.preferredLocation,
          'inventoryType': lead.inventoryType,
          'customStageDataJson': jsonEncode(lead.customFieldsData),
        };

        if (existing != null && existing.isSynced) {
          await ApiClient.instance.patch('/api/v1/broker/leads/${lead.id}', data: body);
          if (_leadsMap[lead.id] != null) {
            _leadsMap[lead.id] = _leadsMap[lead.id]!.copyWith(isSynced: true);
          }
        } else {
          final res = await ApiClient.instance.post('/api/v1/broker/leads', data: body);
          if (res.data is Map && res.data['id'] != null) {
            final serverId = res.data['id'].toString();
            final latestLocal = _leadsMap[lead.id] ?? lead;
            if (serverId != lead.id) {
              _leadsMap.remove(lead.id);
              _remapLogsLeadId(lead.id, serverId);
            }
            _leadsMap[serverId] = LeadEntity(
              id: serverId,
              name: latestLocal.name,
              phoneNumber: latestLocal.phoneNumber,
              currentStageId: latestLocal.currentStageId,
              budgetInr: latestLocal.budgetInr,
              preferredLocation: latestLocal.preferredLocation,
              inventoryType: latestLocal.inventoryType,
              customFieldsData: latestLocal.customFieldsData,
              isSynced: true,
              lastContactedAt: latestLocal.lastContactedAt,
              createdAt: latestLocal.createdAt,
              updatedAt: latestLocal.updatedAt,
            );
          }
        }
        await _saveToLocalStorage();
        await _syncNativeCallerCache();
        _notifyDataChanged();
      } catch (e) {
        debugPrint('Lead sync error (saved locally): $e');
      }
    }));
  }

  Future<void> deleteLead(String id) async {
    final existing = _leadsMap.remove(id);
    _logsList.removeWhere((log) => log.leadId == id);
    await _saveToLocalStorage();
    await _syncNativeCallerCache();
    _notifyDataChanged();

    if (existing != null && existing.isSynced && AuthService.instance.isLoggedIn) {
      try {
        await ApiClient.instance.delete('/api/v1/broker/leads/$id');
      } catch (e) {
        debugPrint('Lead delete sync error: $e');
      }
    }
  }

  List<SalesStageEntity> getAllStages() => _stagesMap.values.toList();

  SalesStageEntity? getStageById(String stageId) => _stagesMap[stageId];

  List<InteractionLogEntity> getLogsForLead(String leadId) {
    return _logsList.where((log) => log.leadId == leadId).toList();
  }

  DateTime? getNextFollowUpDate(LeadEntity lead) {
    final raw = lead.customFieldsData['nextFollowUpDate']?.toString().trim() ?? '';
    if (raw.isNotEmpty) {
      final parsed = DateTime.tryParse(raw);
      if (parsed != null) return DateTime(parsed.year, parsed.month, parsed.day);
    }
    for (final log in _logsList) {
      if (log.leadId == lead.id && log.followUpDate != null) {
        final d = log.followUpDate!;
        return DateTime(d.year, d.month, d.day);
      }
    }
    return null;
  }

  /// 0 = Overdue, 1 = Today, 2 = Upcoming, 3 = No follow-up
  int getFollowUpPriority(DateTime? date) {
    if (date == null) return 3;
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    final dayOnly = DateTime(date.year, date.month, date.day);
    if (dayOnly.isBefore(today)) return 0;
    if (dayOnly.isAtSameMomentAs(today)) return 1;
    return 2;
  }

  List<LeadEntity> sortByFollowUpPriority(List<LeadEntity> input) {
    final list = List<LeadEntity>.from(input);
    list.sort((a, b) {
      final da = getNextFollowUpDate(a);
      final db = getNextFollowUpDate(b);
      final pa = getFollowUpPriority(da);
      final pb = getFollowUpPriority(db);
      if (pa != pb) return pa.compareTo(pb);
      if (da != null && db != null) {
        final cmp = da.compareTo(db);
        if (cmp != 0) return cmp;
      }
      return b.updatedAt.compareTo(a.updatedAt);
    });
    return list;
  }

  List<LeadEntity> sortLatestFollowUpsFirst(List<LeadEntity> input) {
    final list = List<LeadEntity>.from(input);
    list.sort((a, b) {
      final byUpdated = b.updatedAt.compareTo(a.updatedAt);
      if (byUpdated != 0) return byUpdated;
      final da = getNextFollowUpDate(a);
      final db = getNextFollowUpDate(b);
      if (da != null && db != null) return db.compareTo(da);
      return 0;
    });
    return list;
  }

  Future<void> _queuePhoneWork(String lockKey, Future<void> Function() task) {
    final prev = lockKey.isNotEmpty ? _phoneLocks[lockKey] : null;
    if (lockKey.isNotEmpty) _pendingSyncPhones.add(lockKey);
    late final Future<void> run;
    run = () async {
      if (prev != null) {
        try {
          await prev;
        } catch (_) {}
      }
      try {
        await task();
      } finally {
        if (lockKey.isNotEmpty && identical(_phoneLocks[lockKey], run)) {
          _phoneLocks.remove(lockKey);
          _pendingSyncPhones.remove(lockKey);
        }
      }
    }();
    if (lockKey.isNotEmpty) {
      _phoneLocks[lockKey] = run;
    }
    return run;
  }

  void _remapLogsLeadId(String oldId, String newId) {
    for (int i = 0; i < _logsList.length; i++) {
      if (_logsList[i].leadId == oldId) {
        final l = _logsList[i];
        _logsList[i] = InteractionLogEntity(
          id: l.id,
          leadId: newId,
          phoneNumber: l.phoneNumber,
          durationSeconds: l.durationSeconds,
          hindiSummary: l.hindiSummary,
          actionItem: l.actionItem,
          followUpDate: l.followUpDate,
          createdAt: l.createdAt,
        );
      }
    }
  }

  Future<void> markLeadCallsSeen(String leadId) async {
    final existing = _leadsMap[leadId];
    if (existing == null) return;
    final updatedCustom = Map<String, dynamic>.from(existing.customFieldsData);
    final prevUnread = (updatedCustom['unreadCallCount'] as num?)?.toInt() ?? 0;
    if (prevUnread == 0) return;

    updatedCustom['unreadCallCount'] = 0;
    final updatedLead = LeadEntity(
      id: existing.id,
      name: existing.name,
      phoneNumber: existing.phoneNumber,
      currentStageId: existing.currentStageId,
      budgetInr: existing.budgetInr,
      preferredLocation: existing.preferredLocation,
      inventoryType: existing.inventoryType,
      customFieldsData: updatedCustom,
      isClient: existing.isClient,
      isSynced: existing.isSynced,
      lastContactedAt: existing.lastContactedAt,
      createdAt: existing.createdAt,
      updatedAt: existing.updatedAt,
    );
    _leadsMap[leadId] = updatedLead;
    _notifyDataChanged();
    await _saveToLocalStorage();

    final lockKey = _tail10(existing.phoneNumber);
    unawaited(_queuePhoneWork(lockKey, () async {
      final current = getLeadByPhone(existing.phoneNumber) ?? updatedLead;
      if (!current.isSynced || !AuthService.instance.isLoggedIn) return;
      try {
        await ApiClient.instance.patch('/api/v1/broker/leads/${current.id}', data: {
          'customStageDataJson': jsonEncode(current.customFieldsData),
        });
      } catch (e) {
        debugPrint('Failed to sync markLeadCallsSeen: $e');
      }
    }));
  }

  Future<LeadEntity> saveInteractionAndLead({
    required String phoneNumber,
    required String name,
    required String stageId,
    required double budgetInr,
    required String location,
    required String inventoryType,
    required String hindiSummary,
    required String actionItem,
    DateTime? followUpDate,
    Map<String, dynamic> customFields = const {},
    bool incrementCallCount = false,
  }) async {
    final now = DateTime.now();
    var existingLead = getLeadByPhone(phoneNumber);

    final String leadId = existingLead?.id ?? const Uuid().v4();

    final List<String> existingRemarks = [];
    final rawHistory = existingLead?.customFieldsData['remarksHistory'];
    if (rawHistory is List) {
      existingRemarks.addAll(rawHistory.map((e) => e.toString()));
    }
    if (hindiSummary.trim().isNotEmpty) {
      final stamp = DateFormat('dd MMM hh:mm a').format(now);
      existingRemarks.insert(0, '[$stamp] ${hindiSummary.trim()}');
    }

    if (inventoryType.trim().isNotEmpty) {
      final existingIdx = _propertyTypes.indexWhere((t) => t.toLowerCase() == inventoryType.trim().toLowerCase());
      if (existingIdx < 0) {
        _propertyTypes.add(inventoryType.trim());
      }
    }

    final existingRecPath = existingLead?.customFieldsData['lastRecordingPath']?.toString() ?? '';
    final incomingRecPath = customFields['lastRecordingPath']?.toString() ?? '';
    final resolvedRecPath = incomingRecPath.isNotEmpty ? incomingRecPath : existingRecPath;

    final mergedCustom = <String, dynamic>{
      ...(existingLead?.customFieldsData ?? {}),
      ...customFields,
      if (existingRemarks.isNotEmpty) 'remarksHistory': existingRemarks,
      if (followUpDate != null) 'nextFollowUpDate': DateFormat('yyyy-MM-dd').format(followUpDate),
      if (resolvedRecPath.isNotEmpty) 'lastRecordingPath': resolvedRecPath,
    };

    if (incrementCallCount) {
      final prevUnread = (existingLead?.customFieldsData['unreadCallCount'] as num?)?.toInt() ?? 0;
      final prevTotal = (existingLead?.customFieldsData['totalCallCount'] as num?)?.toInt() ?? 0;
      mergedCustom['unreadCallCount'] = prevUnread + 1;
      mergedCustom['totalCallCount'] = prevTotal + 1;
    }

    final resolvedName = (name.isNotEmpty && !name.startsWith('Caller ('))
        ? name
        : (existingLead != null && !existingLead.name.startsWith('Caller (')
            ? existingLead.name
            : (name.isNotEmpty ? name : 'Client ($phoneNumber)'));

    final updatedLead = LeadEntity(
      id: leadId,
      name: resolvedName,
      phoneNumber: existingLead != null && existingLead.phoneNumber.trim().isNotEmpty
          ? existingLead.phoneNumber
          : phoneNumber,
      currentStageId: stageId,
      budgetInr: budgetInr > 0 ? budgetInr : (existingLead?.budgetInr ?? 0),
      preferredLocation: (location.isNotEmpty && location != 'Not Specified')
          ? location
          : (existingLead?.preferredLocation ?? 'Not Specified'),
      inventoryType: inventoryType.isNotEmpty ? inventoryType : (existingLead?.inventoryType ?? '2BHK'),
      customFieldsData: mergedCustom,
      isSynced: existingLead?.isSynced ?? false,
      lastContactedAt: now,
      createdAt: existingLead?.createdAt ?? now,
      updatedAt: now,
    );

    // Instant local update so UI closes immediately without lag
    _leadsMap[leadId] = updatedLead;
    final log = InteractionLogEntity(
      id: const Uuid().v4(),
      leadId: leadId,
      phoneNumber: updatedLead.phoneNumber,
      durationSeconds: 60,
      hindiSummary: hindiSummary,
      actionItem: actionItem,
      followUpDate: followUpDate,
      audioRecordingPath: resolvedRecPath.isNotEmpty ? resolvedRecPath : null,
      createdAt: now,
    );
    _logsList.insert(0, log);
    _notifyDataChanged();
    await _saveToLocalStorage();

    // Background per-phone queued sync (prevents duplicates AND keeps UI snappy)
    final lockKey = _tail10(phoneNumber);
    unawaited(_queuePhoneWork(lockKey, () async {
      await _syncNativeCallerCache();
      if (!AuthService.instance.isLoggedIn) return;
      try {
        final current = getLeadByPhone(phoneNumber) ?? updatedLead;
        String targetLeadId = current.id;
        if (!current.isSynced) {
          final createRes = await ApiClient.instance.post('/api/v1/broker/leads', data: {
            'clientName': current.name,
            'clientPhone': current.phoneNumber,
            'currentStageId': current.currentStageId,
            'budgetInr': current.budgetInr,
            'preferredLocation': current.preferredLocation,
            'inventoryType': current.inventoryType,
            'customStageDataJson': jsonEncode(current.customFieldsData),
          });
          if (createRes.data is Map && createRes.data['id'] != null) {
            targetLeadId = createRes.data['id'].toString();
            final latestLocal = _leadsMap[current.id] ?? current;
            if (targetLeadId != current.id) {
              _leadsMap.remove(current.id);
              _remapLogsLeadId(current.id, targetLeadId);
            }
            _leadsMap[targetLeadId] = LeadEntity(
              id: targetLeadId,
              name: latestLocal.name,
              phoneNumber: latestLocal.phoneNumber,
              currentStageId: latestLocal.currentStageId,
              budgetInr: latestLocal.budgetInr,
              preferredLocation: latestLocal.preferredLocation,
              inventoryType: latestLocal.inventoryType,
              customFieldsData: latestLocal.customFieldsData,
              isSynced: true,
              lastContactedAt: latestLocal.lastContactedAt,
              createdAt: latestLocal.createdAt,
              updatedAt: latestLocal.updatedAt,
            );
          }
        } else {
          await ApiClient.instance.patch('/api/v1/broker/leads/$targetLeadId', data: {
            'clientPhone': current.phoneNumber,
            'currentStageId': current.currentStageId,
            'budgetInr': current.budgetInr,
            'preferredLocation': current.preferredLocation,
            'inventoryType': current.inventoryType,
            'customStageDataJson': jsonEncode(current.customFieldsData),
          });
        }

        await ApiClient.instance.post('/api/v1/broker/leads/$targetLeadId/interactions', data: {
          'disposition': actionItem,
          'note': hindiSummary,
          'followUp': followUpDate != null ? followUpDate.toIso8601String() : '',
          'nextStageId': stageId,
        });
        if (_leadsMap[targetLeadId] != null) {
          _leadsMap[targetLeadId] = _leadsMap[targetLeadId]!.copyWith(isSynced: true);
        }
        await _saveToLocalStorage();
        _notifyDataChanged();
      } catch (e) {
        debugPrint('Interaction sync error (saved locally): $e');
      }
    }));

    return updatedLead;
  }

  Future<LeadEntity> autoSaveCallLead(
    String phoneNumber, {
    String? contactName,
    String? remark,
  }) async {
    final cleanPhone = phoneNumber.trim();
    final existingLead = getLeadByPhone(cleanPhone);
    final now = DateTime.now();

    if (existingLead != null) {
      final logs = getLogsForLead(existingLead.id);
      if (logs.isNotEmpty && now.difference(logs.first.createdAt).inSeconds < 90) {
        return existingLead;
      }
    }

    final resolvedName = (contactName != null && contactName.trim().isNotEmpty)
        ? contactName.trim()
        : (existingLead?.name ?? 'Caller ($cleanPhone)');

    final resolvedStage = existingLead?.currentStageId ?? 'new_lead';
    final resolvedNote = (remark != null && remark.trim().isNotEmpty)
        ? remark.trim()
        : (existingLead != null
            ? 'Auto-logged follow-up call'
            : 'Auto-saved incoming/outgoing call');

    return saveInteractionAndLead(
      phoneNumber: cleanPhone,
      name: resolvedName,
      stageId: resolvedStage,
      budgetInr: existingLead?.budgetInr ?? 0,
      location: existingLead?.preferredLocation ?? 'Not Specified',
      inventoryType: existingLead?.inventoryType ?? '2BHK',
      hindiSummary: resolvedNote,
      actionItem: existingLead != null ? 'Follow up call' : 'Initial call logged',
      incrementCallCount: true,
    );
  }

  /// Calls Gemini audio summarization in DRAFT mode (never writes to DB until user verifies & saves).
  Future<Map<String, dynamic>?> analyzeRecordedCallDraft({
    required String phoneNumber,
    required String recordingPath,
    String? contactName,
  }) async {
    final cleanPhone = phoneNumber.trim();
    if (cleanPhone.isEmpty || recordingPath.trim().isEmpty) return null;
    final file = File(recordingPath);
    if (!await file.exists() || await file.length() < 1024) return null;
    if (!AuthService.instance.isLoggedIn) return null;
    if (!SettingsService.instance.current.cloudAiConsent) return null;

    final existingLead = getLeadByPhone(cleanPhone);
    final pastLogs = existingLead != null ? getLogsForLead(existingLead.id) : <InteractionLogEntity>[];
    final pastRemarks = pastLogs.take(3).map((l) => l.hindiSummary).where((s) => s.isNotEmpty).join(' | ');

    try {
      final fileName = file.uri.pathSegments.last;
      final lower = fileName.toLowerCase();
      final mime = lower.endsWith('.mp3')
          ? DioMediaType('audio', 'mpeg')
          : lower.endsWith('.wav')
              ? DioMediaType('audio', 'wav')
              : lower.endsWith('.3gp') || lower.endsWith('.amr')
                  ? DioMediaType('audio', '3gpp')
                  : DioMediaType('audio', 'mp4');

      final formData = FormData.fromMap({
        'audio': await MultipartFile.fromFile(
          recordingPath,
          filename: fileName,
          contentType: mime,
        ),
        'existingLeadName': existingLead?.name ?? (contactName ?? ''),
        'existingStage': existingLead?.currentStageId ?? 'new_lead',
        'pastRemarks': pastRemarks,
      });

      final res = await ApiClient.instance.post(
        '/api/v1/broker/ai/summarize-audio',
        data: formData,
        receiveTimeout: const Duration(seconds: 45),
      );
      if (res.data is! Map) return null;
      final ai = Map<String, dynamic>.from(res.data as Map);

      final aiName = ai['clientName']?.toString().trim() ?? '';
      final resolvedName = aiName.isNotEmpty
          ? aiName
          : ((contactName != null && contactName.trim().isNotEmpty)
              ? contactName.trim()
              : (existingLead?.name ?? ''));

      final aiUnit = ai['unitType']?.toString().trim() ?? '';
      final resolvedUnit = aiUnit.isNotEmpty
          ? aiUnit
          : (existingLead?.inventoryType ?? '2BHK');

      final aiBudget = (ai['budgetInr'] as num?)?.toDouble() ?? 0;
      final resolvedBudget = aiBudget > 0 ? aiBudget : (existingLead?.budgetInr ?? 0);

      final aiLoc = ai['preferredLocation']?.toString().trim() ?? '';
      final resolvedLoc = aiLoc.isNotEmpty
          ? aiLoc
          : (existingLead?.preferredLocation == 'Not Specified' ? '' : (existingLead?.preferredLocation ?? ''));

      final aiStage = ai['stageId']?.toString().trim() ?? '';
      final stageIds = getAllStages().map((s) => s.id).toSet();
      final resolvedStage = stageIds.contains(aiStage)
          ? aiStage
          : (existingLead?.currentStageId ?? 'new_lead');

      final aiRemark = ai['smartRemark']?.toString().trim() ?? '';
      final aiAction = ai['actionItem']?.toString().trim() ?? '';
      final aiFollowUp = DateTime.tryParse(ai['followUpDate']?.toString() ?? '');
      final aiMode = ai['aiMode']?.toString().trim() ?? '';

      return {
        'clientName': resolvedName,
        'unitType': resolvedUnit,
        'budgetInr': resolvedBudget,
        'preferredLocation': resolvedLoc,
        'stageId': resolvedStage,
        'smartRemark': aiRemark,
        'actionItem': aiAction,
        'followUpDate': aiFollowUp,
        'recordingPath': recordingPath,
        'aiMode': aiMode,
      };
    } catch (e) {
      debugPrint('Draft audio AI summarize failed: $e');
      return null;
    }
  }

  Future<LeadEntity?> processRecordedCallWithAi({
    required String phoneNumber,
    required String recordingPath,
    String? contactName,
  }) async {
    final cleanPhone = phoneNumber.trim();
    final draft = await analyzeRecordedCallDraft(
      phoneNumber: cleanPhone,
      recordingPath: recordingPath,
      contactName: contactName,
    );
    if (draft == null) return null;

    final existingLead = getLeadByPhone(cleanPhone);
    final rawUnit = draft['unitType']?.toString().trim() ?? '';
    final resolvedUnit = rawUnit.isNotEmpty
        ? await addPropertyType(rawUnit)
        : (existingLead?.inventoryType ?? '2BHK');
    final resolvedName = (draft['clientName']?.toString().trim().isNotEmpty == true)
        ? draft['clientName'].toString().trim()
        : (existingLead?.name ?? 'Caller ($cleanPhone)');
    final resolvedLoc = (draft['preferredLocation']?.toString().trim().isNotEmpty == true)
        ? draft['preferredLocation'].toString().trim()
        : (existingLead?.preferredLocation ?? 'Not Specified');
    final resolvedRemark = (draft['smartRemark']?.toString().trim().isNotEmpty == true)
        ? draft['smartRemark'].toString().trim()
        : 'Call recorded & analyzed';
    final resolvedAction = (draft['actionItem']?.toString().trim().isNotEmpty == true)
        ? draft['actionItem'].toString().trim()
        : 'Follow up';

    final latestNow = getLeadByPhone(cleanPhone);
    final latestLogs = latestNow != null ? getLogsForLead(latestNow.id) : <InteractionLogEntity>[];
    final alreadyCountedThisCall =
        latestLogs.isNotEmpty && DateTime.now().difference(latestLogs.first.createdAt).inSeconds < 90;

    return saveInteractionAndLead(
      phoneNumber: cleanPhone,
      name: resolvedName,
      stageId: draft['stageId']?.toString() ?? 'new_lead',
      budgetInr: (draft['budgetInr'] as num?)?.toDouble() ?? 0,
      location: resolvedLoc,
      inventoryType: resolvedUnit,
      hindiSummary: resolvedRemark,
      actionItem: resolvedAction,
      followUpDate: draft['followUpDate'] as DateTime?,
      customFields: {'lastRecordingPath': recordingPath},
      incrementCallCount: !alreadyCountedThisCall,
    );
  }

  // --- Inventory Master CRUD ---

  List<InventoryEntity> getAllInventories() {
    final list = List<InventoryEntity>.from(_inventoryList);
    list.sort((a, b) => b.createdAt.compareTo(a.createdAt));
    return list;
  }

  Future<bool> syncInventoriesFromServer() async {
    if (!AuthService.instance.isLoggedIn) return false;
    try {
      final res = await ApiClient.instance.get('/api/v1/admin/inventory');
      if (res.data is! List) return false;

      final List<dynamic> list = res.data as List<dynamic>;
      final List<InventoryEntity> nextItems = [];
      for (final raw in list) {
        if (raw is! Map) continue;
        final map = Map<String, dynamic>.from(raw);
        List<String> imgs = [];
        final rawImgs = map['imageUrlsJson']?.toString();
        if (rawImgs != null && rawImgs.isNotEmpty) {
          try {
            final decoded = jsonDecode(rawImgs);
            if (decoded is List) {
              imgs = decoded.map((e) => e.toString()).toList();
            }
          } catch (_) {}
        }

        nextItems.add(InventoryEntity(
          id: map['id']?.toString() ?? const Uuid().v4(),
          projectName: map['projectName']?.toString() ?? '',
          unitNumber: map['unitNumber']?.toString() ?? '',
          unitType: map['unitType']?.toString() ?? '3BHK',
          superAreaSqft: (map['superAreaSqft'] as num?)?.toDouble() ?? 0.0,
          askingPriceInr: (map['askingPriceInr'] as num?)?.toDouble() ?? 0.0,
          status: map['status']?.toString() ?? 'AVAILABLE',
          location: map['location']?.toString() ?? '',
          imageUrls: imgs,
          isSynced: true,
          createdAt: DateTime.tryParse(map['createdAt']?.toString() ?? '') ?? DateTime.now(),
        ));
      }

      _inventoryList
        ..clear()
        ..addAll(nextItems);
      await _saveToLocalStorage();
      await _syncNativeCallerCache();
      _notifyDataChanged();
      return true;
    } catch (e) {
      debugPrint('Failed to sync inventories from server: $e');
      return false;
    }
  }

  Future<void> saveInventory(InventoryEntity item) async {
    final index = _inventoryList.indexWhere((i) => i.id == item.id);
    final existingSynced = index >= 0 && _inventoryList[index].isSynced;
    if (index >= 0) {
      _inventoryList[index] = item;
    } else {
      _inventoryList.insert(0, item);
    }
    await _saveToLocalStorage();
    await _syncNativeCallerCache();
    _notifyDataChanged();

    if (!AuthService.instance.isLoggedIn) return;
    try {
      final body = {
        'projectName': item.projectName,
        'unitNumber': item.unitNumber,
        'unitType': item.unitType,
        'superAreaSqft': item.superAreaSqft,
        'askingPriceInr': item.askingPriceInr,
        'status': item.status,
        'location': item.location,
        'imageUrlsJson': jsonEncode(item.imageUrls),
      };
      if (existingSynced) {
        await ApiClient.instance.patch('/api/v1/broker/inventory/${item.id}', data: body);
      } else {
        final res = await ApiClient.instance.post('/api/v1/broker/inventory', data: body);
        if (res.data is Map && res.data['id'] != null) {
          final serverId = res.data['id'].toString();
          final idx = _inventoryList.indexWhere((i) => i.id == item.id);
          if (idx >= 0) {
            _inventoryList[idx] = InventoryEntity(
              id: serverId,
              projectName: item.projectName,
              unitNumber: item.unitNumber,
              unitType: item.unitType,
              superAreaSqft: item.superAreaSqft,
              askingPriceInr: item.askingPriceInr,
              status: item.status,
              location: item.location,
              customSpecs: item.customSpecs,
              imageUrls: item.imageUrls,
              isSynced: true,
              createdAt: item.createdAt,
            );
          }
        }
      }
      await _saveToLocalStorage();
      await _syncNativeCallerCache();
      _notifyDataChanged();
    } catch (e) {
      debugPrint('Inventory sync error (saved locally): $e');
    }
  }

  Future<void> deleteInventory(String id) async {
    final idx = _inventoryList.indexWhere((i) => i.id == id);
    final wasSynced = idx >= 0 && _inventoryList[idx].isSynced;
    _inventoryList.removeWhere((i) => i.id == id);
    await _saveToLocalStorage();
    await _syncNativeCallerCache();
    _notifyDataChanged();

    if (wasSynced && AuthService.instance.isLoggedIn) {
      try {
        await ApiClient.instance.delete('/api/v1/broker/inventory/$id');
      } catch (e) {
        debugPrint('Inventory delete sync error: $e');
      }
    }
  }

  InventoryEntity? getInventoryById(String id) {
    try {
      return _inventoryList.firstWhere((i) => i.id == id);
    } catch (_) {
      return null;
    }
  }

  Future<bool> syncAllFromServer() async {
    final results = await Future.wait([
      syncLeadsFromServer(),
      syncInventoriesFromServer(),
    ]);
    return results.every((ok) => ok);
  }

  Future<void> clearAllData() async {
    _leadsMap.clear();
    _logsList.clear();
    _inventoryList.clear();
    await _saveToLocalStorage();
  }
}
