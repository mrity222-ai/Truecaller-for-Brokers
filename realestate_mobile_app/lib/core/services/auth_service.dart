import 'dart:convert';
import 'dart:io';
import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:path_provider/path_provider.dart';
import '../database/app_database.dart';
import 'settings_service.dart';

class AuthSession {
  final String token;
  final String userId;
  final String fullName;
  final String phoneNumber;
  final String role;
  final String companyId;
  final String companyName;

  const AuthSession({
    required this.token,
    required this.userId,
    required this.fullName,
    required this.phoneNumber,
    required this.role,
    required this.companyId,
    required this.companyName,
  });

  Map<String, dynamic> toJson() => {
        'token': token,
        'userId': userId,
        'fullName': fullName,
        'phoneNumber': phoneNumber,
        'role': role,
        'companyId': companyId,
        'companyName': companyName,
      };

  factory AuthSession.fromJson(Map<String, dynamic> json) => AuthSession(
        token: json['token']?.toString() ?? '',
        userId: json['userId']?.toString() ?? '',
        fullName: json['fullName']?.toString() ?? 'Broker',
        phoneNumber: json['phoneNumber']?.toString() ?? '',
        role: json['role']?.toString() ?? 'BROKER',
        companyId: json['companyId']?.toString() ?? '',
        companyName: json['companyName']?.toString() ?? '',
      );
}

class AuthService {
  static final AuthService instance = AuthService._internal();
  AuthService._internal();

  final ValueNotifier<AuthSession?> sessionNotifier = ValueNotifier<AuthSession?>(null);

  AuthSession? get currentSession => sessionNotifier.value;
  bool get isLoggedIn => currentSession != null && currentSession!.token.isNotEmpty;

  Future<File?> _getAuthFile() async {
    try {
      final dir = await getApplicationDocumentsDirectory();
      return File('${dir.path}/auth_session.json');
    } catch (_) {
      return null;
    }
  }

  Future<void> load() async {
    try {
      final file = await _getAuthFile();
      if (file == null || !await file.exists()) {
        sessionNotifier.value = null;
        return;
      }
      final raw = await file.readAsString();
      final decoded = jsonDecode(raw) as Map<String, dynamic>;
      final session = AuthSession.fromJson(decoded);
      sessionNotifier.value = session.token.isNotEmpty ? session : null;
    } catch (e) {
      debugPrint('Failed to load auth session: $e');
      sessionNotifier.value = null;
    }
  }

  Future<AuthSession> login({
    required String phoneNumber,
    required String password,
    required String serverUrl,
  }) async {
    final cleanBaseUrl = serverUrl.trim().replaceAll(RegExp(r'/+$'), '');
    final dio = Dio(BaseOptions(
      connectTimeout: const Duration(seconds: 8),
      receiveTimeout: const Duration(seconds: 8),
    ));

    final response = await dio.post(
      '$cleanBaseUrl/api/v1/auth/login',
      data: {
        'phoneNumber': phoneNumber.trim(),
        'password': password.trim(),
      },
    );

    final data = response.data as Map<String, dynamic>;
    final session = AuthSession(
      token: data['token']?.toString() ?? '',
      userId: data['userId']?.toString() ?? '',
      fullName: data['fullName']?.toString() ?? 'Broker',
      phoneNumber: phoneNumber.trim(),
      role: data['role']?.toString() ?? 'BROKER',
      companyId: data['companyId']?.toString() ?? '',
      companyName: data['companyName']?.toString() ?? '',
    );

    if (session.token.isEmpty) {
      throw Exception('Invalid server response: missing token');
    }

    final file = await _getAuthFile();
    if (file != null) {
      await file.writeAsString(jsonEncode(session.toJson()));
    }

    final settings = SettingsService.instance.current;
    settings.serverUrl = cleanBaseUrl;
    settings.brokerName = session.fullName;
    settings.brokerPhone = session.phoneNumber;
    if (session.companyName.isNotEmpty) {
      settings.agencyName = session.companyName;
    }
    settings.isLocalOnlyMode = false;
    await SettingsService.instance.save(settings);
    await AppDatabase.instance.clearAllData();

    sessionNotifier.value = session;
    return session;
  }

  Future<void> logout() async {
    try {
      final file = await _getAuthFile();
      if (file != null && await file.exists()) {
        await file.delete();
      }
    } catch (e) {
      debugPrint('Failed to clear auth file: $e');
    }
    await AppDatabase.instance.clearAllData();
    sessionNotifier.value = null;
  }
}
