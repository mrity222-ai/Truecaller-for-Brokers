import 'dart:convert';
import 'dart:io';
import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:path_provider/path_provider.dart';
import 'package:uuid/uuid.dart';
import '../network/api_client.dart';
import '../native_bridge/call_overlay_bridge.dart';
import '../services/auth_service.dart';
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
  final ValueNotifier<int> dataVersionNotifier = ValueNotifier<int>(0);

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

  Future<void> _syncNativeCallerCache() async {
    try {
      final Map<String, Map<String, String>> cache = {};
      for (final lead in _leadsMap.values) {
        final key = _tail10(lead.phoneNumber);
        if (key.isEmpty) continue;
        final stageName = _stagesMap[lead.currentStageId]?.stageName ?? lead.currentStageId;
        final logs = getLogsForLead(lead.id);
        final lastLog = logs.isNotEmpty ? logs.first : null;
        final budgetLakhs = (lead.budgetInr / 100000).toStringAsFixed(0);
        final summary = (lastLog != null && lastLog.hindiSummary.trim().isNotEmpty)
            ? lastLog.hindiSummary.trim()
            : 'Budget ${budgetLakhs}L • ${lead.inventoryType} in ${lead.preferredLocation}';
        final icebreaker = (lastLog != null && lastLog.actionItem.trim().isNotEmpty)
            ? lastLog.actionItem.trim()
            : 'Follow up on ${lead.inventoryType} requirement';
        cache[key] = {
          'name': lead.name,
          'stage': stageName,
          'lastSummary': summary,
          'icebreaker': icebreaker,
        };
      }
      await CallOverlayBridge.syncCallerCache(jsonEncode(cache));
    } catch (_) {
      // ignore cache sync errors in background
    }
  }

  Future<bool> syncLeadsFromServer() async {
    if (!AuthService.instance.isLoggedIn) return false;
    try {
      final res = await ApiClient.instance.get('/api/v1/broker/leads');
      if (res.data is! List) return false;

      final List<dynamic> list = res.data as List<dynamic>;
      final Map<String, LeadEntity> nextLeads = {};
      final List<InteractionLogEntity> nextLogs = [];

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

        nextLeads[id] = LeadEntity(
          id: id,
          name: map['clientName']?.toString() ?? 'Client',
          phoneNumber: map['clientPhone']?.toString() ?? '',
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

        final rawInteractions = map['interactions'];
        if (rawInteractions is List) {
          for (final rawInt in rawInteractions) {
            if (rawInt is! Map) continue;
            final iMap = Map<String, dynamic>.from(rawInt);
            nextLogs.add(InteractionLogEntity(
              id: iMap['id']?.toString() ?? const Uuid().v4(),
              leadId: id,
              phoneNumber: iMap['clientPhone']?.toString() ?? (map['clientPhone']?.toString() ?? ''),
              durationSeconds: (iMap['durationSeconds'] as num?)?.toInt() ?? 0,
              hindiSummary: iMap['hindiSummary']?.toString() ?? '',
              actionItem: iMap['actionItem']?.toString() ?? '',
              followUpDate: DateTime.tryParse(iMap['followUpDate']?.toString() ?? ''),
              createdAt: DateTime.tryParse(iMap['createdAt']?.toString() ?? '') ?? DateTime.now(),
            ));
          }
        }
      }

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
    await _syncNativeCallerCache();
    _notifyDataChanged();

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
        _leadsMap[lead.id] = lead.copyWith(isSynced: true);
      } else {
        final res = await ApiClient.instance.post('/api/v1/broker/leads', data: body);
        if (res.data is Map && res.data['id'] != null) {
          final serverId = res.data['id'].toString();
          if (serverId != lead.id) {
            _leadsMap.remove(lead.id);
          }
          _leadsMap[serverId] = LeadEntity(
            id: serverId,
            name: lead.name,
            phoneNumber: lead.phoneNumber,
            currentStageId: lead.currentStageId,
            budgetInr: lead.budgetInr,
            preferredLocation: lead.preferredLocation,
            inventoryType: lead.inventoryType,
            customFieldsData: lead.customFieldsData,
            isSynced: true,
            lastContactedAt: lead.lastContactedAt,
            createdAt: lead.createdAt,
            updatedAt: DateTime.now(),
          );
        }
      }
      await _saveToLocalStorage();
      await _syncNativeCallerCache();
      _notifyDataChanged();
    } catch (e) {
      debugPrint('Lead sync error (saved locally): $e');
    }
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
      await addPropertyType(inventoryType.trim());
    }

    final updatedLead = LeadEntity(
      id: leadId,
      name: name.isNotEmpty ? name : (existingLead?.name ?? 'Client ($phoneNumber)'),
      phoneNumber: phoneNumber,
      currentStageId: stageId,
      budgetInr: budgetInr > 0 ? budgetInr : (existingLead?.budgetInr ?? 0),
      preferredLocation: location.isNotEmpty ? location : (existingLead?.preferredLocation ?? 'Not Specified'),
      inventoryType: inventoryType.isNotEmpty ? inventoryType : (existingLead?.inventoryType ?? '2BHK'),
      customFieldsData: {
        ...(existingLead?.customFieldsData ?? {}),
        ...customFields,
        if (existingRemarks.isNotEmpty) 'remarksHistory': existingRemarks,
      },
      isSynced: existingLead?.isSynced ?? false,
      lastContactedAt: now,
      createdAt: existingLead?.createdAt ?? now,
      updatedAt: now,
    );

    _leadsMap[leadId] = updatedLead;

    final log = InteractionLogEntity(
      id: const Uuid().v4(),
      leadId: leadId,
      phoneNumber: phoneNumber,
      durationSeconds: 60,
      hindiSummary: hindiSummary,
      actionItem: actionItem,
      followUpDate: followUpDate,
      createdAt: now,
    );
    _logsList.insert(0, log);

    await _saveToLocalStorage();
    await _syncNativeCallerCache();
    _notifyDataChanged();

    if (AuthService.instance.isLoggedIn) {
      try {
        String targetLeadId = leadId;
        if (existingLead == null || !existingLead.isSynced) {
          final createRes = await ApiClient.instance.post('/api/v1/broker/leads', data: {
            'clientName': updatedLead.name,
            'clientPhone': updatedLead.phoneNumber,
            'currentStageId': updatedLead.currentStageId,
            'budgetInr': updatedLead.budgetInr,
            'preferredLocation': updatedLead.preferredLocation,
            'inventoryType': updatedLead.inventoryType,
            'customStageDataJson': jsonEncode(updatedLead.customFieldsData),
          });
          if (createRes.data is Map && createRes.data['id'] != null) {
            targetLeadId = createRes.data['id'].toString();
            if (targetLeadId != leadId) {
              _leadsMap.remove(leadId);
              _leadsMap[targetLeadId] = LeadEntity(
                id: targetLeadId,
                name: updatedLead.name,
                phoneNumber: updatedLead.phoneNumber,
                currentStageId: updatedLead.currentStageId,
                budgetInr: updatedLead.budgetInr,
                preferredLocation: updatedLead.preferredLocation,
                inventoryType: updatedLead.inventoryType,
                customFieldsData: updatedLead.customFieldsData,
                isSynced: true,
                lastContactedAt: now,
                createdAt: updatedLead.createdAt,
                updatedAt: now,
              );
            }
          }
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
    }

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
    );
  }

  Future<LeadEntity?> processRecordedCallWithAi({
    required String phoneNumber,
    required String recordingPath,
    String? contactName,
  }) async {
    final cleanPhone = phoneNumber.trim();
    if (cleanPhone.isEmpty || recordingPath.trim().isEmpty) return null;
    final file = File(recordingPath);
    if (!await file.exists() || await file.length() < 1024) return null;
    if (!AuthService.instance.isLoggedIn) return null;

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
              : (existingLead?.name ?? 'Caller ($cleanPhone)'));

      final aiUnit = ai['unitType']?.toString().trim() ?? '';
      final resolvedUnit = aiUnit.isNotEmpty
          ? await addPropertyType(aiUnit)
          : (existingLead?.inventoryType ?? '2BHK');

      final aiBudget = (ai['budgetInr'] as num?)?.toDouble() ?? 0;
      final resolvedBudget = aiBudget > 0 ? aiBudget : (existingLead?.budgetInr ?? 0);

      final aiLoc = ai['preferredLocation']?.toString().trim() ?? '';
      final resolvedLoc = aiLoc.isNotEmpty ? aiLoc : (existingLead?.preferredLocation ?? 'Not Specified');

      final aiStage = ai['stageId']?.toString().trim() ?? '';
      final stageIds = getAllStages().map((s) => s.id).toSet();
      final resolvedStage = stageIds.contains(aiStage)
          ? aiStage
          : (existingLead?.currentStageId ?? 'new_lead');

      final aiRemark = ai['smartRemark']?.toString().trim() ?? '';
      final resolvedRemark = aiRemark.isNotEmpty ? aiRemark : 'Call recorded & analyzed';

      final aiAction = ai['actionItem']?.toString().trim() ?? '';
      final resolvedAction = aiAction.isNotEmpty ? aiAction : 'Follow up';

      final aiFollowUp = DateTime.tryParse(ai['followUpDate']?.toString() ?? '');

      return saveInteractionAndLead(
        phoneNumber: cleanPhone,
        name: resolvedName,
        stageId: resolvedStage,
        budgetInr: resolvedBudget,
        location: resolvedLoc,
        inventoryType: resolvedUnit,
        hindiSummary: resolvedRemark,
        actionItem: resolvedAction,
        followUpDate: aiFollowUp,
        customFields: {'lastRecordingPath': recordingPath},
      );
    } catch (e) {
      debugPrint('Auto audio AI summarize failed: $e');
      return null;
    }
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
